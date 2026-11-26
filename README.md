# Smart Web Monitoring System

A full-featured, self-hostable uptime and performance monitoring dashboard.  
Monitor websites, APIs, TCP ports and heartbeat cron jobs — get alerts via email, Telegram or Discord — all on **free infrastructure**.

---

## Features

| Phase | Features |
|-------|----------|
| 1 | Auth (JWT + HttpOnly refresh cookie), user signup / login |
| 2 | Scheduled website checks, UP / DOWN / DEGRADED status, incident tracking, cron-job.org integration |
| 3 | Email (SMTP/Gmail), Telegram and Discord alert channels |
| 4 | Overview dashboard, response-time charts, uptime card |
| 5 | Incidents page, Performance page, Notifications page, Settings page |
| 6 | Pause / resume, keyword checks, maintenance windows, public status page, incident notes, CSV export |
| 7 | API monitoring (custom headers encrypted AES-256-GCM), response-time breakdown (DNS/Connect/TLS/TTFB), SSL expiry monitoring + alerts, TCP port monitoring, heartbeat monitoring, uptime badges, API keys |
| 8 | Docker Compose, GitHub Actions CI, Render + Vercel + Neon deployment, structured JSON logging |

---

## Screenshots

> Add screenshots to `docs/screenshots/` — see [`docs/screenshots/README.md`](docs/screenshots/README.md).

---

## Architecture

```
┌─────────────┐     HTTPS      ┌──────────────────────┐
│   Browser   │◄──────────────►│  Frontend (React)    │
│  (React SPA)│                │  Vercel / nginx:3080 │
└─────────────┘                └──────────┬───────────┘
                                          │ /api proxy
                               ┌──────────▼───────────┐
                               │  Backend (Express)   │
                               │  Render / Node:4000  │
                               └──┬──────────┬────────┘
                                  │          │
                    ┌─────────────▼──┐  ┌────▼──────────────┐
                    │  PostgreSQL    │  │  Alert channels   │
                    │  Neon (cloud) │  │  Gmail / Telegram │
                    └────────────────┘  │  Discord          │
                                        └───────────────────┘
                    ┌─────────────────────────────────┐
                    │  Scheduler (node-cron / cron-   │
                    │  job.org) — runs every 5 min    │
                    └─────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, React Router 6, Recharts, Lucide Icons, plain CSS |
| Backend | Node.js 20, Express 4, node-cron |
| Database | PostgreSQL 16 (Neon cloud or Docker) |
| Auth | JWT (access + HttpOnly refresh cookie), bcrypt |
| Encryption | AES-256-GCM for API monitor headers |
| Email | Nodemailer + Gmail SMTP |
| Telegram | Bot API (direct HTTPS) |
| Discord | Webhook |
| CI | GitHub Actions |
| Deploy | Render (backend), Vercel (frontend), Neon (database) |

---

## Quick Start — Docker Compose (recommended)

### Prerequisites
- Docker Desktop ≥ 24 (with Compose v2)
- Git

```bash
git clone https://github.com/your-username/web-monitor.git
cd web-monitor

# 1. Create root .env from the example
cp .env.example .env

# 2. Edit .env — fill in JWT secrets and optionally SMTP/Telegram.
#    Generate secrets:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
#    Run twice — first value → JWT_ACCESS_SECRET, second → JWT_REFRESH_SECRET.
#    For API monitor headers:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
#    → ENCRYPTION_KEY (64 hex chars)

# 3. Start everything (db + backend + frontend)
docker compose up --build

# App opens at http://localhost:3080
# Backend API at  http://localhost:4000
```

> **Cookie note for local Docker Compose:**  
> The backend sets `SameSite=Lax` and `Secure=false` when `NODE_ENV` is not `production`,
> so the refresh-token cookie works across the nginx proxy on localhost without HTTPS.

---

## Quick Start — Plain Node.js

### Prerequisites
- Node.js ≥ 20, npm ≥ 10
- PostgreSQL 16 (local) **or** a [Neon](https://neon.tech) free-tier project

```bash
git clone https://github.com/your-username/web-monitor.git
cd web-monitor

# ── Backend ──────────────────────────────────────────────────────────────────
cd backend
cp .env.example .env        # then edit .env with real values
npm install
npm run migrate             # idempotent — safe to run multiple times
npm start                   # http://localhost:4000

# ── Frontend (new terminal) ───────────────────────────────────────────────────
cd frontend
cp .env.example .env        # leave VITE_API_URL empty for local dev
npm install
npm run dev                 # http://localhost:5173
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Example | Notes |
|----------|----------|---------|-------|
| `DATABASE_URL` | ✅ | `postgresql://user:pass@host/db?sslmode=require` | Neon connection string |
| `JWT_ACCESS_SECRET` | ✅ | 32+ char random hex | `node -e "..."` |
| `JWT_REFRESH_SECRET` | ✅ | 32+ char random hex | Different from access secret |
| `JWT_ACCESS_EXPIRES_IN` | | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | | `7d` | Refresh token lifetime |
| `FRONTEND_URL` | | `https://your-app.vercel.app` | CORS allowed origin |
| `CRON_SECRET` | | any random string | Must match cron-job.org header |
| `ALLOW_PRIVATE_URLS` | | `false` | Set `true` only for local testing |
| `MAX_WEBSITES_PER_USER` | | `20` | Soft limit per account |
| `SMTP_HOST` | | `smtp.gmail.com` | Email alerts |
| `SMTP_PORT` | | `587` | |
| `SMTP_USER` | | `you@gmail.com` | |
| `SMTP_PASS` | | Gmail App Password | Never commit this |
| `SMTP_FROM` | | `you@gmail.com` | |
| `TELEGRAM_BOT_TOKEN` | | `123456:ABC...` | From BotFather |
| `ENCRYPTION_KEY` | | 64 hex chars | For API monitor headers |
| `PORT` | | `4000` | |
| `NODE_ENV` | | `production` | |

### Frontend (`frontend/.env`)

| Variable | Required | Example | Notes |
|----------|----------|---------|-------|
| `VITE_API_URL` | | `https://your-backend.onrender.com` | Leave empty for local dev (Vite proxy) |

---

## Create a Gmail App Password

1. Enable 2-Step Verification on your Google account.
2. Go to **Google Account → Security → 2-Step Verification → App passwords**.
3. Select app: **Mail**, device: **Other** → give it a name → **Generate**.
4. Copy the 16-char password → paste as `SMTP_PASS`.

---

## Create a Telegram Bot

1. Open [@BotFather](https://t.me/BotFather) in Telegram → `/newbot`.
2. Follow prompts → copy the token → `TELEGRAM_BOT_TOKEN`.
3. To get your **Chat ID**: message [@userinfobot](https://t.me/userinfobot) or send a message to your bot then call:
   ```
   https://api.telegram.org/bot<TOKEN>/getUpdates
   ```
   The `chat.id` field in the response is your chat ID (may be negative for groups).

---

## Create a Discord Webhook

1. In your Discord server: **Server Settings → Integrations → Webhooks → New Webhook**.
2. Choose a channel → **Copy Webhook URL**.
3. The URL must start with `https://discord.com/api/webhooks/` or `https://discordapp.com/api/webhooks/`.

---

## Deployment (free tier)

### Database — Neon
1. Create a free project at [neon.tech](https://neon.tech).
2. Copy the **Pooled connection string** (with `?sslmode=require`).
3. Set `DATABASE_URL` in both Render and local `.env`.

### Backend — Render
1. Push this repo to GitHub.
2. Create a **New Web Service** on [render.com](https://render.com):
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `node scripts/migrate.js && node src/server.js`
   - **Health Check Path:** `/health`
3. Add all required environment variables in the Render dashboard.
4. The start command runs migrations (idempotent) before starting the server — no separate release phase needed.

### Frontend — Vercel
1. Import the repo on [vercel.com](https://vercel.com).
2. **Framework Preset:** Vite
3. **Root Directory:** `frontend`
4. **Build Command:** `npm run build`
5. **Output Directory:** `dist`
6. Add environment variable:
   - `VITE_API_URL` = `https://your-backend.onrender.com`
7. The included `vercel.json` rewrites all routes to `index.html` for React Router.

### External scheduler — cron-job.org
1. Create a free account at [cron-job.org](https://cron-job.org).
2. Create a new cron job:
   - **URL:** `https://your-backend.onrender.com/api/internal/run-checks`
   - **Method:** POST
   - **Header:** `x-cron-secret: <your CRON_SECRET value>`
   - **Schedule:** Every 5 minutes
3. This keeps the scheduler running even when Render's free tier sleeps the backend.

---

## Production Checklist

- [ ] `NODE_ENV=production`
- [ ] `FRONTEND_URL` = exact Vercel app URL (no trailing slash)
- [ ] `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are unique, 32+ char random strings
- [ ] `ENCRYPTION_KEY` = 64 hex chars (required for API monitors with custom headers)
- [ ] `CRON_SECRET` is set and matches cron-job.org header
- [ ] `ALLOW_PRIVATE_URLS=false`
- [ ] `DATABASE_URL` uses `sslmode=require`
- [ ] SMTP / Telegram credentials set if you want alerts
- [ ] cron-job.org job is active and returns 202

---

## Running Tests

```bash
# Backend: 124 unit tests + 16 HTTP integration tests
cd backend
npm test

# Frontend: 43 Vitest tests (pure utility helpers)
cd frontend
npm test
```

---

## API Overview

All endpoints under `/api/` require `Authorization: Bearer <token>` or `x-api-key: <key>`.  
API keys are **read-only** (GET only).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/signup` | Create account |
| POST | `/api/auth/login` | Login → access token + refresh cookie |
| POST | `/api/auth/refresh` | Refresh access token |
| POST | `/api/auth/logout` | Clear cookie |
| GET/PUT | `/api/me` | Profile + update name |
| POST | `/api/me/change-password` | Change password |
| GET/POST | `/api/websites` | List / create monitors |
| GET/PUT/DELETE | `/api/websites/:id` | Get / update / delete monitor |
| PATCH | `/api/websites/:id/pause` | Pause or resume |
| GET | `/api/websites/:id/results` | Check history |
| GET/POST/DELETE | `/api/websites/:id/maintenance` | Maintenance windows |
| GET | `/api/incidents` | List incidents |
| GET/POST/DELETE | `/api/incidents/:id/notes` | Incident notes |
| GET | `/api/notifications` | Notification history |
| GET/POST/PUT/DELETE | `/api/notification-channels` | Alert channels |
| GET | `/api/dashboard/summary` | Overview stats |
| GET | `/api/dashboard/response-time` | Response time chart data |
| GET | `/api/dashboard/performance` | Performance stats |
| GET | `/api/dashboard/ssl-expiring` | SSL expiring soon list |
| GET/POST/DELETE | `/api/api-keys` | API key management |
| GET/POST | `/api/heartbeat/:token` | Record heartbeat ping (no auth) |
| GET | `/api/public/status/:slug` | Public status page (no auth) |
| GET | `/api/public/badge/:id.svg` | Uptime badge SVG (no auth) |
| GET/POST/DELETE | `/api/export/results.csv` | Export check history |
| GET/POST | `/api/export/incidents.csv` | Export incidents |
| POST | `/api/internal/run-checks` | Trigger checks (cron-job.org) |
| GET | `/health` | Health check |

---

## Free-Tier Limits and Workarounds

| Service | Free Limit | Workaround |
|---------|-----------|-----------|
| Render web service | Spins down after 15 min inactivity | cron-job.org pings every 5 min |
| Neon database | 0.5 GB storage, 1 compute unit | Adequate for ≤ 50 monitors |
| Vercel | 100 GB bandwidth/month | CDN cache for static assets |
| cron-job.org | 5-min minimum interval | Sufficient for monitoring |
| Gmail SMTP | 500 emails/day | Adequate for personal use |
| Telegram Bot | Unlimited messages | Free |

---

## Security Notes

- Refresh tokens live in `HttpOnly; SameSite=Lax` cookies — not accessible to JavaScript.
- Access tokens are kept in memory only (never `localStorage`).
- API monitor header values are encrypted at rest with AES-256-GCM (random IV per value).
- Heartbeat tokens return plain `404` for unknown tokens — no information leak.
- SSRF protection blocks private IPs and localhost for HTTP/API/TCP monitors.
- Public status and badge endpoints never expose URLs, emails or error details.
- All secrets are loaded from environment variables — never hardcoded.

---

## Future Work (not in scope)

- Multi-region checks (AWS Lambda edge)
- AI-assisted incident diagnosis
- Paid alert channels (PagerDuty, Slack, SMS)
- Multi-user organisations / team accounts
- SLA reports and PDF export
- Anomaly detection on response times
