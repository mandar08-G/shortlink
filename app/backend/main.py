"""ShortLink API: URL chhota karo, redirect karo.

Flow:
  POST /api/shorten  -> Postgres mein save + Redis mein cache
  GET  /{code}       -> pehle Redis (fast), na mile toh Postgres, phir redirect
"""

import os
import re
import secrets
import string
import time
from contextlib import asynccontextmanager

import psycopg
import redis.asyncio as aioredis
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, Field, HttpUrl

# ---- Config: sab environment se (12-factor app) ----
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://shortlink:shortlink@localhost:5432/shortlink")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
CACHE_TTL_SECONDS = int(os.getenv("CACHE_TTL_SECONDS", "3600"))
CODE_LENGTH = 7

ALPHABET = string.ascii_letters + string.digits  # base62
CODE_RE = re.compile(rf"^[A-Za-z0-9]{{{CODE_LENGTH}}}$")

# ---- Prometheus metrics ----
REQUESTS = Counter("http_requests_total", "HTTP requests", ["method", "path", "status"])
LATENCY = Histogram("http_request_duration_seconds", "Request latency", ["path"])
LINKS_CREATED = Counter("shortlink_links_created_total", "Short links created")
REDIRECTS = Counter("shortlink_redirects_total", "Redirects served", ["cache"])

SCHEMA = """
CREATE TABLE IF NOT EXISTS links (
    code        VARCHAR(16) PRIMARY KEY,
    url         TEXT        NOT NULL,
    clicks      BIGINT      NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""


def generate_code(length: int = CODE_LENGTH) -> str:
    """Random base62 code. `secrets` = cryptographically safe random."""
    return "".join(secrets.choice(ALPHABET) for _ in range(length))


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: DB pool + Redis client banao, table ensure karo
    app.state.pool = AsyncConnectionPool(DATABASE_URL, min_size=1, max_size=10, open=False)
    await app.state.pool.open(wait=True, timeout=30)
    async with app.state.pool.connection() as conn:
        await conn.execute(SCHEMA)
    app.state.redis = aioredis.from_url(REDIS_URL, decode_responses=True)
    yield
    # Shutdown: connections saaf band karo
    await app.state.redis.aclose()
    await app.state.pool.close()


app = FastAPI(title="ShortLink", lifespan=lifespan)


@app.middleware("http")
async def metrics_middleware(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    route = request.scope.get("route")
    path = route.path if route else "unmatched"  # template path, taaki har code alag label na bane
    REQUESTS.labels(request.method, path, response.status_code).inc()
    LATENCY.labels(path).observe(time.perf_counter() - start)
    return response


# ---- Schemas ----
class ShortenRequest(BaseModel):
    url: HttpUrl = Field(..., description="Lamba URL (http/https)")


class ShortenResponse(BaseModel):
    code: str
    short_url: str
    url: str


# ---- Health / metrics ----
@app.get("/healthz")
async def healthz():
    """Liveness: process zinda hai? (K8s livenessProbe)"""
    return {"status": "ok"}


@app.get("/readyz")
async def readyz(request: Request):
    """Readiness: DB aur Redis tak pahunch hai? (K8s readinessProbe)"""
    try:
        async with request.app.state.pool.connection() as conn:
            await conn.execute("SELECT 1")
        await request.app.state.redis.ping()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=503, detail=f"not ready: {exc.__class__.__name__}")
    return {"status": "ready"}


@app.get("/metrics")
async def metrics():
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)


# ---- API ----
@app.post("/api/shorten", response_model=ShortenResponse, status_code=201)
async def shorten(body: ShortenRequest, request: Request):
    url = str(body.url)
    if len(url) > 2048:
        raise HTTPException(status_code=422, detail="URL too long (max 2048)")

    pool = request.app.state.pool
    for _ in range(5):  # code collision (bahut rare) pe dobara try
        code = generate_code()
        try:
            async with pool.connection() as conn:
                await conn.execute("INSERT INTO links (code, url) VALUES (%s, %s)", (code, url))
            break
        except psycopg.errors.UniqueViolation:
            continue
    else:
        raise HTTPException(status_code=500, detail="Could not generate unique code")

    await request.app.state.redis.set(f"link:{code}", url, ex=CACHE_TTL_SECONDS)
    LINKS_CREATED.inc()
    return ShortenResponse(code=code, short_url=f"{str(request.base_url).rstrip('/')}/{code}", url=url)


@app.get("/api/links/{code}")
async def link_stats(code: str, request: Request):
    if not CODE_RE.match(code):
        raise HTTPException(status_code=404, detail="Not found")
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute("SELECT url, clicks, created_at FROM links WHERE code = %s", (code,))
        row = await cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    return {"code": code, "url": row[0], "clicks": row[1], "created_at": row[2].isoformat()}


@app.get("/{code}")
async def redirect(code: str, request: Request):
    if not CODE_RE.match(code):
        raise HTTPException(status_code=404, detail="Not found")

    r = request.app.state.redis
    url = await r.get(f"link:{code}")
    cache = "hit" if url else "miss"

    async with request.app.state.pool.connection() as conn:
        if url:
            await conn.execute("UPDATE links SET clicks = clicks + 1 WHERE code = %s", (code,))
        else:
            cur = await conn.execute(
                "UPDATE links SET clicks = clicks + 1 WHERE code = %s RETURNING url", (code,)
            )
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Not found")
            url = row[0]
            await r.set(f"link:{code}", url, ex=CACHE_TTL_SECONDS)

    REDIRECTS.labels(cache).inc()
    return RedirectResponse(url, status_code=302)
