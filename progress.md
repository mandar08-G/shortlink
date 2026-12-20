# 🔗 ShortLink: DevOps project progress

> **Goal:** Free tier/credits mein production-jaisa project: Docker + Kubernetes (k3s) + Terraform + CI/CD + GitOps + Monitoring, AWS pe.
> **Diagrams:** `docs/architecture.html` browser mein khol (double-click).
> **Concepts:** `docs/concepts.md`: har service, tool aur Linux cheez ka simple explanation.

_Last updated: 20 Dec 2026_

---

## 📍 Abhi kahan hain

| Phase | Kaam | Status |
|---|---|---|
| 0 | AWS account setup, credits, auto-stop, CLI | ✅ Done |
| 1 | App (FastAPI + frontend + Redis + Postgres) + Dockerfiles + docker-compose | ✅ Done (20 Dec, laptop pe) |
| 2 | Terraform (VPC, EC2, SG, IAM, S3) + k3s install | ⬜ |
| 3 | Kubernetes manifests → Helm chart | ⬜ |
| 4 | GitHub Actions (test, build, Trivy scan, push GHCR) + ArgoCD (GitOps) | ⬜ |
| 5 | External Secrets (SSM), DB backup → S3, monitoring (Grafana Cloud), Lambda "Start EC2" | ⬜ |
| 6 | README, architecture diagram, screenshots/demo GIF → resume | ⬜ |

---

## ✅ Phase 0: Ab tak kya kiya

### AWS account
- **Plan:** Free plan (credits wala), expiry **17 June 2027**
- **Region:** `ap-south-1` (Mumbai)
- **Login:** IAM user `devops-admin`, root nahi ✅
- **Budget:** `DevOps-Lab-Budget` = $5 alert

### 💰 Credits: $100 signup + $100 tasks = ~$200 ✅
| Task | Credit | Status | Cleanup |
|---|---|---|---|
| AWS Budgets setup | $20 | ✅ | Budget rakha hai (zaroori hai) |
| EC2 launch + terminate | $20 | ✅ | `test-server` terminated |
| Lambda web app | $20 | ✅ | Function, role, policy, log group deleted |
| DynamoDB table | $20 | ✅ | `test-table` deleted |
| Bedrock playground | $20 | ✅ | Kuch banta hi nahi |
| Aurora/RDS database | $20 | ✅ | Instance + cluster deleted (bina snapshot) |
| Amplify | – | Skip | Limit ($100) puri ho chuki hai |

Balance (19 Dec): **$199.92**

### 🖥️ Main server: `devops-lab-server`
| Cheez | Value |
|---|---|
| Instance | `i-08b86b1f4a1d28552`, **m7i-flex.large** (2 vCPU, 8 GB RAM), free-tier eligible. 20 Dec ko t8i.small (2 GB) se badla, k3s + ArgoCD + monitoring ke liye RAM chahiye thi. Wapas jaana ho toh stop karke type badlo |
| OS | Ubuntu 26.04 LTS (x86_64) |
| Disk | 15 GB gp3 (baad mein 20–25 GB karna pad sakta hai) |
| Access | **SSM Session Manager**, port 22 band, koi inbound rule nahi |
| IAM Role | `EC2-Idle-AutoStop-Role` = `AmazonSSMManagedInstanceCore` + sirf isi instance ka `ec2:StopInstances` (least privilege 👌) |
| Elastic IP | Nahi (stop hone pe IP badlega) |

### ⏱️ Auto-stop system (1 ghanta idle → stop)
| Part | Kaam |
|---|---|
| `/etc/bash.bashrc` → `PROMPT_COMMAND` | Har bash command pe `last_activity` = abhi ka time |
| `ec2-idle-reset.service` (systemd) | Boot pe timer reset, taaki start hote hi band na ho |
| `root crontab */10` → `/usr/local/sbin/ec2-auto-stop.sh` | 55 min idle → `wall` warning, 60 min → IMDSv2 se ID lekar `aws ec2 stop-instances` |

#### 🐛 Bug fix (19 Dec)
- **Problem:** script ki line 1 khaali thi, `#!/bin/bash` line 2 pe tha. Isliye cron ne script **`sh`** se chalayi. `sh` mein `[[ ]]` aur `(( ))` fail hote hain, toh saare checks skip hokar **har boot ke ~10 min mein stop** ho jaata tha (log: 15:49 start → 15:50 stop, 16:30 → 16:40).
- **Fix:** khaali line hatayi (backup: `ec2-auto-stop.sh.bak-*`), aur `last_activity` ko `ssm-user` ke liye writable kiya (`chmod 666`).
- **Verify:** 17:10 cron run ke baad server running raha, idle sahi padha gaya ✅
- **Yaad rakh:** SSM session `sh` mein khulta hai, toh connect hote hi `sudo su` ya `bash` chala, tabhi activity count hogi.

### 💻 Laptop
- AWS CLI v2.44.5: `C:\Users\manda\AppData\Local\Programs\Amazon\AWSCLIV2\aws.exe`
- Default region `ap-south-1`, output `json`
- Login: roz ek baar `aws login` (session ~12 ghante)

---

## 💸 Expected kharcha (roz 2–3 ghante use)
| Cheez | /month |
|---|---|
| m7i-flex.large ~90 hrs | ~$9–10 (andaza) |
| Public IPv4 (sirf running time) | ~$0.45 |
| 15 GB EBS (24/7) | ~$1.3 |
| **Total** | **~$10–12** (plan: 1–2 mahine, 2–3 projects; credits kaafi hain) |

> FREE plan pe card charge nahi hota, sab credits se katta hai. **"Upgrade to Paid plan" kabhi mat dabana.** Server 24/7 chalu chhoda toh ~$75/month, isliye auto-stop zaroori hai.

## 🚫 Ye kabhi mat banana (free tier ke dushman)
EKS (~$73/mo) · LoadBalancer type Service (ELB) · NAT Gateway · Elastic IP (stopped instance pe) · Aurora Serverless chalu chhodna

---

## 🛠️ Kaam ke commands
```bash
aws login                                    # roz ek baar
aws sts get-caller-identity                  # kaun logged in hai
aws ec2 start-instances --instance-ids i-08b86b1f4a1d28552
aws ec2 stop-instances  --instance-ids i-08b86b1f4a1d28552
aws ssm start-session   --target i-08b86b1f4a1d28552   # (Session Manager plugin chahiye)
aws freetier get-account-plan-state --region us-east-1  # credits balance
```
Server pe:
```bash
sudo tail -20 /var/log/ec2-auto-stop.log
echo $(( $(date +%s) - $(cat /var/lib/ec2-idle-shutdown/last_activity) ))   # kitne second se idle
```

---

## ✅ Phase 1: App + Docker (20 Dec)
- [x] Decide: code + quick test laptop pe (Docker Desktop), server (8 GB) Phase 2+ ke liye
- [x] FastAPI backend: `POST /api/shorten`, `GET /{code}` redirect, `GET /api/links/{code}` stats, `/healthz`, `/readyz`, `/metrics`
- [x] Frontend: Nginx + HTML/JS. Nginx `/` pe page deta hai, baaki sab backend ko proxy
- [x] Postgres 17 (volume `pgdata`) + Redis 7 (cache, 1 ghanta TTL, 64 MB LRU)
- [x] Dockerfiles: backend multi-stage (uid 10001), frontend `nginx-unprivileged` (uid 101). Dono non-root ✅
- [x] `docker-compose.yml`: healthchecks + `depends_on: service_healthy`. Backend ka port bahar nahi khula
- [x] 7 unit tests pass (DB ke bina chalte hain)
- [x] End-to-end check: shorten → 302 redirect → cache hit → clicks count → 404/422 sahi

**Files:** `app/backend/` (main.py, Dockerfile, tests/) · `app/frontend/` (index.html, nginx.conf, Dockerfile) · `docker-compose.yml` · `.env` (gitignored, random password) · `.env.example`

**Note:** laptop pe 8080 pe `hrms` project chalta hai, isliye ShortLink **http://localhost:8088** pe hai (`HOST_PORT` se badal sakte hain).

```bash
docker compose up -d --build     # sab chalu
docker compose ps                # status
docker compose logs -f backend   # logs
docker compose down              # band (data volume mein rehta hai)
docker compose down -v           # band + DB data bhi delete
```

**Baad mein (Phase 4):** requirements.txt mein versions pin karna, tests CI mein chalana.

## ⏭️ Next: Phase 2: Terraform + k3s
- [ ] Terraform install (laptop) + S3 backend for state
- [ ] Existing infra ko Terraform mein laana (VPC/SG/IAM/EC2) ya naya banana: decide
- [ ] k3s install on `devops-lab-server`
