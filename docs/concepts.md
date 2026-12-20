# 📘 Concepts: hum kya-kya use kar rahe hain, aur kyun

> Har cheez ka **kya hai → is project mein kahan use hua → yaad rakhne wali baat**.
> ✅ = use ho chuka · 🔜 = aage use hoga

---

## 1. ☁️ AWS services

### ✅ EC2 (Elastic Compute Cloud)
- **Kya hai:** AWS ka kiraye ka computer (virtual machine). Jitne ghante chalao, utna paisa.
- **Humare yahan:** `devops-lab-server` (t8i.small, 2 vCPU, 2 GB RAM, Ubuntu 26.04). Isi pe k3s cluster chalega.
- **Yaad rakh:** **Stopped** = compute ka paisa band, par disk (EBS) ka paisa chalu. **Terminated** = machine aur disk dono delete, wapas nahi aayegi.

### ✅ EBS (Elastic Block Store)
- **Kya hai:** EC2 ki hard disk.
- **Humare yahan:** 15 GB gp3. Instance stop ho tab bhi charge lagta hai (~$1.3/month).

### ✅ VPC + Security Group
- **VPC:** AWS ke andar tera apna private network.
- **Security Group:** EC2 ka firewall. Kaunse port pe kaun aa sakta hai, ye yahi decide karta hai.
- **Humare yahan:** Default VPC. SG mein **0 inbound rules** hain, yaani bahar se koi port khula nahi. Project mein sirf 80/443 kholenge.

### ✅ IAM (Identity and Access Management)
- **Kya hai:** Kaun kya kar sakta hai, uska system.
- **IAM User** (`devops-admin`): insaan ke liye login. Root account ki jagah ise use karte hain.
- **IAM Role** (`EC2-Idle-AutoStop-Role`): machine ya service ke liye permissions. EC2 isse **bina password/key ke** AWS API call karta hai.
- **Policy:** JSON document jo permission likhta hai. Humari inline policy sirf **isi ek instance** ko stop karne deti hai.
- **Least privilege:** jitni zaroorat ho, utni hi permission. Interview mein ye term zaroor bolna.

### ✅ SSM (Systems Manager) Session Manager
- **Kya hai:** Browser ya CLI se EC2 ka terminal, **bina SSH, bina port 22, bina key file ke**.
- **Kaise:** EC2 pe chal raha SSM Agent khud AWS se connect karta hai (outbound). Role mein `AmazonSSMManagedInstanceCore` policy chahiye.
- **Run Command:** bina login kiye server pe command chalana. Isi se maine tera script check aur fix kiya tha (`aws ssm send-command`).
- **Yaad rakh:** session `sh` shell mein aur `ssm-user` ke naam se khulta hai, isliye pehle `sudo su` ya `bash` chala.

### ✅ IMDS (Instance Metadata Service), v2
- **Kya hai:** EC2 ke andar ek special address `169.254.169.254`. Machine yahan se apne baare mein poochti hai: instance-id, region, aur role ke temporary credentials.
- **v2 kya hai:** pehle token lo (PUT request), phir us token ke saath poocho. v1 se zyada safe hai (SSRF attacks se bachata hai).
- **Humare yahan:** auto-stop script isi se instance-id aur region nikalti hai.

### ✅ AWS Budgets
- **Kya hai:** Kharcha limit cross ho toh email alert. Ye paisa **rokta nahi**, sirf batata hai.
- **Humare yahan:** `DevOps-Lab-Budget` = $5.

### ✅ Free Plan credits
- **Kya hai:** Naye account ko $100 signup pe, aur 5 tasks karke $100 aur (total $200). Ye credits 6 mahine ya khatam hone tak chalte hain.
- **Check karna:** `aws freetier get-account-plan-state --region us-east-1`

### ✅ (Credit tasks mein try kiye, phir delete kiye)
| Service | Ek line mein |
|---|---|
| **Lambda** | Server ke bina code chalana. Request aayi, function chala, utna hi paisa. **Function URL** = us function ka public HTTPS link |
| **DynamoDB** | NoSQL key-value database, fully managed |
| **Bedrock** | AWS pe AI models (Amazon Nova, Claude, etc.) API se use karna |
| **RDS / Aurora** | Managed SQL database (Postgres/MySQL). Aurora = AWS ka fast version. **Serverless** = load ke hisaab se scale hota hai |
| **CloudWatch Logs** | Logs ka store. Lambda ke logs yahin aate hain |

### 🔜 Aage use honge
| Service | Kahan |
|---|---|
| **S3** | Database backups rakhna (aur Terraform state) |
| **SSM Parameter Store** | DB password jaise secrets safe rakhna (standard tier free hai) |
| **Lambda** | "Start EC2" button, phone se server start karne ke liye |

---

## 2. 🐧 Linux pieces (auto-stop system mein)

| Cheez | Kya hai | Humare yahan |
|---|---|---|
| **cron / crontab** | Time-based scheduler. `*/10 * * * *` = har 10 minute | Root crontab har 10 min pe `ec2-auto-stop.sh` chalata hai |
| **flock** | File lock. Ek time pe script ki ek hi copy chalegi | `flock -n /run/ec2-auto-stop.lock` |
| **systemd service** | Linux ka service manager. `Type=oneshot` = ek baar chalo aur khatam | `ec2-idle-reset.service` boot pe timer reset karta hai |
| **PROMPT_COMMAND** | Bash har prompt dikhane se pehle ye command chalata hai | Har command ke baad `last_activity` mein abhi ka time likha jaata hai |
| **/etc/bash.bashrc** | Har user ke interactive bash ke liye system-wide config | `PROMPT_COMMAND` yahin set hai |
| **`date +%s`** | Epoch time: 1 Jan 1970 se ab tak ke seconds | Idle = `now - last_activity` (seconds mein) |
| **wall** | Sabhi logged-in terminals pe message bhejna | 55 min idle pe "5 min mein STOP" warning |
| **Shebang `#!/bin/bash`** | File ki **pehli line**. Batati hai ki script kaunsa interpreter chalaye | ⚠️ Line 2 pe tha, isliye script `sh` mein chali aur bug aaya. Ab fixed |
| **sh vs bash** | `sh` (Ubuntu pe dash) basic shell hai. `[[ ]]`, `(( ))` jaisi cheezein sirf **bash** mein hain | Isi farak ki wajah se har 10 min mein stop ho raha tha |
| **`set -euo pipefail`** | Bash safety mode: error, undefined variable, ya pipe fail hone pe script turant ruk jaati hai | Script ki shuruaat mein |
| **chmod 666** | File sabke liye read+write | `last_activity` file taaki `ssm-user` bhi likh sake |
| **journalctl** | systemd ke logs padhna. `-b -1` = pichhle boot ke logs | Isi se bug pakda (boot time vs stop time) |

---

## 3. 💻 Tools (laptop pe)

### ✅ AWS CLI v2
- **Kya hai:** Terminal se AWS control karna. Jo console mein click karte ho, wo command se hota hai.
- **`aws login`:** browser se login, short-term credentials (~12 hrs). Access keys se zyada safe.
- **Kaam ke commands:**
```bash
aws sts get-caller-identity                 # main kaun hoon?
aws ec2 describe-instances                  # saare instances
aws ec2 start-instances --instance-ids <id>
aws ec2 stop-instances  --instance-ids <id>
aws ssm send-command ...                    # server pe command, bina login
aws freetier list-account-activities --region us-east-1   # credit tasks
```

---

## 4. 🔜 Project ke tools (Phase 1–6)

| Tool | Kya hai | Kyun |
|---|---|---|
| **Docker** | App + uski dependencies ko ek **image** mein pack karna. Image chalao toh **container** banta hai | "Mere laptop pe chalta hai" wali problem khatam |
| **Dockerfile (multi-stage)** | Image banane ki recipe. Multi-stage = build alag, final image chhoti | Chhoti aur safe image |
| **docker compose** | Kai containers ek file se ek saath chalana | Local pe poora app (API + DB + Redis) |
| **Kubernetes (K8s)** | Containers ka manager: restart, scale, update, networking | Industry standard |
| **k3s** | Halka Kubernetes (single binary, kam RAM) | EKS ~$73/month, k3s free |
| **Pod / Deployment / Service** | Pod = container ka ghar · Deployment = kitne pods, kaunsa version · Service = pods ka stable address | K8s ke basic blocks |
| **Ingress (Traefik)** | URL path ke hisaab se traffic sahi service tak bhejna | `/` → frontend, `/api` → backend |
| **StatefulSet + PVC** | Database jaise stateful apps ke liye. PVC = permanent disk | Postgres ka data restart pe na jaye |
| **ConfigMap / Secret** | Config aur passwords ko code se alag rakhna | 12-factor app |
| **HPA** | Load badha toh pods apne aap badhao | Auto-scaling |
| **Liveness / Readiness probe** | K8s check karta hai app zinda hai ya nahi, traffic lene ko ready hai ya nahi | Self-healing |
| **Helm** | K8s YAMLs ka package manager + templating | Ek chart, alag environments |
| **Terraform** | Infra as Code: AWS resources code se banana | Repeatable, reviewable infra |
| **GitHub Actions** | CI: push pe test, build, scan apne aap | Automation |
| **Trivy** | Docker image mein security bugs (CVEs) dhoondhna | DevSecOps |
| **GHCR** | GitHub ki free container registry | Images rakhne ke liye |
| **ArgoCD** | GitOps: Git mein jo likha hai, cluster ko waisa hi rakhna | Auto deploy + easy rollback |
| **External Secrets Operator** | AWS SSM/Secrets Manager se secrets laakar K8s Secret banana | Passwords Git mein nahi jaate |
| **Prometheus / Grafana** | Metrics collect karna / dashboards banana | Monitoring + alerts |
| **FastAPI** | Python ka fast web framework | Backend API |
| **Redis** | In-memory cache, bahut fast | Popular links jaldi serve karna |
| **PostgreSQL** | SQL database | Links permanently save karna |
| **Nginx** | Web server | Frontend files serve karna |

---

## 4b. ✅ Phase 1 mein kya seekha

| Cheez | Humare yahan |
|---|---|
| **Cache-aside pattern** | Redirect pe pehle Redis dekho (hit). Na mile toh Postgres se lo aur Redis mein daal do (miss). `/metrics` mein `cache="hit/miss"` dikhta hai |
| **TTL** | Redis key 1 ghante baad apne aap delete. Memory bhar na jaye, isliye `maxmemory 64mb` + `allkeys-lru` (sabse purana hatao) |
| **Base62 code** | `a-z A-Z 0-9` ke 7 characters = 62⁷ ≈ 3.5 lakh crore combinations. `secrets` module = predictable nahi |
| **Reverse proxy** | Browser sirf Nginx (8088) se baat karta hai. Nginx `/api`, `/{code}` ko andar backend:8000 tak bhejta hai. Backend bahar exposed nahi |
| **Liveness vs Readiness** | `/healthz` = process zinda hai. `/readyz` = DB + Redis tak pahunch hai. K8s mein dono probes alag kaam karte hain |
| **Multi-stage build** | Stage 1 mein pip install, stage 2 mein sirf installed packages copy. Build tools final image mein nahi jaate |
| **Non-root container** | Backend uid 10001, Nginx uid 101. Isliye Nginx 8080 pe sunta hai (1024 se neeche ke ports ke liye root chahiye) |
| **depends_on + healthcheck** | Backend tabhi start hota hai jab Postgres aur Redis *healthy* hon, sirf *started* nahi |
| **Docker volume** | `pgdata`: container delete ho jaye, DB data bacha rehta hai. `down -v` se hi jaata hai |
| **.env** | Password code mein nahi, `.env` mein (gitignored). `.env.example` Git mein jaata hai, as a template |
| **12-factor config** | App saari settings environment variables se padhta hai, toh ek hi image laptop, k3s, kahin bhi chale |

---

## 5. 🧠 Important terms (interview ke liye)

| Term | Matlab |
|---|---|
| **Least privilege** | Sirf utni permission jitni zaroori ho |
| **Infrastructure as Code (IaC)** | Infra ko code mein likhna (Terraform) |
| **GitOps** | Git = single source of truth. Deploy Git ke through hi hota hai |
| **CI / CD** | Continuous Integration (test + build) / Continuous Delivery (deploy) |
| **Rolling update** | Purane pods ek-ek karke naye se badalna, zero downtime |
| **Idempotent** | Ek command 10 baar chalao, result ek hi (Terraform, `kubectl apply`) |
| **Cost optimization** | Idle auto-stop, free tier, sahi instance size |
| **Observability** | Logs + metrics + traces se system ko samajhna |
