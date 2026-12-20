"""Unit tests: DB/Redis ke bina chalte hain (CI mein fast)."""

from fastapi.testclient import TestClient

from main import ALPHABET, CODE_LENGTH, CODE_RE, app, generate_code

# `with` ke bina TestClient lifespan nahi chalata, toh DB connect nahi hota
client = TestClient(app)


def test_generate_code_format():
    for _ in range(200):
        code = generate_code()
        assert len(code) == CODE_LENGTH
        assert all(c in ALPHABET for c in code)
        assert CODE_RE.match(code)


def test_generate_code_is_random():
    codes = {generate_code() for _ in range(1000)}
    assert len(codes) == 1000


def test_healthz():
    r = client.get("/healthz")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_shorten_rejects_invalid_url():
    r = client.post("/api/shorten", json={"url": "not-a-url"})
    assert r.status_code == 422


def test_shorten_rejects_non_http_scheme():
    r = client.post("/api/shorten", json={"url": "ftp://example.com/file"})
    assert r.status_code == 422


def test_redirect_rejects_bad_code():
    r = client.get("/bad!", follow_redirects=False)
    assert r.status_code == 404


def test_metrics_exposed():
    r = client.get("/metrics")
    assert r.status_code == 200
    assert "http_requests_total" in r.text
