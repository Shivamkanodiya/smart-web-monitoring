# Smart Web Monitoring System (WebMonitor)

[![CI](https://github.com/Shivamkanodiya/smart-web-monitoring/actions/workflows/ci.yml/badge.svg)](https://github.com/Shivamkanodiya/smart-web-monitoring/actions/workflows/ci.yml)
![Node.js >= 20](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker Ready](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

A full-stack, self-hostable **uptime, performance, SSL certificate, and cron heartbeat monitoring platform** built with **Node.js**, **Express**, **PostgreSQL**, and **React** — engineered to run reliably end-to-end on **100% free-tier infrastructure**.

Monitor HTTP/HTTPS websites, custom API endpoints, TCP ports, and scheduled cron jobs; inspect DNS/Connect/TLS/TTFB latency breakdowns; publish public status pages and embeddable SVG uptime badges; and receive instant outage, recovery, and SSL expiry alerts via **Email (Apps Script HTTPS Relay or SMTP)**, **Telegram**, and **Discord**.

**Live Deployment:** [smartweb-monitoring.vercel.app](https://smartweb-monitoring.vercel.app) · **API Health:** [smart-web-monitoring.onrender.com/health](https://smart-web-monitoring.onrender.com/health) · **Test Guide:** [`TESTING.md`](TESTING.md)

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
- [Deployment (100% Free Tier)](#deployment-100-free-tier)
- [GitHub Actions (CI & Backup Scheduler)](#github-actions-ci--backup-scheduler)
- [Production Checklist](#production-checklist)
- [Security & Rate Limiting](#security--rate-limiting)
- [Free-Tier Limits & Workarounds](#free-tier-limits--workarounds)
- [Further Documentation](#further-documentation)
- [Roadmap](#roadmap)

---

## Features

### Monitoring Types
- **HTTP / HTTPS Monitors (`http`)**: Status checks (`2xx`/`3xx`), configurable intervals (`5–1440` min), request timeouts (`5–30` s), degraded latency threshold (`100–60000` ms), optional expected response-body keyword matching, and 3-attempt outage confirmation.
- **API Monitors (`api`)**: Supports `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, and `HEAD`, optional request body, custom expected HTTP status code (`100–599`, or any `2xx`/`3xx` by default), and custom headers encrypted at rest with **AES-256-GCM**.
- **TCP Port Monitors (`tcp`)**: Direct socket connection monitoring across ports `1–65535` (databases, mail servers, SSH, custom services) with DNS + private-IP SSRF validation.
- **Heartbeat / Cron Monitors (`heartbeat`)**: Issues a unique ping URL (`GET` or `POST /api/heartbeat/:token`) with configurable check-in interval and grace window (`1–60` min); marks overdue jobs `DOWN`, opens an incident, and auto-resolves on the next ping.

### Observability, Analytics & Incident Lifecycle
- **Overview Command Centre**: 5 KPI stat cards (Total Websites, UP, DOWN, Degraded, Open Incidents), average response time area chart (`24h` / `7d` / `30d`), SVG **Overall Uptime** donut ring with check breakdown, **SSL Expiring Soon** warning list, **Monitored Websites** table, **Recent Incidents**, and **Recent Alerts**.
- **Phase-Level Latency Breakdown (`http` / `api`)**: Records `dns_ms`, `connect_ms`, `tls_ms`, `ttfb_ms`, and total `response_ms` per check, rendered as stacked timing bars on monitor detail pages.
- **SSL Expiry Monitoring**: Daily TLS certificate checks for non-paused `https://` monitors stored in `ssl_checks`, with days-remaining pills and threshold alerts at **30**, **14**, and **7** days left (alerting once per threshold and resetting on renewal).
- **Performance Analytics**: Period-over-period response time comparison (`% faster / slower`), slowest check tracking, time-series latency charts, and per-monitor bar comparisons.
- **Incident Management & Post-Mortems**: Automatic `OPEN` → `RESOLVED` lifecycle inside PostgreSQL transactions with outage duration calculation, related checks, and editable **incident notes**.
- **Maintenance Windows & Pause/Resume**: Scheduled maintenance windows record checks as `MAINTENANCE`, suppressing alerts and excluding maintenance checks from uptime percentages.

### Alerting, Sharing & Developer Access
- **Multi-Channel Alerting**: Sends outage, recovery, SSL expiry, and manual test alerts concurrently (`Promise.allSettled`) across **Email** (HTTPS Google Apps Script relay or SMTP fallback), **Telegram Bot API**, and **Discord Webhooks** with single 60-second retry on transient failures.
- **Public Status Pages (`/status/:slug`)**: Zero-auth shareable status page displaying 30-day daily uptime bars while redacting target URLs, emails, and internal errors.
- **Embeddable SVG Badges**: Live 30-day uptime badges at `/api/public/badge/:websiteId.svg` (for public monitors) with 5-minute cache headers and copyable Markdown embed snippets.
- **CSV Exports & Read-Only API Keys**: Export check results or incidents to CSV (with formula-injection escaping) and generate read-only `x-api-key` tokens (`wm_...`, SHA-256 hashed at rest).
- **Light & Dark Mode**: Full theme switching backed by CSS custom properties (`tokens.css`).

---

## Architecture

```text
┌───────────────────┐     HTTPS      ┌──────────────────────────────────────┐
│   Browser SPA     │◄──────────────►│         Frontend (React 18)          │
│  (React Router 6) │                │   Vercel (vercel.json) / nginx:80    │
└───────────────────┘                └──────────────────┬───────────────────┘
                                                        │ /api/* proxy (same-origin cookies)
                                                        │ or direct VITE_API_URL
                                     ┌──────────────────▼───────────────────┐
                                     │         Backend (Express 4)          │
                                     │       Render Free / Node (:4000)     │
                                     └──┬────────────────┬───────────────┬──┘
                                        │                │               │
                       ┌────────────────▼─┐   ┌──────────▼─────┐   ┌─────▼────────────────────┐
                       │  PostgreSQL 16   │   │  Scheduler     │   │      Alert Delivery      │
                       │  Neon / Docker   │   │  node-cron +   │   │ • Email HTTPS Relay /    │
                       └──────────────────┘   │  cron-job.org  │   │   Nodemailer SMTP        │
                                              └────────────────┘   │ • Telegram Bot API       │
                                                                   │ • Discord Webhooks       │
                                                                   └──────────────────────────┘
```

---

## How Monitoring Works

1. **Scheduled & External Triggers**: Inside Node, `node-cron` runs due checks every minute alongside overdue heartbeat checks, hourly SSL eligibility scans (per-site 23h cooldown), and daily data cleanup. On free hosts that sleep between requests (such as Render Free), [cron-job.org](https://cron-job.org) calls `POST /api/internal/run-checks` with `x-cron-secret` every 5 minutes, keeping checks, heartbeats, SSL scans, and cleanup active 24/7.
2. **3-Attempt Confirmation**: Failed HTTP, API, and TCP checks retry up to `3` attempts (`10s` delay between attempts) before marking a site `DOWN` and opening an incident — filtering out brief network blips.
3. **Maintenance Suppression**: Active maintenance windows log checks as `MAINTENANCE` and skip incident creation, alerting, and uptime penalties.
4. **Auto-Recovery & Retention**: Passing checks (or incoming heartbeat pings) resolve open incidents atomically in PostgreSQL and dispatch recovery notifications. A daily cleanup job purges `check_results` older than **30 days** and `ssl_checks` older than **90 days** to keep free-tier database storage lean.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite 5, React Router 6, Recharts, Lucide React, Axios, CSS custom properties |
| **Backend** | Node.js ≥ 20, Express 4, `node-cron`, `axios`, `express-rate-limit`, `helmet`, `cors`, `cookie-parser` |
| **Database** | PostgreSQL 16 (`pg` connection pool, 11 idempotent SQL migrations) |
| **Authentication** | JWT (`jsonwebtoken`) — in-memory access token + `HttpOnly` refresh cookie, `bcrypt` (`12` salt rounds) |
| **Encryption & Security** | Node `crypto` AES-256-GCM (API custom headers), SHA-256 API keys, DNS + private-IP SSRF guard |
| **Alerting** | HTTPS Email Webhook (Google Apps Script relay), `nodemailer` (SMTP fallback), Telegram Bot API, Discord Webhooks |
| **Testing** | Backend: custom unit suite + Jest + Supertest · Frontend: Vitest |
| **Containers & CI** | Docker (non-root backend stage + nginx SPA stage), Docker Compose, GitHub Actions |

---

## Project Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                              # Backend tests, frontend tests + build, Docker image build check
│   └── run-checks.yml                      # Optional manual/backup check trigger workflow
├── backend/
│   ├── migrations/                         # 001..011 idempotent PostgreSQL schema migrations
│   ├── scripts/
│   │   ├── migrate.js                      # Idempotent SQL migration runner
│   │   ├── smoke-test.js                   # App load & input validation smoke script
│   │   └── unit-test.js                    # Pure helper, SSRF & alert delivery unit tests (133 assertions)
│   ├── src/
│   │   ├── __tests__/http.test.js          # Jest + Supertest HTTP route & security suite (22 tests)
│   │   ├── config/                         # env.js (validated env loader), db.js (pg pool)
│   │   ├── controllers/                    # auth, websites, incidents, incident-notes, dashboard, me, internal, notification-channels, notifications
│   │   ├── middleware/                     # auth (JWT + read-only x-api-key), validate, errorHandler
│   │   ├── routes/                         # Express routers mounted under /api/* and /health
│   │   ├── services/                       # alerts, api-keys, auth, checker, dashboard, heartbeat, incident-notes, incidents, notification-channels, notifications, public-status, scheduler, ssl, token, websites
│   │   ├── utils/                          # alert-messages, channel-validation, check-status, incident-transitions, logger, phase6-helpers, phase7-helpers, ssrf, uptime
│   │   ├── app.js                          # Express app, helmet, rate limits, CORS, route mounting
│   │   └── server.js                       # DB startup check, scheduler bootstrap, HTTP listen
│   ├── Dockerfile                          # Multi-stage non-root Node 20 Alpine image
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── __tests__/                      # Vitest suites (formatters & statusColors — 43 tests)
│   │   ├── components/                     # layout (AppShell, Header, Sidebar, ProtectedRoute), ui, charts, websites, incidents, notifications
│   │   ├── contexts/                       # AuthContext
│   │   ├── hooks/                          # useFetch, usePoll, useDarkMode
│   │   ├── pages/                          # Overview, Websites, WebsiteDetail, Incidents, Performance, NotificationsPage, Settings, PublicStatusPage, Login, Signup, PlaceholderPage
│   │   ├── services/                       # Axios client (auto-refresh) + resource API modules
│   │   ├── styles/                         # tokens.css (light & dark themes), global.css
│   │   └── utils/                          # formatters, statusColors
│   ├── Dockerfile                          # Vite build + nginx runtime image
│   ├── nginx.conf                          # SPA fallback + /api/ reverse proxy for Docker
│   ├── vercel.json                         # Vercel SPA fallback + /api/* reverse proxy rewrites
│   └── .env.example
├── docs/screenshots/                       # Screenshot checklist (docs/screenshots/README.md)
├── docker-compose.yml                      # PostgreSQL 16 + backend + nginx frontend stack
├── render.yaml                             # Render free-tier web service blueprint
├── .env.example                            # Root environment template for Docker Compose
├── TESTING.md                              # Manual phase-by-phase verification guide
└── README.md
```

---

## Screenshots

Capture and place screenshots in [`docs/screenshots/`](docs/screenshots/README.md) using these filenames:

| Screenshot | File |
|---|---|
| Overview (Light Mode) | `docs/screenshots/overview-light.png` |
| Overview (Dark Mode) | `docs/screenshots/overview-dark.png` |
| Monitored Websites | `docs/screenshots/websites.png` |
| Website Detail (Timing Bar & SSL) | `docs/screenshots/website-detail.png` |
| Incidents & Post-Mortem Notes | `docs/screenshots/incidents.png` |
| Performance Analytics | `docs/screenshots/performance.png` |
| Notifications & Alert Channels | `docs/screenshots/notifications.png` |
| Settings & API Keys | `docs/screenshots/settings.png` |
| Public Status Page | `docs/screenshots/public-status.png` |

---

## Quick Start — Docker Compose

### Prerequisites
- Docker Desktop ≥ 24 (with Compose v2)
- Git and Node.js (or OpenSSL) to generate hex secrets

```bash
git clone https://github.com/Shivamkanodiya/smart-web-monitoring.git
cd smart-web-monitoring

# 1. Create root .env from the template
cp .env.example .env
```

Generate three random 64-character hex secrets and set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `ENCRYPTION_KEY` in `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Start PostgreSQL, run migrations automatically, and launch both containers:

```bash
docker compose up --build
```

- **Frontend:** `http://localhost:3080`
- **Backend API / Health:** `http://localhost:4000/health`

> **Local Compose cookie note:** Keep `VITE_API_URL=` blank in root `.env` so nginx proxies `/api/*` on `http://localhost:3080`, keeping `HttpOnly` refresh cookies same-origin over HTTP.

---

## Run Locally (Step-by-Step Guide from GitHub)

### Prerequisites
- **Git**
- **Node.js ≥ 20** and **npm ≥ 10** (`node -v`, `npm -v`)
- A free **[Neon](https://neon.tech)** PostgreSQL database *(or local PostgreSQL 16)*

### Step 1 — Clone the repository
```bash
git clone https://github.com/Shivamkanodiya/smart-web-monitoring.git
cd smart-web-monitoring
```

### Step 2 — Create a free Neon PostgreSQL database
1. Sign in at [neon.tech](https://neon.tech) and click **New project**.
2. Open **Connect**, turn **Connection pooling** **ON**, and copy the pooled connection string (`?sslmode=require`).

*(For local PostgreSQL instead of Neon, create a database named `webmonitor` and use `postgresql://postgres:yourpass@localhost:5432/webmonitor`.)*

### Step 3 — Configure `backend/.env`

```bash
# macOS / Linux / Git Bash
cd backend && cp .env.example .env
```
```powershell
# Windows PowerShell
cd backend; Copy-Item .env.example .env
```

Generate 3 separate 64-char hex keys (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Update `backend/.env`:
```env
NODE_ENV=development
PORT=4000

DATABASE_URL=postgresql://neondb_owner:password@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require
JWT_ACCESS_SECRET=<paste-secret-1>
JWT_REFRESH_SECRET=<paste-secret-2>
ENCRYPTION_KEY=<paste-secret-3>
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

FRONTEND_URL=http://localhost:5173
CRON_SECRET=local-dev-cron-secret

# Allow testing http://localhost/... URLs locally (keep false in production!)
ALLOW_PRIVATE_URLS=true
MAX_WEBSITES_PER_USER=20
```

> **Optional alert vars:** Leave `EMAIL_WEBHOOK_*`, `SMTP_*`, and `TELEGRAM_BOT_TOKEN` blank or at placeholder values during local dev — alerts fail gracefully without blocking monitoring.

### Step 4 — Install backend dependencies & run migrations
Inside `backend/`:
```bash
npm install
npm run migrate
```
Expected last line: `[migrate] All migrations complete.` (`001` through `011`, safely idempotent).

### Step 5 — Start the backend (Terminal 1)
```bash
npm start
# or for auto-reload: npm run dev
```
Verify:
```bash
curl http://localhost:4000/health
# {"status":"ok","timestamp":"..."}
```

### Step 6 — Install & start the frontend (Terminal 2)
```bash
# macOS / Linux / Git Bash
cd frontend && cp .env.example .env
```
```powershell
# Windows PowerShell
cd frontend; Copy-Item .env.example .env
```

Leave `VITE_API_URL=` empty in `frontend/.env` so Vite proxies `/api/*` to `http://localhost:4000` (same-origin cookies on localhost), then start the dev server:

```bash
npm install   # if npm hits a Vite/Vitest peer-dependency warning, run: npm install --legacy-peer-deps
npm run dev
```

### Step 7 — Verify in browser
1. Open **`http://localhost:5173`**, click **Create one** (`/signup`), and register an account.
2. Add a monitor (`https://example.com` or `http://localhost:4000/health`) under **Monitored Websites**.
3. Trigger an immediate check cycle in a third terminal:
   ```bash
   # macOS / Linux / Git Bash
   curl -X POST http://localhost:4000/api/internal/run-checks -H "x-cron-secret: local-dev-cron-secret"
   ```
   ```powershell
   # Windows PowerShell
   Invoke-WebRequest -Uri "http://localhost:4000/api/internal/run-checks" -Method POST -Headers @{ "x-cron-secret" = "local-dev-cron-secret" }
   ```
4. Refresh **`/overview`** or **`/performance`** to see status, latency metrics, charts, and uptime donut ring.

### Common Local Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Backend exits (`[env] Required variable "..." is missing`) | Missing or placeholder `DATABASE_URL` / `JWT_*` in `backend/.env` | Set valid connection string and 32+ char secrets |
| `relation "users" does not exist` | Migrations haven't run | Run `npm run migrate` inside `backend/` |
| `429 Too many requests` on login/signup | Auth limiter (`20 req / 15 min`) hit | Wait or restart the local backend |
| Refresh cookie / CORS errors locally | `VITE_API_URL` or `FRONTEND_URL` mismatch | Keep `VITE_API_URL=` empty and `FRONTEND_URL=http://localhost:5173` |
| `EADDRINUSE` on `4000` or `5173` | Port already occupied | Stop existing Node process or change `PORT` |

---

## Environment Variables

Loaded and validated in [`backend/src/config/env.js`](backend/src/config/env.js). Required variables exit at startup if missing or still set to template placeholders.

### Backend (`backend/.env` or Render)

| Variable | Required | Default / Example | Description |
|---|---|---|---|
| `DATABASE_URL` | ✅ | `postgresql://user:pass@host/db?sslmode=require` | Neon pooled or PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | ✅ | 64-char hex | Signing secret for access tokens |
| `JWT_REFRESH_SECRET` | ✅ | 64-char hex (unique) | Signing secret for refresh cookies |
| `JWT_ACCESS_EXPIRES_IN` | | `15m` | Access JWT lifetime |
| `JWT_REFRESH_EXPIRES_IN` | | `7d` | Refresh JWT lifetime |
| `FRONTEND_URL` | | `http://localhost:5173` | Allowed CORS origin(s) (comma-separated, no trailing slash) |
| `CRON_SECRET` | Recommended | random hex string | Shared secret for `x-cron-secret` on `/api/internal/run-checks` |
| `ENCRYPTION_KEY` | Recommended | 64-char hex (`32` bytes) | AES-256-GCM key for encrypting API monitor headers |
| `ALLOW_PRIVATE_URLS` | | `false` | Set `true` locally to check `localhost`; **keep `false` in prod** |
| `MAX_WEBSITES_PER_USER` | | `20` | Per-account website monitor limit |
| `EMAIL_WEBHOOK_URL` | Recommended (Render Free) | `https://script.google.com/macros/s/.../exec` | HTTPS email relay URL (used first when set; never logged) |
| `EMAIL_WEBHOOK_SECRET` | Recommended (Render Free) | random hex string | Shared secret sent in JSON payload to `EMAIL_WEBHOOK_URL` (never logged) |
| `SMTP_HOST` | | `smtp.gmail.com` | SMTP fallback host when `EMAIL_WEBHOOK_URL` is unset |
| `SMTP_PORT` | | `587` | SMTP port (`465` uses implicit TLS, `587` uses STARTTLS) |
| `SMTP_USER` | | `you@gmail.com` | SMTP username |
| `SMTP_PASS` | | Gmail App Password | SMTP password (never logged) |
| `SMTP_FROM` | | `you@gmail.com` | Sender address |
| `TELEGRAM_BOT_TOKEN` | | `123456:ABC...` | Bot token from `@BotFather` (never logged) |
| `PORT` | | `4000` | Backend HTTP listening port |
| `NODE_ENV` | | `development` | Set `production` in production (`SameSite=None; Secure` cookies) |

### Frontend (`frontend/.env` or Vercel)

| Variable | Required | Default / Example | Description |
|---|---|---|---|
| `VITE_API_URL` | Optional | Empty `""` | Keep empty when using Vite dev proxy, Docker nginx, or Vercel `/api/*` rewrites; set to backend origin (`https://your-backend.onrender.com`) if calling Render directly without proxy |

---

## Alert Channel Setup

### 1. Email via Google Apps Script (Recommended for Render Free Tier)
Render Free Web Services block outbound SMTP ports (`25`, `465`, `587`). Using a Google Apps Script Web App sends emails over standard HTTPS (`443`) for free (up to 100 recipients/day on consumer `@gmail.com`) without requiring a custom domain:

1. Generate a webhook secret locally:
   ```bash
   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
   ```
2. Open [script.google.com](https://script.google.com) (using a single Google session or Incognito to avoid multi-account `authuser` conflicts) → **New project**.
3. Replace `Code.gs` with:
   ```javascript
   const WEBHOOK_SECRET = 'PASTE_YOUR_SECRET_HERE';

   function doPost(e) {
     try {
       const data = JSON.parse(e.postData.contents);
       if (!data.secret || data.secret !== WEBHOOK_SECRET) {
         return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unauthorized' }))
           .setMimeType(ContentService.MimeType.JSON);
       }
       MailApp.sendEmail(data.to, data.subject, data.text);
       return ContentService.createTextOutput(JSON.stringify({ ok: true }))
         .setMimeType(ContentService.MimeType.JSON);
     } catch (err) {
       return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
         .setMimeType(ContentService.MimeType.JSON);
     }
   }
   ```
4. Save (`Ctrl + S`), click **Deploy → New deployment → Web app**, set **Execute as: `Me`** and **Who has access: `Anyone`**, authorize Gmail access, and copy the **`/exec`** URL.
5. Set **`EMAIL_WEBHOOK_URL`** and **`EMAIL_WEBHOOK_SECRET`** in Render Environment Variables.

*(Every new user receives a default Email channel at signup; existing accounts can add one manually in **Notifications → Channels**.)*

### 2. Gmail SMTP (Local / Docker / VPS Fallback)
Used automatically when `EMAIL_WEBHOOK_URL` is unset:
1. Enable **2-Step Verification** on your Google account.
2. Create an App Password under **Google Account → Security → 2-Step Verification → App passwords**.
3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_FROM`, and paste the 16-character password into `SMTP_PASS`.

### 3. Telegram Bot
1. Message [@BotFather](https://t.me/BotFather) with `/newbot` and save the token as `TELEGRAM_BOT_TOKEN`.
2. Send any message to your bot (or add it to a group), fetch your chat ID from `https://api.telegram.org/bot<TOKEN>/getUpdates` (or `@userinfobot`), and add the numeric ID in **Notifications → Channels**.

### 4. Discord Webhook
1. Open Discord **Server Settings → Integrations → Webhooks → New Webhook**.
2. Copy the webhook URL (`https://discord.com/api/webhooks/...`) and add it in **Notifications → Channels**.

---

## Running Tests

```bash
# Backend: 133 pure unit assertions + 22 Jest/Supertest HTTP tests (no DB required)
cd backend
npm test

# Backend smoke check (app boot + validator checks)
node scripts/smoke-test.js

# Frontend: 43 Vitest utility tests + Vite production bundle check
cd ../frontend
npm test
npm run build
```

See [`TESTING.md`](TESTING.md) for the full phase-by-phase manual verification checklist.

---

## API Reference

Protected routes accept either `Authorization: Bearer <accessToken>` or `x-api-key: <apiKey>`.  
API keys are **strictly read-only (`GET` only)** — write mutations (`POST`, `PUT`, `PATCH`, `DELETE`) and `/api/api-keys` require a JWT session.

| Category | Method(s) | Path | Auth | Notes |
|---|---|---|---|---|
| **Health** | `GET` | `/health` | Public | Returns `{ status: "ok", timestamp }` |
| **Auth** | `POST` | `/api/auth/signup` | Public | Creates user + default email channel (`409` on duplicate email) |
| | `POST` | `/api/auth/login` | Public | Returns access JWT + `HttpOnly` refresh cookie |
| | `POST` | `/api/auth/refresh` | Cookie | Issues fresh access token from refresh cookie |
| | `POST` | `/api/auth/logout` | Public | Clears refresh cookie |
| **Account** | `GET`, `PUT` | `/api/me` | JWT / Key (`GET`) | Fetch or update display name |
| | `POST` | `/api/me/change-password` | JWT | Verifies current password before updating |
| **Monitors** | `GET`, `POST` | `/api/websites` | JWT / Key (`GET`) | List / create (`http`, `api`, `tcp`, `heartbeat`) |
| | `GET`, `PUT`, `DELETE` | `/api/websites/:id` | JWT / Key (`GET`) | Monitor details, uptime, latest SSL, edit, delete |
| | `PATCH` | `/api/websites/:id/pause` | JWT | Pause or resume monitoring |
| | `GET` | `/api/websites/:id/results` | JWT / Key | Check history (`24h`, `7d`, `30d`) with DNS/Connect/TLS/TTFB timings |
| | `GET`, `POST`, `DELETE` | `/api/websites/:id/maintenance` (`/:windowId`) | JWT / Key (`GET`) | Manage maintenance windows |
| **Incidents** | `GET` | `/api/incidents` | JWT / Key | Paginated incidents (`?status=`, `?website_id=`) |
| | `GET` | `/api/incidents/:id` | JWT / Key | Incident details + related checks |
| | `GET`, `POST`, `DELETE` | `/api/incidents/:id/notes` (`/:noteId`) | JWT / Key (`GET`) | Incident post-mortem notes |
| **Alerts** | `GET` | `/api/notifications` | JWT / Key | Notification delivery log (`sent` / `pending` / `failed`) |
| | `GET`, `POST`, `PUT`, `DELETE` | `/api/notification-channels` (`/:id`) | JWT / Key (`GET`) | CRUD with masked targets in API responses |
| | `POST` | `/api/notification-channels/:id/test` | JWT | Dispatches a live test alert |
| **Dashboard** | `GET` | `/api/dashboard/summary` | JWT / Key | Counts, uptime %, `goodChecks`, `downChecks`, `avgResponseMs` |
| | `GET` | `/api/dashboard/response-time` | JWT / Key | Time-bucketed latency series |
| | `GET` | `/api/dashboard/performance` | JWT / Key | Period avg/slowest latency, period delta, per-site averages |
| | `GET` | `/api/dashboard/ssl-expiring` | JWT / Key | Non-paused HTTPS sites expiring within `30` days |
| **API Keys** | `GET`, `POST`, `DELETE` | `/api/api-keys` (`/:id`) | JWT only | Plaintext key shown once on creation |
| **Exports** | `GET` | `/api/export/results.csv` | JWT / Key | CSV download for one monitor |
| | `GET` | `/api/export/incidents.csv` | JWT / Key | CSV download for incidents |
| **Public** | `GET`, `POST` | `/api/heartbeat/:token` | Public | Records cron heartbeat ping (`404` on unknown token) |
| | `GET` | `/api/public/status/:slug` | Public | Safe 30-day public status page JSON |
| | `GET` | `/api/public/badge/:id.svg` | Public | Live 30-day SVG uptime badge (`Cache-Control: max-age=300`) |
| **Internal** | `POST` | `/api/internal/run-checks` | `x-cron-secret` | Triggers due checks, heartbeats, SSL checks & cleanup (`202`) |

---

## Deployment (100% Free Tier)

### 1. Database — Neon
1. Create a free PostgreSQL database at [neon.tech](https://neon.tech).
2. Enable **Connection pooling** in **Connect** and copy the pooled `DATABASE_URL` (`?sslmode=require`).

### 2. Backend — Render
1. Connect your GitHub repository as a **Web Service** on [render.com](https://render.com) (configured in [`render.yaml`](render.yaml)):
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `node scripts/migrate.js && node src/server.js`
   - **Health Check Path:** `/health`
2. Add your production environment variables (`NODE_ENV=production`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, `FRONTEND_URL`, `ALLOW_PRIVATE_URLS=false`, `EMAIL_WEBHOOK_URL`, `EMAIL_WEBHOOK_SECRET`, optional `TELEGRAM_BOT_TOKEN`).

### 3. Frontend — Vercel
1. Import the repository on [vercel.com](https://vercel.com):
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
2. [`frontend/vercel.json`](frontend/vercel.json) proxies `/api/*` and `/health` to the Render backend and rewrites client routes to `/index.html`.
   - **Forking / deploying your own backend?** Update the `destination` domain in [`frontend/vercel.json`](frontend/vercel.json) to your Render URL and leave `VITE_API_URL` unset (recommended so `HttpOnly` refresh cookies remain same-origin on Vercel), **or** set `VITE_API_URL=https://your-backend.onrender.com` and ensure `FRONTEND_URL` on Render matches your Vercel URL.

### 4. Scheduler — cron-job.org
1. Create a free cron job at [cron-job.org](https://cron-job.org):
   - **URL:** `https://your-render-backend.onrender.com/api/internal/run-checks`
   - **Method:** `POST`
   - **Header:** `x-cron-secret: <your CRON_SECRET>`
   - **Schedule:** Every 5 minutes (`*/5 * * * *`)
2. Keeps checks running 24/7 even when Render Free instances spin down between dashboard visits.

---

## GitHub Actions (CI & Backup Scheduler)

- **[`.github/workflows/ci.yml`](.github/workflows/ci.yml)**: Runs automatically on every push and pull request:
  1. Backend `npm ci` + `npm test` (unit suite + Jest/Supertest)
  2. Frontend `npm ci --legacy-peer-deps` + `npm test` (Vitest) + `npm run build`
  3. Builds both Docker images (`backend` and `frontend`) to verify container builds
- **[`.github/workflows/run-checks.yml`](.github/workflows/run-checks.yml)**: Optional manual trigger (`workflow_dispatch`, schedule commented out by default). Maps `BACKEND_URL` / `CRON_SECRET` repo secrets via step `env:` and exits cleanly if unconfigured. Use **cron-job.org** as primary since GitHub pauses scheduled workflows after 60 days of inactivity on public repos.

---

## Production Checklist

- [ ] `NODE_ENV=production` and `ALLOW_PRIVATE_URLS=false` on Render
- [ ] `FRONTEND_URL` set to exact Vercel origin (`https://your-app.vercel.app`, no trailing slash)
- [ ] `DATABASE_URL` uses Neon pooled host with `?sslmode=require`
- [ ] Unique 64-char hex `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`, and `CRON_SECRET`
- [ ] [`frontend/vercel.json`](frontend/vercel.json) points to your Render backend (or `VITE_API_URL` is configured)
- [ ] `EMAIL_WEBHOOK_URL` + `EMAIL_WEBHOOK_SECRET` (or `TELEGRAM_BOT_TOKEN` / Discord webhook channel) verified via live **Test** alert
- [ ] `cron-job.org` job enabled and returning `202 Accepted`

---

## Security & Rate Limiting

- **Token Handling**: Short-lived access JWTs stay in JS module memory only (never `localStorage`); refresh tokens use `HttpOnly`, `path: '/api/auth'` cookies (`SameSite=None; Secure` in production, `SameSite=Lax` in development).
- **Cryptography at Rest**: Passwords hashed with `bcrypt` (`12` rounds + constant-time dummy compare on unknown emails); API headers encrypted with **AES-256-GCM** (random IV per value, masked `"hidden"` in responses); API keys hashed with **SHA-256** and revealed once.
- **SSRF Protection**: HTTP, API, and TCP monitors reject localhost, link-local, and private IPv4/IPv6 ranges (including DNS resolution checks) unless `ALLOW_PRIVATE_URLS=true`.
- **Rate Limits**: Global `300 req/min` per IP (`/health` exempt), auth routes `20 req/15 min`, password changes `10 req/15 min`, public status/badges `60 req/min`, heartbeat pings `60 req/min`, CSV exports `20 req/min`.
- **Log Redaction**: [`backend/src/utils/logger.js`](backend/src/utils/logger.js) emits single-line JSON logs stripping sensitive keys, and `sanitiseError()` strips `TELEGRAM_BOT_TOKEN`, `EMAIL_WEBHOOK_URL`, and `EMAIL_WEBHOOK_SECRET` before saving notification errors.

---

## Free-Tier Limits & Workarounds

| Service | Free Tier Constraint | How This Project Handles It |
|---|---|---|
| **Render Free Web Service** | Spins down after 15 min idle; SMTP ports `25/465/587` blocked | `cron-job.org` calls `/api/internal/run-checks` every 5 min; Email uses HTTPS `EMAIL_WEBHOOK_URL` on port `443` |
| **Google Apps Script Relay** | 100 email recipients / 24h (`@gmail.com`) | Ideal for personal/portfolio alerting; falls back to standard SMTP when deployed elsewhere |
| **Neon PostgreSQL** | 0.5 GB–1 GB storage | Daily cleanup purges `check_results > 30d` and `ssl_checks > 90d` |
| **Vercel Hobby** | 100 GB bandwidth / CDN request quotas | Static Vite SPA served via CDN + `/api/*` rewrite proxy to Render |
| **cron-job.org** | 5-min minimum interval | Matches monitor `5`-min minimum interval |
| **Telegram / Discord** | No outbound cost | Unlimited instant outage, recovery, and SSL alerts |

---

## Further Documentation

- [`TESTING.md`](TESTING.md) — Step-by-step manual test procedures across Phases 1–8
- [`docs/screenshots/README.md`](docs/screenshots/README.md) — Screenshot capture checklist

---

## Roadmap

- Multi-region edge probe workers
- Rule-based incident root-cause hints & suggested fixes in Incident Details
- Paid/enterprise integrations (Slack App, PagerDuty, SMS)
- Multi-user workspaces & role-based access control
- SLA compliance PDF exports and response-time anomaly detection
