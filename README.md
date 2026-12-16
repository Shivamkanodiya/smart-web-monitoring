# Smart Web Monitoring System (WebMonitor)

A full-stack, self-hostable uptime, performance, SSL, and cron heartbeat monitoring platform built with **Node.js**, **Express**, **PostgreSQL**, and **React** — designed to run end-to-end on **100% free-tier infrastructure**.

Monitor HTTP websites, custom API endpoints, TCP ports, and scheduled cron jobs, inspect DNS/Connect/TLS/TTFB latency breakdowns, publish public status pages and README SVG badges, and receive instant failure and recovery alerts via **Email (SMTP)**, **Telegram**, and **Discord**.

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [How Monitoring Works](#how-monitoring-works)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Screenshots](#screenshots)
- [Quick Start — Docker Compose](#quick-start--docker-compose)
- [Run Locally (Step-by-Step Guide from GitHub)](#run-locally-step-by-step-guide-from-github)
- [Environment Variables](#environment-variables)
- [Alert Channel Setup](#alert-channel-setup)
- [Running Tests](#running-tests)
- [API Reference](#api-reference)
- [Deployment (Free Tier)](#deployment-free-tier)
- [GitHub Actions (CI & Backup Scheduler)](#github-actions-ci--backup-scheduler)
- [Production Checklist](#production-checklist)
- [Security & Rate Limiting](#security--rate-limiting)
- [Free-Tier Limits & Workarounds](#free-tier-limits--workarounds)
- [Further Documentation](#further-documentation)

---

## Features

### Monitoring Types
- **HTTP / HTTPS Monitors (`http`)**: Status code checks, configurable check intervals (`5–1440` min), timeout (`5–30` s), degraded latency threshold, optional expected body keyword check, and 3-attempt outage confirmation.
- **API Monitors (`api`)**: Supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, and `HEAD`, optional JSON request body, custom expected status code (defaults to any `2xx`/`3xx`), and custom headers encrypted at rest with **AES-256-GCM**.
- **TCP Port Monitors (`tcp`)**: Raw socket connection checks for ports `1–65535` (databases, SMTP, SSH, custom services) with DNS + SSRF validation.
- **Heartbeat / Cron Monitors (`heartbeat`)**: Generates a private ping URL (`GET` or `POST /api/heartbeat/:token`) with configurable interval and grace window; marks the monitor `DOWN` and opens an incident if a cron job misses its check-in, and auto-resolves on the next ping.

### Observability, Analytics & Incidents
- **Overview Command Centre**: 5 KPI stat cards (Total, UP, DOWN, Degraded, Open Incidents), average response time area chart (`24h` / `7d` / `30d`), SVG **Overall Uptime** donut ring with check breakdown, **SSL Expiring Soon** alert panel, **Monitored Websites** table, **Recent Incidents**, and **Recent Alerts**.
- **Latency Breakdown (`http` / `api`)**: Captures `dns_ms`, `connect_ms`, `tls_ms`, `ttfb_ms`, and total `response_ms` per check with a stacked timing bar and history table on monitor detail pages.
- **SSL Expiry Monitoring**: Daily TLS certificate checks for `https://` monitors stored in `ssl_checks`, with days-left badges and threshold alerts at **30**, **14**, and **7** days remaining (once per threshold, resetting on renewal).
- **Performance Analytics**: Period-over-period response time comparison (`% faster / slower`), slowest check tracking, time-series chart, and per-website latency comparison bar chart.
- **Incident Management**: Automatic incident lifecycle (`OPEN` → `RESOLVED`) with related check logs, duration tracking, and user **incident notes** for post-mortems.
- **Maintenance Windows & Pause**: Schedule maintenance windows (suppressed checks are logged as `MAINTENANCE` without triggering incidents or hurting uptime %) or pause/resume individual monitors.

### Alerting, Sharing & Developer Access
- **Multi-Channel Alerts**: Email (`nodemailer` / Gmail SMTP), Telegram Bot API, and Discord Webhooks with failure, recovery, SSL expiry, and test notifications — delivered concurrently via `Promise.allSettled`.
- **Public Status Pages (`/status/:slug`)**: Shareable zero-auth status page with 30-day daily uptime history bars, hiding URLs, emails, and internal errors.
- **Embeddable SVG Badges**: Live 30-day uptime badges at `/api/public/badge/:websiteId.svg` (for public monitors) with 5-minute cache headers and copyable Markdown snippet.
- **CSV Exports & Read-Only API Keys**: Download check history or incident CSVs (with formula-injection escaping), and create scoped read-only `x-api-key` keys (`wm_...`, SHA-256 hashed at rest).
- **Dark Mode**: Full light and dark themes powered by CSS custom properties (`tokens.css`).

---

## Architecture

```text
┌───────────────────┐     HTTPS      ┌──────────────────────────┐
│   Browser SPA     │◄──────────────►│   Frontend (React 18)    │
│  (React Router 6) │                │  Vercel / nginx (:3080)  │
└───────────────────┘                └────────────┬─────────────┘
                                                  │ /api proxy (or VITE_API_URL)
                                     ┌────────────▼─────────────┐
                                     │   Backend (Express 4)    │
                                     │   Render / Node (:4000)  │
                                     └──┬───────────┬──────────┘
                                        │           │
                       ┌────────────────▼─┐    ┌────▼──────────────────┐
                       │  PostgreSQL 16   │    │    Alert Delivery     │
                       │  Neon / Docker   │    │  Gmail SMTP · Telegram│
                       └──────────────────┘    │  Discord Webhooks     │
                                               └───────────────────────┘
                       ┌────────────────────────────────────────┐
                       │  Scheduler (node-cron + cron-job.org)  │
                       │  Checks · Heartbeats · SSL · Cleanup   │
                       └────────────────────────────────────────┘
```

---

## How Monitoring Works

1. **Scheduled & External Triggers**: Inside Node, `node-cron` checks due monitors every minute, evaluates overdue heartbeats, runs daily SSL inspections, and cleans up old check rows (`> 90` days). On free hosts that sleep after inactivity (such as Render), [cron-job.org](https://cron-job.org) calls `POST /api/internal/run-checks` with `x-cron-secret` every 5 minutes.
2. **3-Attempt Confirmation**: A single failed HTTP/API/TCP check retries (with short backoff) up to 3 attempts before marking the monitor `DOWN` and opening an incident, preventing false-positive alerts from brief network blips.
3. **Maintenance Suppression**: Active maintenance windows record checks as `MAINTENANCE` and skip incident creation/alerts and uptime penalties.
4. **Recovery**: Once a `DOWN` monitor passes a check (or receives a heartbeat ping), the open incident is automatically resolved inside a DB transaction and recovery notifications are sent.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router 6, Recharts, Lucide Icons, Axios, plain CSS + CSS tokens |
| **Backend** | Node.js ≥ 20, Express 4, `node-cron`, `express-rate-limit`, `helmet`, `cors` |
| **Database** | PostgreSQL 16 (`pg` connection pool, 11 idempotent SQL migrations) |
| **Authentication** | JWT (`jsonwebtoken`) — in-memory access token + `HttpOnly` refresh cookie, `bcrypt` (12 rounds) |
| **Encryption & Security** | Node `crypto` AES-256-GCM (encrypted API headers), SHA-256 API key hashing, SSRF private-IP blocking |
| **Notifications** | `nodemailer` (SMTP), Telegram Bot HTTPS API, Discord Webhooks |
| **Testing** | Backend: custom unit suite + Jest + Supertest · Frontend: Vitest |
| **Containers & CI** | Docker (multi-stage non-root backend, nginx frontend), Docker Compose, GitHub Actions |

---

## Project Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                     # Backend tests, frontend tests + build, Docker image build check
│   └── run-checks.yml             # Optional manual/backup GitHub Actions check trigger
├── backend/
│   ├── migrations/                # 001..011 idempotent SQL migrations
│   ├── scripts/
│   │   ├── migrate.js             # Idempotent migration runner
│   │   └── unit-test.js           # Pure helper & logic unit test suite (124 assertions)
│   ├── src/
│   │   ├── __tests__/http.test.js # Jest + Supertest HTTP route & security tests (16 tests)
│   │   ├── config/                # env.js (single validated env loader), db.js (pg pool)
│   │   ├── controllers/           # auth, websites, incidents, incident-notes, dashboard, me, internal, notification-channels, notifications
│   │   ├── middleware/            # auth (JWT + read-only x-api-key), validate, errorHandler
│   │   ├── routes/                # Express route modules mounted under /api/* and /health
│   │   ├── services/              # checker, scheduler, ssl, heartbeat, alerts, incidents, websites, dashboard, api-keys, auth, public-status
│   │   ├── utils/                 # check-status, ssrf, uptime, alert-messages, mask, phase6-helpers, phase7-helpers, logger
│   │   ├── app.js                 # Express app, helmet, rate limits, CORS, routes
│   │   └── server.js              # DB connectivity check, scheduler startup, HTTP listen + graceful error logs
│   ├── Dockerfile                 # Multi-stage production image running as non-root appuser
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── __tests__/             # Vitest suites (formatters & status color mappings — 43 tests)
│   │   ├── components/            # layout (AppShell, Header, Sidebar, ProtectedRoute), ui, charts, websites, incidents, notifications
│   │   ├── contexts/              # AuthContext
│   │   ├── hooks/                 # useFetch, usePoll, useDarkMode
│   │   ├── pages/                 # Overview, Websites, WebsiteDetail, Incidents, Performance, NotificationsPage, Settings, PublicStatusPage, Login, Signup
│   │   ├── services/              # Axios client + resource API wrappers
│   │   ├── styles/                # tokens.css (light + dark variables), global.css
│   │   └── utils/                 # formatters, statusColors
│   ├── Dockerfile                 # Node build + nginx SPA server
│   ├── nginx.conf                 # SPA fallback + /api/ reverse proxy
│   ├── vercel.json                # SPA rewrite rule for Vercel
│   └── .env.example
├── docs/screenshots/              # Screenshot guide and placeholders
├── docker-compose.yml             # Postgres 16 + backend + frontend stack
├── render.yaml                    # Render free-tier web service blueprint
├── .env.example                   # Root environment template for Docker Compose
├── TESTING.md                     # End-to-end manual verification & test checklist
└── README.md
```

---

## Screenshots

Add screenshots to `docs/screenshots/` following [`docs/screenshots/README.md`](docs/screenshots/README.md) (`overview.png`, `websites.png`, `website-detail.png`, `incidents.png`, `performance.png`, `public-status.png`, `dark-mode.png`).

---

## Quick Start — Docker Compose

### Prerequisites
- Docker Desktop ≥ 24 (with Compose v2)
- Git and Node.js (or OpenSSL) to generate random hex secrets

```bash
git clone https://github.com/Shivamkanodiya/smart-web-monitoring.git
cd smart-web-monitoring

# 1. Create root .env from the template
cp .env.example .env
```

Generate cryptographic secrets and paste them into `.env`:

```bash
# Run 3 times for: JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Start PostgreSQL, backend (runs migrations automatically), and nginx frontend:

```bash
docker compose up --build
```

- **Frontend**: `http://localhost:3080`
- **Backend API / Health**: `http://localhost:4000/health`

> **Local Compose cookie note**: When `NODE_ENV` is not `production`, or when accessing via the same-origin nginx `/api` proxy at `http://localhost:3080`, keep `VITE_API_URL` empty in root `.env` so API requests stay same-origin over HTTP without requiring HTTPS cookies.

---

## Run Locally (Step-by-Step Guide from GitHub)

Follow these steps if you cloned this repository from GitHub and want to run both the backend and frontend locally on Windows, macOS, or Linux.

### Prerequisites
- **Git**
- **Node.js ≥ 20** and **npm ≥ 10** — verify with:
  ```bash
  node -v
  npm -v
  ```
- A free **[Neon](https://neon.tech)** PostgreSQL database *(or local PostgreSQL 16)*

---

### Step 1 — Clone the repository

```bash
git clone https://github.com/Shivamkanodiya/smart-web-monitoring.git
cd smart-web-monitoring
```

---

### Step 2 — Create a free Neon PostgreSQL database

1. Go to [neon.tech](https://neon.tech) and sign in (free plan works).
2. Click **New project**, pick the region closest to you, keep **Postgres database** enabled, and click **Create project**.
3. Click **Connect** in the project dashboard.
4. Make sure **Connection pooling** is turned **ON**.
5. Copy the connection string — it looks like:
   ```text
   postgresql://neondb_owner:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require
   ```

*(If using local PostgreSQL instead of Neon, create a database named `webmonitor` and use `postgresql://postgres:yourpass@localhost:5432/webmonitor`.)*

---

### Step 3 — Create and fill `backend/.env`

Copy the template:

```bash
# macOS / Linux / Git Bash
cd backend
cp .env.example .env
```

```powershell
# Windows PowerShell
cd backend
Copy-Item .env.example .env
```

Generate the required random secrets (run this command **3 times** — once each for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `ENCRYPTION_KEY`, and optionally once more for `CRON_SECRET`):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Open `backend/.env` and set these values:

```env
NODE_ENV=development
PORT=4000

# Paste your Neon pooled connection string here:
DATABASE_URL=postgresql://neondb_owner:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require

# Paste three different generated 64-char hex strings:
JWT_ACCESS_SECRET=<paste-secret-1>
JWT_REFRESH_SECRET=<paste-secret-2>
ENCRYPTION_KEY=<paste-secret-3>

JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Vite runs on port 5173 locally:
FRONTEND_URL=http://localhost:5173

# Any random string (used when calling /api/internal/run-checks):
CRON_SECRET=local-dev-cron-secret

# Allow monitoring http://localhost/... during local testing (set false in production!):
ALLOW_PRIVATE_URLS=true
MAX_WEBSITES_PER_USER=20
```

> **Optional variables**: Leave `SMTP_*` and `TELEGRAM_BOT_TOKEN` commented out or at placeholder values unless you want to test live Email/Telegram delivery. Alerts fail gracefully when not configured.

---

### Step 4 — Install backend dependencies & run database migrations

Still inside `backend/`:

```bash
npm install
npm run migrate
```

Expected output:
```text
[migrate] Connected to database
[migrate] Running 001_create_users.sql …
...
[migrate] ✓ 011_phase7_schema.sql
[migrate] All migrations complete.
```

*(Migrations are idempotent — re-running `npm run migrate` is always safe.)*

---

### Step 5 — Start the backend server (Terminal 1)

```bash
npm start
```

*(Or use `npm run dev` for automatic restarts via nodemon.)*

Expected log lines:
```text
{"level":"info","message":"Database connection OK"}
{"level":"info","message":"Scheduler started"}
{"level":"info","message":"Server started","port":4000,"env":"development"}
```

Leave **Terminal 1** open. Verify it responds at `http://localhost:4000/health`:

```bash
curl http://localhost:4000/health
# Expected: {"status":"ok","timestamp":"..."}
```

---

### Step 6 — Configure & start the frontend (Terminal 2)

Open a **new terminal** at the project root:

```bash
# macOS / Linux / Git Bash
cd frontend
cp .env.example .env
```

```powershell
# Windows PowerShell
cd frontend
Copy-Item .env.example .env
```

Keep `VITE_API_URL=` empty inside `frontend/.env` so Vite's dev proxy forwards `/api/*` directly to `http://localhost:4000` (this ensures `HttpOnly` refresh cookies work on `localhost`).

Install dependencies and start Vite:

```bash
npm install            # If npm reports a peer dependency conflict with Vite/Vitest, run: npm install --legacy-peer-deps
npm run dev
```

Expected output:
```text
VITE v5.x.x  ready
➜  Local:   http://localhost:5173/
```

---

### Step 7 — Open the app & verify locally

1. Open **`http://localhost:5173`** in your browser — you will be redirected to `/login`.
2. Click **Create one** (`/signup`) and register an account (first-time DB starts empty).
3. You will be logged in and taken straight to **`/overview`**.
4. Go to **Monitored Websites → Add Website** and create your first monitor:
   - Public URL test: `https://example.com`
   - Local server test (works because `ALLOW_PRIVATE_URLS=true`): `http://localhost:4000/health`
5. Wait up to 5 minutes for the cron cycle, or trigger an immediate check cycle in **Terminal 3**:
   ```bash
   # macOS / Linux / Git Bash
   curl -X POST http://localhost:4000/api/internal/run-checks -H "x-cron-secret: local-dev-cron-secret"
   ```
   ```powershell
   # Windows PowerShell
   Invoke-WebRequest -Uri "http://localhost:4000/api/internal/run-checks" -Method POST -Headers @{ "x-cron-secret" = "local-dev-cron-secret" }
   ```
6. Refresh **`/overview`** or **`/performance`** — you will see `UP` status, response times, the **Overall Uptime** donut ring, and chart data.

---

### Common Local Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Backend exits immediately (`[env] Required variable "..." is missing`) | `DATABASE_URL` or `JWT_*` still has placeholder text in `backend/.env` | Replace placeholders in `backend/.env` with your Neon URL and 32+ char secrets |
| `relation "users" does not exist` on signup/login | Migrations haven't run yet | Run `npm run migrate` inside `backend/` |
| Login/signup fails with `429 Too many requests` | Auth rate limiter (`20 req / 15 min`) tripped | Restart the backend (`Ctrl + C`, then `npm start`) |
| `VITE_API_URL` / CORS / cookie issues locally | `VITE_API_URL` set to a different origin or `FRONTEND_URL` mismatch | Leave `VITE_API_URL=` empty in `frontend/.env` and set `FRONTEND_URL=http://localhost:5173` in `backend/.env` |
| `EADDRINUSE` on port `4000` or `5173` | Another terminal already running the server | Stop the existing process or change `PORT` in `backend/.env` |

---

## Environment Variables

All backend environment variables are loaded and validated in one place: [`backend/src/config/env.js`](backend/src/config/env.js). Required variables exit the process on startup if left empty or set to template placeholders.

### Backend (`backend/.env` or Render)

| Variable | Required | Default / Example | Description |
|---|---|---|---|
| `DATABASE_URL` | ✅ | `postgresql://user:pass@host/db?sslmode=require` | PostgreSQL / Neon pooled connection string |
| `JWT_ACCESS_SECRET` | ✅ | 64-char hex | Secret for short-lived access JWTs |
| `JWT_REFRESH_SECRET` | ✅ | 64-char hex (unique) | Secret for refresh cookie JWTs |
| `JWT_ACCESS_EXPIRES_IN` | | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | | `7d` | Refresh token TTL |
| `FRONTEND_URL` | | `http://localhost:5173` | Allowed CORS origin (set to exact Vercel URL in prod) |
| `CRON_SECRET` | Recommended | random string | Required in `x-cron-secret` header for `/api/internal/run-checks` |
| `ENCRYPTION_KEY` | Recommended | 64-char hex (`32` bytes) | AES-256-GCM key for encrypting API monitor custom headers |
| `ALLOW_PRIVATE_URLS` | | `false` | Set `true` only locally to test `localhost`/LAN URLs; keep `false` in prod |
| `MAX_WEBSITES_PER_USER` | | `20` | Per-account monitor cap |
| `EMAIL_WEBHOOK_URL` | Recommended (Render Free) | `https://script.google.com/macros/s/.../exec` | HTTPS email relay (Apps Script) when SMTP ports are blocked (never logged) |
| `EMAIL_WEBHOOK_SECRET` | Recommended (Render Free) | random hex string | Shared secret sent to `EMAIL_WEBHOOK_URL` (never logged) |
| `SMTP_HOST` | | `smtp.gmail.com` | SMTP fallback when `EMAIL_WEBHOOK_URL` is unset |
| `SMTP_PORT` | | `587` | SMTP port (`465` uses TLS, `587` uses STARTTLS) |
| `SMTP_USER` | | `you@gmail.com` | SMTP username |
| `SMTP_PASS` | | Gmail App Password | SMTP password (never logged) |
| `SMTP_FROM` | | `you@gmail.com` | Sender address |
| `TELEGRAM_BOT_TOKEN` | | `123456:ABC...` | Bot token from `@BotFather` (never logged) |
| `PORT` | | `4000` | HTTP port |
| `NODE_ENV` | | `development` | Set `production` in deployed environments |

### Frontend (`frontend/.env` or Vercel)

| Variable | Required | Default / Example | Description |
|---|---|---|---|
| `VITE_API_URL` | Prod only | `https://your-backend.onrender.com` | Leave empty in local Vite dev & Docker Compose (proxied via `/api`) |

---

## Alert Channel Setup

### Gmail via Apps Script (Email Alerts on Render Free Tier)
Render Free Web Services block outbound SMTP ports (`25`, `465`, `587`), so sending via an HTTPS Apps Script Web App (`port 443`, up to 100 emails/day free with `@gmail.com`) avoids `ETIMEDOUT`:
1. Go to [script.google.com](https://script.google.com) → **New project**.
2. Paste a `doPost(e)` handler that checks `data.secret`, then calls `MailApp.sendEmail(data.to, data.subject, data.text)` and returns `{ ok: true }`.
3. Click **Deploy → New deployment → Web app** (**Execute as: Me**, **Who has access: Anyone**) → authorize Gmail → copy the `/exec` URL.
4. Set `EMAIL_WEBHOOK_URL` and `EMAIL_WEBHOOK_SECRET` in Render.

### Gmail SMTP (Local / Docker Fallback)
1. Enable **2-Step Verification** on your Google account.
2. Open **Google Account → Security → 2-Step Verification → App passwords**.
3. Create an app password (Mail / Custom name) and paste the 16-character password into `SMTP_PASS`.

### Telegram Bot
1. Open [@BotFather](https://t.me/BotFather) on Telegram and run `/newbot`.
2. Copy the bot token into `TELEGRAM_BOT_TOKEN`.
3. Message your bot once (or add it to a group), then fetch your chat ID from `https://api.telegram.org/bot<TOKEN>/getUpdates` (or use `@userinfobot`) and add that numeric ID in **Notifications → Channels**.

### Discord Webhook
1. Open Discord **Server Settings → Integrations → Webhooks → New Webhook**.
2. Copy the webhook URL (`https://discord.com/api/webhooks/...`) and add it in **Notifications → Channels**.

---

## Running Tests

```bash
# Backend: 124 pure unit tests + 16 Jest/Supertest HTTP tests (no live DB needed)
cd backend
npm test

# Frontend: 43 Vitest utility tests + production bundle check
cd frontend
npm test
npm run build
```

For full manual test procedures across Phases 1–8, see [`TESTING.md`](TESTING.md).

---

## API Reference

Protected routes accept either `Authorization: Bearer <accessToken>` or `x-api-key: <apiKey>`.  
API keys are **strictly read-only (`GET` only)** — write requests (`POST`, `PUT`, `PATCH`, `DELETE`) and `/api/api-keys` management require a JWT session.

| Category | Method(s) | Path | Auth | Notes |
|---|---|---|---|---|
| **Health** | `GET` | `/health` | Public | Returns `{ status: "ok", timestamp }` |
| **Auth** | `POST` | `/api/auth/signup` | Public | Create account (`409` on duplicate email) |
| | `POST` | `/api/auth/login` | Public | Returns access token + `HttpOnly` refresh cookie |
| | `POST` | `/api/auth/refresh` | Cookie | Issues fresh access token from cookie |
| | `POST` | `/api/auth/logout` | Public | Clears refresh cookie |
| **Account** | `GET`, `PUT` | `/api/me` | JWT / Key (`GET`) | Profile & display name update |
| | `POST` | `/api/me/change-password` | JWT | Verifies current password before updating |
| **Monitors** | `GET`, `POST` | `/api/websites` | JWT / Key (`GET`) | List / create (`http`, `api`, `tcp`, `heartbeat`) |
| | `GET`, `PUT`, `DELETE` | `/api/websites/:id` | JWT / Key (`GET`) | Monitor details, uptime, latest SSL, update, delete |
| | `PATCH` | `/api/websites/:id/pause` | JWT | Pause or resume monitoring |
| | `GET` | `/api/websites/:id/results` | JWT / Key | Check results (`24h`, `7d`, `30d`) with timing breakdown |
| | `GET`, `POST`, `DELETE` | `/api/websites/:id/maintenance` (`/:windowId`) | JWT / Key (`GET`) | Scheduled maintenance windows |
| **Incidents** | `GET` | `/api/incidents` | JWT / Key | Paginated incidents (`?status=`, `?website_id=`) |
| | `GET` | `/api/incidents/:id` | JWT / Key | Incident details + related checks |
| | `GET`, `POST`, `DELETE` | `/api/incidents/:id/notes` (`/:noteId`) | JWT / Key (`GET`) | Post-mortem notes |
| **Alerts** | `GET` | `/api/notifications` | JWT / Key | Sent/failed notification log |
| | `GET`, `POST`, `PUT`, `DELETE` | `/api/notification-channels` (`/:id`) | JWT / Key (`GET`) | Masked targets in responses |
| | `POST` | `/api/notification-channels/:id/test` | JWT | Sends a live test alert |
| **Dashboard** | `GET` | `/api/dashboard/summary` | JWT / Key | Counts, uptime %, `goodChecks`, `downChecks`, `avgResponseMs` |
| | `GET` | `/api/dashboard/response-time` | JWT / Key | Time-bucketed response series |
| | `GET` | `/api/dashboard/performance` | JWT / Key | Avg/slowest latency, period delta, per-site comparison |
| | `GET` | `/api/dashboard/ssl-expiring` | JWT / Key | Non-paused HTTPS sites with `<= 30` days left |
| **API Keys** | `GET`, `POST`, `DELETE` | `/api/api-keys` (`/:id`) | JWT only | Plaintext key shown once on creation |
| **Exports** | `GET` | `/api/export/results.csv` | JWT / Key | CSV download for one monitor |
| | `GET` | `/api/export/incidents.csv` | JWT / Key | CSV download for user incidents |
| **Public** | `GET`, `POST` | `/api/heartbeat/:token` | Public | Records cron ping (`404` for unknown token) |
| | `GET` | `/api/public/status/:slug` | Public | Safe 30-day public status JSON |
| | `GET` | `/api/public/badge/:id.svg` | Public | 30-day SVG badge for public monitors (`Cache-Control: max-age=300`) |
| **Internal** | `POST` | `/api/internal/run-checks` | `x-cron-secret` | Triggers due checks, heartbeats, SSL checks (`202 Accepted`) |

---

## Deployment (Free Tier)

### 1. Database — Neon
1. Create a free project at [neon.tech](https://neon.tech).
2. Open **Connect** → enable **Connection pooling** → copy the connection string (`?sslmode=require`).

### 2. Backend — Render
1. Push your repository to GitHub.
2. Create a **New Web Service** on [render.com](https://render.com) (matching [`render.yaml`](render.yaml)):
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `node scripts/migrate.js && node src/server.js`
   - **Health Check Path**: `/health`
3. Add all production environment variables in the Render dashboard (`NODE_ENV=production`, `DATABASE_URL`, `JWT_*`, `ENCRYPTION_KEY`, `CRON_SECRET`, `FRONTEND_URL`, `ALLOW_PRIVATE_URLS=false`, optional SMTP/Telegram).

### 3. Frontend — Vercel
1. Import the repository on [vercel.com](https://vercel.com):
   - **Framework Preset**: Vite
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
2. Add `VITE_API_URL` = `https://your-render-backend.onrender.com`.
3. [`frontend/vercel.json`](frontend/vercel.json) rewrites all client routes to `/index.html` so deep links and `/status/:slug` work cleanly.

### 4. Scheduler — cron-job.org
1. Create a free job at [cron-job.org](https://cron-job.org):
   - **URL**: `https://your-render-backend.onrender.com/api/internal/run-checks`
   - **Method**: `POST`
   - **Header**: `x-cron-secret: <your CRON_SECRET>`
   - **Schedule**: Every 5 minutes
2. Keeps monitoring active even when Render's free instance spins down between requests.

---

## GitHub Actions (CI & Backup Scheduler)

- **[`.github/workflows/ci.yml`](.github/workflows/ci.yml)**: Runs automatically on every push and pull request:
  1. Backend `npm ci` + `npm test` (with placeholder env vars)
  2. Frontend `npm ci --legacy-peer-deps` + `npm test` + `npm run build`
  3. Builds both Docker images (`backend` and `frontend`) to catch Dockerfile regressions
- **[`.github/workflows/run-checks.yml`](.github/workflows/run-checks.yml)**: Optional backup workflow (`workflow_dispatch` enabled; schedule commented out by default). Exits gracefully if `BACKEND_URL` / `CRON_SECRET` repo secrets aren't set. Note that GitHub pauses scheduled workflows after 60 days of repo inactivity on public repos and limits free minutes on private repos — keep **cron-job.org** as the primary scheduler.

---

## Production Checklist

- [ ] `NODE_ENV=production`
- [ ] `ALLOW_PRIVATE_URLS=false`
- [ ] `FRONTEND_URL` matches exact Vercel domain (no trailing slash)
- [ ] `DATABASE_URL` points to Neon pooled endpoint with `sslmode=require`
- [ ] Unique `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY` (64 hex chars), and `CRON_SECRET`
- [ ] `VITE_API_URL` set in Vercel to Render HTTPS URL
- [ ] Email / Telegram credentials configured (if using those channels)
- [ ] cron-job.org job enabled and returning `202`

---

## Security & Rate Limiting

- **Auth Storage**: Access tokens live in JS module memory only (never `localStorage`); refresh tokens use `HttpOnly; SameSite=Lax` cookies (`Secure` in production).
- **Secrets at Rest**: Passwords hashed with `bcrypt`; API monitor custom headers encrypted with **AES-256-GCM** (random IV per value, values masked as `"hidden"` in API responses); API keys stored as **SHA-256** hashes (`key_hash`) and revealed once on creation.
- **SSRF Protection**: HTTP, API, and TCP monitors validate hostnames and resolved IPs against loopback, link-local, and RFC 1918/private IPv4/IPv6 ranges unless `ALLOW_PRIVATE_URLS=true`.
- **Privacy**: Public `/api/public/status/:slug`, `/api/public/badge/:id.svg`, and `/api/heartbeat/:token` endpoints never leak URLs, emails, internal errors, or token existence.
- **Rate Limits**: Global limiter (`300 req/min`, `/health` exempt), auth endpoints (`20 req/15 min`), password change (`10 req/15 min`), public status/badges (`60 req/min`), heartbeat pings (`60 req/min`), and CSV exports (`20 req/min`).
- **Structured Logging**: [`backend/src/utils/logger.js`](backend/src/utils/logger.js) emits single-line JSON logs to `stdout` and strips sensitive keys (`password`, `token`, `secret`, `key`, `pass`, `smtp`, `webhook`).

---

## Free-Tier Limits & Workarounds

| Service | Free Tier Limit | How This Project Handles It |
|---|---|---|
| **Render Web Service** | Sleeps after 15 min idle | `cron-job.org` pings `/api/internal/run-checks` every 5 min |
| **Neon PostgreSQL** | 0.5–1 GB storage, serverless compute | Daily cleanup purges `check_results` older than 90 days |
| **Vercel** | 100 GB/month bandwidth | Static Vite bundle served over CDN |
| **cron-job.org** | 5-min minimum interval | Matches default 5-min monitor interval |
| **Gmail SMTP** | ~500 emails/day | Suitable for personal/small-team alerting |
| **Telegram / Discord** | Unlimited bot/webhook messages | Free instant alert channels |

---

## Further Documentation

- [`TESTING.md`](TESTING.md) — Step-by-step manual verification checklist for Phases 1–8
- [`docs/screenshots/README.md`](docs/screenshots/README.md) — Guide for capturing project screenshots

---

## Future Work

- Multi-region edge checks
- Automated rule-based incident root-cause hints & suggested fixes in Incident Details
- Paid/enterprise alert integrations (Slack app, PagerDuty, SMS)
- Multi-user teams & role-based access control
- SLA compliance PDF reports and response-time anomaly detection
