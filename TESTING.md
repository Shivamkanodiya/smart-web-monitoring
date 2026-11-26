# TESTING.md — Smart Web Monitoring System

End-to-end setup, verification and manual test checklist.  
Follow the steps in order on a fresh machine (or fresh clone).

---

## 1. Prerequisites

- Node.js ≥ 20 and npm ≥ 10 (`node -v`, `npm -v`)
- A PostgreSQL database — either:
  - **Local:** PostgreSQL 16 running on `localhost:5432`
  - **Cloud (recommended):** Free Neon project → [neon.tech](https://neon.tech)
- Optional for alerts: Gmail App Password, Telegram bot token, Discord webhook URL.

---

## 2. Setup

```bash
git clone <repo-url>
cd web-monitor
```

### Backend

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:

```env
# Required
DATABASE_URL=postgresql://user:pass@host/db?sslmode=require
JWT_ACCESS_SECRET=<run: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
JWT_REFRESH_SECRET=<run again for a different value>

# Optional but recommended
CRON_SECRET=<any random string>
ENCRYPTION_KEY=<run: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">

# Alert channels (optional — alerts fail gracefully if not set)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-gmail@gmail.com
SMTP_PASS=your-gmail-app-password
SMTP_FROM=your-gmail@gmail.com
TELEGRAM_BOT_TOKEN=your-bot-token
```

```bash
npm install
npm run migrate     # creates/updates all tables — idempotent
npm start           # → http://localhost:4000
```

Verify: `curl http://localhost:4000/health` → `{"status":"ok","timestamp":"..."}`

### Frontend

```bash
cd frontend
cp .env.example .env    # leave VITE_API_URL= empty for local dev
npm install
npm run dev             # → http://localhost:5173
```

---

## 3. Run Tests

### Backend (124 unit + 16 HTTP integration)

```bash
cd backend
npm test
# Expected: Passed: 124 | Failed: 0  then  Tests: 16 passed
```

### Frontend (43 Vitest unit tests)

```bash
cd frontend
npm test
# Expected: Tests 43 passed (43)
```

### Production build

```bash
cd frontend
npm run build
# Expected: ✓ built in ~3s
```

---

## 4. Docker Compose (local full-stack)

```bash
# From repo root
cp .env.example .env
# Edit .env — set JWT secrets, optionally SMTP/Telegram
docker compose up --build

# App:    http://localhost:3080
# API:    http://localhost:4000/health
```

Backend waits for a healthy Postgres container, runs migrations automatically, then starts.

---

## 5. Manual Tests by Feature

### Phase 1 — Auth

1. Open `http://localhost:5173` → redirected to `/login`.
2. Click **Sign up** → create account with name, email, password.
3. Logged in → Overview page shown.
4. Refresh page → still logged in (refresh token in HttpOnly cookie).
5. Click **Sign out** → redirected to `/login`.
6. Try wrong password → error message shown.
7. Try duplicate email → error message shown.

---

### Phase 2 — Monitoring & Scheduler

1. Add Website → name: `Test`, URL: `http://localhost:4000/health`.
   - For this to work, set `ALLOW_PRIVATE_URLS=true` in backend `.env` (local testing only).
   - Or use a real public URL like `https://httpbin.org/get`.
2. Status shows **PENDING** initially.
3. Trigger checks manually:
   ```bash
   curl -X POST http://localhost:4000/api/internal/run-checks \
     -H "x-cron-secret: <your CRON_SECRET>"
   ```
   → Response: `202 Accepted`
4. Refresh dashboard → website shows **UP** with response time.
5. Stop the target server → after 3 failed attempts, status becomes **DOWN** and an incident opens.
6. Restart → next check resolves the incident, status returns **UP**.

---

### Phase 3 — Alert Channels

1. Go to **Notifications → Channels**.
2. Add an Email channel (your email address).
3. Click **Send test message** → check inbox.
4. Add a Telegram channel (your chat ID, with `TELEGRAM_BOT_TOKEN` set).
5. Click **Send test message** → check Telegram.
6. Add a Discord channel (webhook URL starting `https://discord.com/api/webhooks/`).
7. Click **Send test message** → check Discord.
8. Set an invalid webhook URL → validation error shown.

---

### Phase 4 — Dashboard

1. Overview page shows stat cards: Total, UP, DOWN, Degraded, Open Incidents.
2. Response time chart renders with data after checks have run.
3. Uptime % shown with progress bar.
4. Mini panels: Websites (top 5 worst first), Incidents, Recent Alerts.
5. Toggle dark mode (sun/moon icon in header) → all colours switch correctly.
6. Range selector (24h / 7d / 30d) → chart and stats update.

---

### Phase 5 — Incidents, Performance, Notifications, Settings

**Incidents page:**
1. Go to `/incidents` → list with All / Open / Resolved tabs.
2. Apply filter by website → URL updates (`?status=OPEN&website_id=1`).
3. Refresh → filters survive.
4. Click an incident row → IncidentPanel slides in with failure details.
5. Empty state shown when no incidents.

**Performance page:**
1. Go to `/performance` → stat cards: avg response, slowest, change vs previous period.
2. Select a specific website from the dropdown.
3. Bar chart shows per-website averages sorted slowest first.

**Notifications page:**
1. History tab: failure and recovery alerts with delivery status.
2. Failed rows show error message in a tooltip or expandable row.
3. Channels tab: list of channels with masked targets.

**Settings page:**
1. Update display name → save → name updates in header.
2. Change password → wrong current password → error shown.
3. Change password → correct → success toast.
4. Public status page URL shown with copy button.

---

### Phase 6 — Quick-win Features

**Pause / resume:**
1. Website detail → Pause monitoring → pill changes to grey **PAUSED**.
2. Status excluded from UP/DOWN counts on Overview.
3. Resume → monitoring restarts.

**Keyword check:**
1. Add Website with Expected keyword: `ok` and URL `http://localhost:4000/health`.
2. Run checks → keyword found → **UP**.
3. Set keyword to something not in response → run checks → **DOWN**, `error_type: keyword_missing`.

**Maintenance windows:**
1. Website detail → Add Window → start: now, end: now + 1 hour.
2. Run checks → status stored as `MAINTENANCE`, no incident opened, no alert sent.
3. Delete window.

**Public status page:**
1. Mark a website as **public** in its edit form.
2. Settings → copy public status URL.
3. Open URL in private/incognito window → page loads without login.
4. Only public websites shown; no URLs, emails or error details visible.
5. 30-day uptime bar with green/amber/red/grey daily segments shown.

**Incident notes:**
1. Open an incident → Notes section at bottom.
2. Add a note → appears timestamped, newest first.
3. Delete your note → removed.

**CSV export:**
1. Website detail → Export CSV → file downloads with check history columns.
2. Incidents page → Export CSV → file downloads with filtered incidents.
3. Open CSV in spreadsheet → verify commas and quotes are properly escaped.

---

### Phase 7 — Advanced Features

**API monitoring:**
1. Add Monitor → type **API** → URL: `https://httpbin.org/post`, Method: `POST`, Expected status: `200`.
2. Add a header: `X-Test: hello`.
3. Save → API response shows `headers.value = "hidden"` (never revealed).
4. Run checks → check passes.

**Response time breakdown:**
1. Website detail → Response Time card → stacked bar below chart: DNS / Connect / TLS / TTFB.
2. Check history table → `dns_ms`, `connect_ms`, `tls_ms`, `ttfb_ms` columns.

**SSL expiry:**
1. Add an HTTPS website (e.g. `https://httpbin.org`).
2. Wait for the hourly SSL check, or trigger manually:
   ```bash
   cd backend
   node -e "require('./src/services/ssl.service').runSslChecks().then(console.log)"
   ```
3. Website detail → **SSL: Xd** pill appears.
4. Overview → "SSL Expiring Soon" panel appears if any site ≤ 30 days.

**TCP monitoring:**
1. Add Monitor → type **TCP** → Host: `httpbin.org`, Port: `443`.
2. Run checks → status **UP** (port open).
3. Add TCP with Port: `9999` → run checks → **DOWN** (connection refused).

**Heartbeat monitoring:**
1. Add Monitor → type **Heartbeat** → Grace period: `5`.
2. Website detail → Ping URL shown with copy button.
3. `curl <ping URL>` → `200 OK`.
4. `curl http://localhost:4000/api/heartbeat/unknowntoken` → `404`.
5. Wait for `interval + grace` minutes without pinging → monitor goes **DOWN**.
6. Ping again → resolves to **UP**.

**Uptime badge:**
1. Mark a website as public.
2. Website detail → Badge Markdown section shown with live preview.
3. `curl http://localhost:4000/api/public/badge/<id>.svg` → returns SVG.
4. `curl http://localhost:4000/api/public/badge/9999999.svg` → `404`.

**API keys:**
1. Settings → API Keys → New key → enter label → Create.
2. Copy the key (shown once only — save it).
3. Use key for read access:
   ```bash
   curl http://localhost:4000/api/websites -H "x-api-key: wm_..."
   ```
   → Returns websites list.
4. Try a mutating request:
   ```bash
   curl -X POST http://localhost:4000/api/websites \
     -H "x-api-key: wm_..." \
     -H "Content-Type: application/json" \
     -d '{"name":"test","url":"https://example.com"}'
   ```
   → `403 Forbidden` (read-only).
5. Revoke key → further requests return `401`.

---

### Phase 8 — Docker, CI, Deployment

**Docker Compose:**
```bash
# From repo root (after filling in .env)
docker compose up --build
# Wait ~60s for db + backend healthchecks
# Open http://localhost:3080 → full app running
```

**GitHub Actions CI (requires push to GitHub):**
- Push to any branch → Actions tab shows `CI` workflow running.
- Backend test, frontend test + build, Docker image builds all pass.
- Intentionally break a test → CI fails and blocks.

**run-checks workflow:**
- In GitHub → Actions → Run checks → **Run workflow** (manual trigger).
- Without `BACKEND_URL` / `CRON_SECRET` secrets set → workflow exits cleanly with a message, not an error.

---

## 6. Final Walkthrough Scenario

This is the complete end-to-end acceptance test:

1. **Sign up** → create a fresh account.
2. **Add a website** → `https://httpbin.org/get` with interval 5 min.
3. **Trigger checks** manually (`POST /api/internal/run-checks` with cron secret).
4. **Dashboard** → website shows UP with response time and uptime %.
5. **Stop the target** (or use a URL that returns 500):
   - Edit the website URL to `https://httpbin.org/status/500`.
   - Trigger checks 3 times (3-attempt confirmation).
   - Incident opens → Overview shows DOWN + open incident count.
   - Alert sent to configured channel (email/Telegram).
6. **Restore** → edit URL back to `https://httpbin.org/get`.
   - Trigger checks → incident resolves → recovery alert sent.
7. **Incidents page** → shows resolved incident with duration.
8. **Performance page** → response time history chart shows data.
9. **Notifications page** → failure and recovery alerts listed.
10. **Add Telegram channel** → send test message → confirm receipt.
11. **Pause monitoring** → verify status excluded from counts.
12. **Add maintenance window** → trigger checks → no incident created.
13. **Enable public status page** → copy URL → open in incognito → verify no credentials shown.
14. **Dark mode** → toggle → all pages render correctly with no hardcoded colours.
15. **Export CSV** → download check history and incidents → open in spreadsheet → data correct.
16. **Create API key** → copy key → use for `GET /api/websites` → verify 200.
17. **Revoke API key** → verify subsequent requests return 401.
18. **Sign out** → redirected to login → no data accessible without auth.

---

## 7. SSRF Protection Tests

```bash
# These must all return 400 (SSRF blocked), not 2xx
curl -X POST http://localhost:4000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"test","url":"http://localhost","type":"http"}'
# → 400

curl -X POST http://localhost:4000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"test","url":"http://192.168.1.1","type":"http"}'
# → 400

curl -X POST http://localhost:4000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"test","type":"tcp","host":"localhost","port":5432}'
# → 400

# This must work (public IP)
curl -X POST http://localhost:4000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"httpbin","url":"https://httpbin.org/get","type":"http"}'
# → 201
```

---

## 8. Rate Limit Tests

```bash
# Global: 300 req/min — 301st request should return 429
for i in $(seq 1 305); do
  curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/health
done | sort | uniq -c
# Should see some 429 near end

# Heartbeat: 60 pings/min limit
for i in $(seq 1 65); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    http://localhost:4000/api/heartbeat/sometoken
done | sort | uniq -c
# Should see some 429 near end
```

---

## 9. Production Deployment Checklist

- [ ] `NODE_ENV=production` set on Render
- [ ] `FRONTEND_URL` = exact Vercel URL (no trailing slash)
- [ ] `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are unique 32+ char values
- [ ] `ENCRYPTION_KEY` = 64 hex chars
- [ ] `CRON_SECRET` set, matches cron-job.org job header
- [ ] `ALLOW_PRIVATE_URLS=false` (default)
- [ ] `DATABASE_URL` uses `?sslmode=require` (Neon)
- [ ] cron-job.org job created (every 5 min, POST with header)
- [ ] Render health check path: `/health`
- [ ] Vercel `vercel.json` present (SPA rewrites)
- [ ] No `.env` file committed to git (verify with `git status`)
