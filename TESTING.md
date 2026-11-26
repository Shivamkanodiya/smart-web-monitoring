# TESTING.md — Smart Web Monitoring System

This file lists every environment variable, manual setup step, and test to run for each phase.

---

## Manual Setup

### 1. Copy and fill `.env`

```bash
cp backend/.env.example backend/.env
```

Then edit `backend/.env` with real values from the table below.

### 2. Environment Variables

| Variable | Required | Placeholder in `.env.example` | Where to get it |
|---|---|---|---|
| `DATABASE_URL` | ✅ Yes | `your-neon-connection-string-here` | [Neon](https://neon.tech) → your project → **Connection string** (choose Node.js / connection string format) |
| `JWT_ACCESS_SECRET` | ✅ Yes | `your-access-token-secret-at-least-32-chars` | Run: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `JWT_REFRESH_SECRET` | ✅ Yes | `your-refresh-token-secret-at-least-32-chars` | Run the same command again — must be **different** from the access secret |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Leave as `15m` |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Leave as `7d` |
| `NODE_ENV` | No | `development` | Set to `production` on Render |
| `PORT` | No | `4000` | Any free local port |
| `FRONTEND_URL` | No | `http://localhost:5173` | Your Vercel URL in production (e.g. `https://my-app.vercel.app`) |
| `CRON_SECRET` | Phase 2 | `your-cron-secret-here` | Any random string — set the same value as the "Secret" field in cron-job.org |
| `ALLOW_PRIVATE_URLS` | No | `false` | Set to `true` **only** for local testing with the test server (`localhost:7777`) |
| `MAX_WEBSITES_PER_USER` | No | `20` | Leave as `20` |

> **Never commit `.env`.** It is listed in `.gitignore`.

---

## Phase 1 — Foundation & Auth

### Setup steps

```bash
cd backend
npm install          # installs all dependencies (requires internet)
npm run migrate      # creates all 6 tables + indexes in Neon
npm run dev          # starts the server on PORT (default 4000)
```

> **Note (Windows):** `bcrypt` has a native C++ binding. If you see
> `Cannot find module '…bcrypt_lib.node'` after install, run:
> `npm rebuild bcrypt`

### Manual tests

Use [Postman](https://www.postman.com) or `curl`.

#### 1. Health check
```
GET http://localhost:4000/health
Expected: 200 { "status": "ok", "timestamp": "..." }
```

#### 2. Sign up
```
POST http://localhost:4000/api/auth/signup
Content-Type: application/json

{ "name": "Alice", "email": "alice@example.com", "password": "password123" }

Expected: 201 { "accessToken": "...", "user": { "id": 1, "name": "Alice", ... } }
         + Set-Cookie: refreshToken=... (httpOnly)
```
Save the `accessToken` — you'll need it for the next calls.

#### 3. Login
```
POST http://localhost:4000/api/auth/login
Content-Type: application/json

{ "email": "alice@example.com", "password": "password123" }

Expected: 200 with accessToken and Set-Cookie
```

#### 4. Get current user (protected route)
```
GET http://localhost:4000/api/me
Authorization: Bearer <accessToken>

Expected: 200 { "user": { "id": 1, "name": "Alice", "email": "alice@example.com", ... } }
```

#### 5. Protected route without token
```
GET http://localhost:4000/api/me
(no Authorization header)

Expected: 401 { "error": { "code": "MISSING_TOKEN", "message": "..." } }
```

#### 6. Refresh token
```
POST http://localhost:4000/api/auth/refresh
(cookie must be present — Postman sends it automatically if you used the same cookie jar)

Expected: 200 { "accessToken": "..." }
```

#### 7. Logout
```
POST http://localhost:4000/api/auth/logout

Expected: 200 { "message": "Logged out" }
         + Set-Cookie: refreshToken=; Max-Age=0 (cookie cleared)
```

#### 8. Duplicate email
```
POST http://localhost:4000/api/auth/signup
{ "name": "Bob", "email": "alice@example.com", "password": "password123" }

Expected: 409 { "error": { "code": "DUPLICATE_EMAIL", ... } }
```

#### 9. Bad input
```
POST http://localhost:4000/api/auth/signup
{ "name": "", "email": "not-an-email", "password": "short" }

Expected: 400 { "error": { "code": "VALIDATION_ERROR", "message": "name is required; email must be a valid email address; password must be at least 8 characters" } }
```

---

## Phase 2 — Monitoring Engine

### Additional setup

```bash
# In backend/ — installs axios and node-cron
npm install

# Run the new migration (adds last_checked_at column)
npm run migrate

# Optional: start the local test server in a separate terminal
node tools/test-server.js
# Runs on http://localhost:7777
# Set ALLOW_PRIVATE_URLS=true in .env to allow localhost URLs
```

### Setting up cron-job.org (production — Render free tier)

1. Create a free account at [cron-job.org](https://cron-job.org)
2. Create a new cron job:
   - **URL:** `https://your-render-app.onrender.com/api/internal/run-checks`
   - **Method:** POST
   - **Schedule:** every 5 minutes
   - **Headers:** add `x-cron-secret` = the value of your `CRON_SECRET` env var
3. Set the same `CRON_SECRET` value in your Render environment variables

### Manual tests

All website routes require the `Authorization: Bearer <accessToken>` header.

#### 1. Add a website (use the test server for local testing)

```
# First: set ALLOW_PRIVATE_URLS=true in .env, restart server, start test server
node tools/test-server.js

POST http://localhost:4000/api/websites
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "name": "Test OK",
  "url": "http://localhost:7777/ok",
  "interval_minutes": 5,
  "timeout_seconds": 10,
  "degraded_threshold_ms": 2000
}

Expected: 201 { "website": { "id": 1, "status": "PENDING", ... } }
```

#### 2. Wait for first check (within 1 minute — node-cron fires every minute)

```
GET http://localhost:4000/api/websites/1
Authorization: Bearer <accessToken>

Expected: website.status = "UP", uptime.uptimePercent = 100
```

#### 3. Test DEGRADED (slow endpoint, low threshold)

```
POST http://localhost:4000/api/websites
{ "name": "Test Slow", "url": "http://localhost:7777/slow",
  "interval_minutes": 5, "degraded_threshold_ms": 500 }

After next check: website.status = "DEGRADED"
```

#### 4. Test DOWN (3-attempt confirmation)

```
POST http://localhost:4000/api/websites
{ "name": "Test Error", "url": "http://localhost:7777/error", "interval_minutes": 5 }

After next check cycle: website.status = "DOWN"
Note: takes ~20 seconds (3 attempts × 10 s apart) before the status is stored.
```

#### 5. Simulate outage → DOWN → recovery

```
# Stop the test server:
POST http://localhost:7777/stop

# After next check cycle (up to 1 min + 20 s retries): website goes DOWN

# Start the test server again:
node tools/test-server.js

# After next check cycle: website.status returns to UP
```

#### 6. SSRF protection (ALLOW_PRIVATE_URLS=false required)

```
# Set ALLOW_PRIVATE_URLS=false in .env, restart server

POST http://localhost:4000/api/websites
{ "name": "Bad", "url": "http://localhost/secret", "interval_minutes": 5 }
Expected: 400 { "error": { "code": "SSRF_BLOCKED" } }

POST http://localhost:4000/api/websites
{ "name": "Bad", "url": "http://192.168.1.1", "interval_minutes": 5 }
Expected: 400 { "error": { "code": "SSRF_BLOCKED" } }
```

#### 7. Ownership isolation

```
# Log in as a second user (sign up bob@example.com)
# Try to access Alice's website with Bob's token:

GET http://localhost:4000/api/websites/1
Authorization: Bearer <bob_access_token>

Expected: 404 { "error": { "code": "NOT_FOUND" } }
```

#### 8. Free-tier limit

```
# Add 20 websites with Alice's account, then try a 21st:
Expected: 403 { "error": { "code": "PLAN_LIMIT_REACHED" } }
```

#### 9. Check history
```
GET http://localhost:4000/api/websites/1/results?range=24h
Authorization: Bearer <accessToken>

Expected: 200 { "results": [ { "status": "UP", "http_code": 200, "response_ms": 42, ... }, ... ] }
```

#### 10. Dashboard summary
```
GET http://localhost:4000/api/dashboard/summary?range=24h
Authorization: Bearer <accessToken>

Expected: 200 {
  "websites": { "total": N, "up": N, "down": N, "degraded": N },
  "uptimePercent": 95.5,
  "avgResponseMs": 123,
  ...
}
```

#### 11. Internal endpoint — wrong secret
```
POST http://localhost:4000/api/internal/run-checks
x-cron-secret: wrong-secret

Expected: 401 { "error": { "code": "INVALID_CRON_SECRET" } }
```

#### 12. Internal endpoint — correct secret
```
POST http://localhost:4000/api/internal/run-checks
x-cron-secret: <value of CRON_SECRET in .env>

Expected: 202 { "message": "Check run started" }
```

#### 13. Uptime calculation — verify manually

```
GET http://localhost:4000/api/websites/1/results?range=24h

Count the UP + DEGRADED rows and DOWN rows from the response.
Compare: (UP + DEGRADED) / total * 100 should match the uptimePercent
         returned by GET /api/websites/1
```

### Automated unit tests (no DB or network needed)
```bash
cd backend
node scripts/unit-test.js
# Expected: Passed: 37  |  Failed: 0
```


---

## Phase 3 — Incidents & Alerts

### Additional environment variables

| Variable | Required | Placeholder | Where to get it |
|---|---|---|---|
| `SMTP_HOST` | For email | `smtp.gmail.com` | Use `smtp.gmail.com` for Gmail |
| `SMTP_PORT` | For email | `587` | 587 (STARTTLS) or 465 (SSL) |
| `SMTP_USER` | For email | `your-gmail-address@gmail.com` | Your Gmail address |
| `SMTP_PASS` | For email | `your-gmail-app-password-here` | **Gmail App Password** — see below |
| `SMTP_FROM` | For email | same as SMTP_USER | Display "from" address |
| `TELEGRAM_BOT_TOKEN` | For Telegram | `your-telegram-bot-token-here` | **BotFather** — see below |

#### How to get a Gmail App Password
1. Go to [myaccount.google.com/security](https://myaccount.google.com/security)
2. Enable **2-Step Verification** if not already on
3. Search for **App passwords** → Select app: "Mail", device: "Other" → type "WebMonitor"
4. Copy the 16-character password → paste as `SMTP_PASS`

> Do NOT use your regular Gmail password — it won't work. App passwords only work with 2FA enabled.

#### How to create a Telegram bot and get a chat ID
1. Open Telegram, search for **@BotFather**
2. Send `/newbot`, follow prompts, copy the **token** (format: `123456:ABC-DEF…`) → `TELEGRAM_BOT_TOKEN`
3. Start a chat with your new bot (send it `/start`)
4. Visit `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates` in a browser
5. Find `"chat": { "id": 123456789 }` — that number is your **chat ID** (use as the channel target)

> For a group/channel: add the bot to the group, send a message, check getUpdates for the negative ID.

#### How to create a Discord webhook
1. Open your Discord server → channel settings → **Integrations** → **Webhooks**
2. Click **New Webhook**, copy the URL
3. The URL starts with `https://discord.com/api/webhooks/` — use it as the channel target

### Additional setup

```bash
cd backend
npm install       # installs nodemailer
npm run migrate   # applies migration 009 (adds channel_id + error_message to notifications)
```

### Manual tests

#### 1. List notification channels (creates default email channel lazily)
```
GET http://localhost:4000/api/notification-channels
Authorization: Bearer <accessToken>

Expected: 200 { "channels": [{ "type": "email", "target": "al***@example.com", ... }] }
Note: a default email channel is auto-created on first call.
```

#### 2. Add a Telegram channel
```
POST http://localhost:4000/api/notification-channels
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "type": "telegram", "target": "123456789" }

Expected: 201 { "channel": { "type": "telegram", "target": "****6789", ... } }
```

#### 3. Add a Discord channel
```
POST http://localhost:4000/api/notification-channels
{ "type": "discord", "target": "https://discord.com/api/webhooks/12345/mysecret" }

Expected: 201 — target is masked in response (only last 4 chars visible)
```

#### 4. Invalid Discord URL rejected
```
POST http://localhost:4000/api/notification-channels
{ "type": "discord", "target": "https://evil.com/hooks/something" }

Expected: 400 { "error": { "code": "VALIDATION_ERROR" } }
```

#### 5. Send a test alert
```
POST http://localhost:4000/api/notification-channels/<id>/test
Authorization: Bearer <accessToken>

Expected: 200 { "message": "Test alert sent via email" }
Check your email/Telegram/Discord for the test message.
If SMTP is not configured: returns 200 but delivery_status = 'failed' in notifications log.
```

#### 6. Incident flow — open + alert
```
# 1. Set ALLOW_PRIVATE_URLS=true, start test-server, add a website pointing to /error
# 2. Wait for the checker to run (up to ~1 min + 20s retries)
# 3. Check incidents:

GET http://localhost:4000/api/incidents
Authorization: Bearer <accessToken>

Expected: 200 { "incidents": [{ "status": "OPEN", "failure_type": "http_5xx", ... }] }

# 4. Check your email/Telegram/Discord for the DOWN alert.
# 5. Check notification log:

GET http://localhost:4000/api/notifications
Expected: delivery_status = "sent" (or "failed" if channel not configured)
```

#### 7. Recovery — incident closes + alert sent
```
# 1. Stop the test server: POST http://localhost:7777/stop  → website goes DOWN
# 2. Restart test server: node tools/test-server.js
# 3. Wait for next check cycle
# 4. GET /api/incidents — incident.status should be "RESOLVED", resolved_at is set
# 5. GET /api/notifications — a "recovery" notification should appear
```

#### 8. Exactly one incident per outage
```
# While a website is DOWN, run multiple check cycles.
# GET /api/incidents?website_id=<id>&status=OPEN
# Expected: exactly 1 OPEN incident (never 2 for the same site)
```

#### 9. Wrong credentials fail gracefully
```
# Set SMTP_PASS to a wrong value, restart server
# Trigger a DOWN→UP transition
# GET /api/notifications
# Expected: delivery_status = "failed", error_message contains the SMTP error
# The scheduler continues checking other websites normally.
```

#### 10. Cross-user isolation
```
# Log in as Bob. Try to list Alice's incidents:
GET http://localhost:4000/api/incidents?website_id=<alice_website_id>
Authorization: Bearer <bob_token>
Expected: 200 { "incidents": [] }  — empty, not 403 (filter, not error)
```

#### 11. Incident detail with related checks
```
GET http://localhost:4000/api/incidents/<id>
Authorization: Bearer <accessToken>

Expected: 200 {
  "incident": { "id": N, "status": "OPEN|RESOLVED", ... },
  "checks": [ { "status": "DOWN", "checked_at": "...", ... }, ... ]
}
```

#### 12. Automated unit tests (71 total — no DB or credentials needed)
```bash
cd backend
node scripts/unit-test.js
# Expected: Passed: 71  |  Failed: 0
```


---

## Phase 4: Dashboard Shell, Overview & Websites (Frontend)

### Install frontend dependencies
```bash
cd frontend
npm install
```
> This adds `react-router-dom` and `lucide-react` (newly added to package.json).

### Run frontend dev server
```bash
# Terminal 1 — backend
cd backend
npm start

# Terminal 2 — frontend (proxies /api to localhost:4000)
cd frontend
npm run dev
# Open: http://localhost:5173
```

### Environment variables

| Variable       | File                       | Purpose                                              |
|----------------|----------------------------|------------------------------------------------------|
| `VITE_API_URL` | `frontend/.env.example`    | Base URL for API. Leave empty in dev (Vite proxy). In production set to your Render backend URL. |

Copy and edit:
```bash
cp frontend/.env.example frontend/.env
# VITE_API_URL=   ← leave blank for local dev
```

### New backend endpoints (Phase 4 additions)

| Method | Endpoint                        | Change                                            |
|--------|---------------------------------|---------------------------------------------------|
| GET    | `/api/websites`                 | Now includes `last_http_code`, `last_response_ms` via LATERAL join |
| GET    | `/api/websites/:id`             | Same LATERAL join added                            |
| GET    | `/api/dashboard/summary`        | Now includes `openIncidents` count                 |
| GET    | `/api/dashboard/response-time`  | **New** — time-bucketed avg response time (24h→hourly, 7d/30d→daily) |

### Manual test checklist

#### 1. Signup
- Visit `http://localhost:5173/signup`
- Fill name, email, password (≥8 chars)
- Should redirect to `/overview`

#### 2. Login
- Visit `http://localhost:5173/login`
- Inline validation shows on blur
- Correct credentials → redirects to `/overview`
- Wrong credentials → red error banner, no crash

#### 3. Overview page
- 5 stat cards show real data from `/api/dashboard/summary`
- Range selector (24h / 7d / 30d) refetches both summary and chart
- Response time chart renders (or shows empty state if no checks yet)
- Uptime card shows percentage + progress bar
- Cards link to filtered pages

#### 4. Monitored Websites page
- Table shows all websites with status pill, HTTP code (mono), response time, last checked
- Empty state shown if no websites
- "Add Website" opens modal with validation
  - URL must start with `http://` or `https://`
  - Interval minimum 5 min; timeout 5–30 s; degraded threshold ≥100 ms
  - Backend SSRF validation also runs
- Edit pencil opens pre-filled form
- Delete opens confirm dialog → deletes on confirm
- Toast appears on success/error

#### 5. Website Detail page
- Breadcrumb: Websites → [name]
- 4 stat chips: Status pill, HTTP code, response time, last checked (relative)
- Response time chart for the selected range
- Check history table with pagination (20 per page)
- Related incidents table (clickable → slide-in panel)

#### 6. Incident panel
- Click any incident row → panel slides in from right
- Shows: badge (OPEN/RESOLVED), failure type, HTTP code, started at, resolved at, duration
- Related checks listed below
- Close via × or Escape key

#### 7. Protected routes
- Visiting `/overview` without being logged in → redirects to `/login`
- After logout → all pages redirect to `/login`
- Refresh page → token auto-refreshed from HttpOnly cookie; stay logged in

#### 8. Polling
- Overview and Websites pages poll every 60 seconds (check Network tab)

#### 9. Responsive layout
- **Desktop (>900px):** full 260px sidebar
- **Tablet (600–900px):** 72px icon-only sidebar (hover to see tooltips via browser title)
- **Phone (<600px):** sidebar hidden; hamburger menu opens drawer overlay

#### 10. Placeholder pages
- Incidents / Performance / Notifications / Settings show "Phase 5" message

#### 11. Toast messages
- Add/edit/delete website → green success toast auto-dismisses after 4 s
- Failed save → red error toast

#### 12. New backend endpoint test
```
GET http://localhost:4000/api/dashboard/response-time?range=24h
Authorization: Bearer <accessToken>

Expected: 200 {
  "range": "24h",
  "data": [ { "time": "2024-01-15T10:00:00.000Z", "avgMs": 234 }, ... ]
}
```


---

## Phase 5: Incidents, Performance, Notifications & Settings Pages

### New backend endpoints

| Method | Endpoint                     | Purpose                                                    |
|--------|------------------------------|------------------------------------------------------------|
| PUT    | `/api/me`                    | Update display name `{ name }`                             |
| POST   | `/api/me/change-password`    | Change password `{ currentPassword, newPassword }`. Rate-limited (10/15 min) |
| GET    | `/api/notifications`         | Now accepts `?type=failure\|recovery\|test` and `?delivery_status=sent\|failed` filters |
| GET    | `/api/dashboard/performance` | Performance aggregates `?range=24h\|7d\|30d&website_id=` → `{ avgResponseMs, prevAvgMs, changePercent, slowest, series, perWebsite }` |

### Manual test checklist

#### Incidents page
- Sidebar → Incidents → real table with all incidents
- Tabs (All / Open / Resolved) filter the list; active tab highlighted
- Website dropdown filters to one site
- Both filters survive a page refresh (stored in URL query params)
- Clicking any row opens the IncidentPanel slide-in
- Pagination works for >20 incidents

#### Performance page
- Shows 3 cards: avg response, slowest response, website count
- Change card shows ↑ red (slower) or ↓ green (faster) vs previous period
- Response-time line chart renders data
- Bar chart compares websites (slowest first) — works even if only 1 website
- Empty state shown when no check data yet
- Website filter + range selector both refetch data

#### Notifications page — History tab
- Shows failure/recovery/test notifications with website, channel, timestamp, status
- Failed rows show `Failed` in red; hovering the badge reveals the error message tooltip
- Filter by type (failure / recovery / test) and delivery status (sent / failed)
- Filters survive a page refresh
- Pagination works for >20 notifications

#### Notifications page — Channels tab
- Default email channel for the account email appears automatically
- Add channel modal: pick type → type-specific placeholder and validation
- Email: validates email format; Telegram: validates numeric chat ID; Discord: validates webhook URL prefix
- Telegram and Discord tabs show setup help text
- Enable/disable toggle updates immediately
- Send test → success toast on delivery, error toast on failure
- Edit button opens modal (type locked, only target editable)
- Delete confirmation dialog

#### Settings page
- Shows email (read-only), member-since date, website count
- Edit name: type new name → Save → success toast; name updates in sidebar avatar initials
- Change password: validates min 8 chars + confirm match; wrong current password → error from backend
- Sign out button logs out and redirects to /login

#### Update name API test
```
PUT http://localhost:4000/api/me
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "name": "New Name" }

Expected: 200 { "user": { "id": 1, "name": "New Name", "email": "...", "created_at": "..." } }
```

#### Change password API test
```
POST http://localhost:4000/api/me/change-password
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "currentPassword": "oldpass", "newPassword": "newpass123" }

Expected success: 200 { "message": "Password updated successfully" }
Expected wrong current: 400 { "error": { "code": "INVALID_CREDENTIALS", ... } }
```

#### Performance endpoint test
```
GET http://localhost:4000/api/dashboard/performance?range=24h
Authorization: Bearer <accessToken>

Expected: 200 {
  "range": "24h",
  "avgResponseMs": 245,
  "prevAvgMs": 280,
  "changePercent": -12.5,
  "slowest": { "responseMs": 980, "websiteName": "My Site", "checkedAt": "..." },
  "series": [ { "time": "...", "avgMs": 234 } ],
  "perWebsite": [ { "id": 1, "name": "My Site", "avg_ms": 245, "check_count": 288 } ]
}
```

#### Existing Phase 4 requirements
All still hold: protected routes, polling, responsive layout, tokens, skeletons, empty/error states.


---

## Phase 6 — Quick-win Features

### Schema migration

Run before starting the backend:

```bash
cd backend
npm run migrate
```

Migration `010_phase6_schema.sql` adds:
- `websites.expected_keyword` (text, nullable)
- `websites.is_public` (boolean, default false)
- `users.status_slug` (20-char unique random slug, backfilled for existing users)
- `maintenance_windows (id, website_id, starts_at, ends_at, created_at)` with `CHECK (ends_at > starts_at)`
- `incident_notes (id, incident_id, user_id, body, created_at)`
- Indexes on `maintenance_windows.website_id` and `incident_notes.incident_id`

> `websites.status` and `check_results.status` use VARCHAR(20) with no CHECK constraint — the new `MAINTENANCE` value is accepted without migration changes.

---

### New backend routes

#### Pause / Resume
```
PATCH /api/websites/:id/pause
Authorization: Bearer <token>
Body: { "paused": true }

Expected 200: { "message": "Website paused" }
```

Verify: website is skipped by next scheduler run; `is_paused` appears in GET /api/websites response.

#### Maintenance Windows
```
GET  /api/websites/:id/maintenance        → 200 { windows: [...] }
POST /api/websites/:id/maintenance        → 201 { window: { id, starts_at, ends_at, ... } }
  Body: { "starts_at": "ISO8601", "ends_at": "ISO8601" }
  Validation: ends_at must be after starts_at
DELETE /api/websites/:id/maintenance/:windowId → 200 { message: "Maintenance window deleted" }
```

Verify: During an active window, check results are stored as `status = MAINTENANCE`, no incident is opened, no alert is sent.

#### Incident Notes
```
GET    /api/incidents/:id/notes              → 200 { notes: [{ id, body, created_at }] }
POST   /api/incidents/:id/notes             → 201 { note: { id, body, created_at } }
  Body: { "body": "Root cause: deploy v2.3..." }
DELETE /api/incidents/:id/notes/:noteId     → 200 { message: "Note deleted" }
```

Verify: User can only access notes on their own incidents (403 otherwise). DELETE only works on own notes.

#### Public Status Page
```
GET /api/public/status/:slug
No auth required. Rate limited: 60 req/min per IP.

Expected 200:
{
  "overall": "operational" | "degraded" | "down",
  "websites": [
    {
      "id": 1,
      "name": "My Site",
      "status": "UP",
      "uptime30d": 99.72,
      "dailyBuckets": [
        { "date": "2026-11-26", "status": "up" },
        ...30 entries total
      ]
    }
  ]
}

Expected 404: { "message": "Status page not found" }
```

Verify:
- Response contains **NO** URL, email, error_type, or incident details
- Unknown slug → 404
- User with no public websites → 200 with empty `websites` array

#### CSV Export (auth required)
```
GET /api/export/results.csv?website_id=1&range=24h
GET /api/export/results.csv?website_id=1&range=7d
GET /api/export/results.csv?website_id=1&range=30d
GET /api/export/incidents.csv
GET /api/export/incidents.csv?status=OPEN&website_id=1
```

Verify:
- Returns `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename=...`
- Columns in results CSV: `id,website_id,status,http_code,response_ms,error_type,checked_at`
- Columns in incidents CSV: `id,website_id,website_name,failure_type,http_code,started_at,resolved_at,duration_ms,status`
- Commas and quotes in cell values are properly escaped
- Cells starting with `=`, `+`, `-`, `@` are prefixed with `'` to prevent formula injection

#### Updated PUT /api/websites/:id and POST /api/websites
Both now accept `expected_keyword` (string | null) and `is_public` (boolean) in the request body:
```json
{
  "name": "My Site",
  "url": "https://example.com",
  "interval_minutes": 5,
  "timeout_seconds": 10,
  "degraded_threshold_ms": 1000,
  "expected_keyword": "Welcome",
  "is_public": true
}
```

#### Updated PUT /api/me and POST /api/me/change-password
Unchanged from Phase 5. GET /api/me now returns `status_slug` in the user object.

---

### Keyword check testing

1. Add a website with `expected_keyword = "KEYWORD_THAT_DOES_NOT_EXIST"`
2. Trigger a check (`POST /api/run-checks` with the cron secret)
3. Verify the check result has `status = DOWN` and `error_type = keyword_missing`
4. Verify an incident is opened (after 3 consecutive failures)

---

### Maintenance window testing

1. Add a maintenance window that starts now and ends in 1 hour
2. Trigger a check
3. Verify the check result has `status = MAINTENANCE`
4. Verify **no incident** was opened, **no alert** was sent
5. Verify the uptime percentage excludes `MAINTENANCE` checks (they're neither good nor bad)

---

### Pause / resume testing

1. Pause a website (`PATCH /api/websites/:id/pause` with `{ "paused": true }`)
2. Run the scheduler; verify **no check is run** for the paused website
3. The website is excluded from UP/DOWN/DEGRADED counts on the Overview page
4. Resume (`paused: false`) and verify checks resume normally

---

### Dark mode testing

1. Open the app in a browser → click the Sun/Moon button in the header
2. Verify ALL pages switch to dark colours (sidebar, cards, tables, charts, public page)
3. Reload — theme should persist (saved in `localStorage`)
4. If no preference saved, the app respects `prefers-color-scheme: dark`

---

### Public status page testing

1. In Settings, copy the status page URL (`/status/<slug>`)
2. Open the URL in an incognito window (no cookies) — page should load without login
3. Verify: no URL, email, or error details are shown
4. Add a website with `is_public = true` — it should appear on the page
5. The 30-day uptime bar has 30 coloured segments
6. Navigate to `/status/invalid-slug` — should show a 404 message

---

### Frontend checklist

| Feature | Where to test |
|---|---|
| Pause/resume button | Websites table row + Website Detail header |
| Paused pill (grey) | Websites table, Website Detail stats |
| Keyword badge | Website Detail action row (only when keyword is set) |
| Export CSV (results) | Website Detail → "Export CSV" button |
| Export CSV (incidents) | Incidents page → "Export CSV" button |
| Maintenance windows list | Website Detail → Maintenance Windows section |
| Add maintenance window | "Add Window" button → modal with start/end pickers |
| Maintenance window active badge | "● Active now" shown when current time is inside window |
| Incident notes | Open any incident panel → Notes section at the bottom |
| Add note | Type in textarea → "Add Note" button |
| Delete note | Trash icon next to each note |
| Dark mode toggle | Sun/Moon icon in every page header |
| Public status page | `/status/<slug>` — no login, no sidebar |
| Status URL copy button | Settings → Public Status Page section |
| is_public + expected_keyword fields | Add/Edit Website modal |

---

### Unit tests

```bash
cd backend
node scripts/unit-test.js
# Expected: Passed: 89 | Failed: 0
```

Section 10 (Phase 6 helpers) covers:
- `isInMaintenanceWindow` — active window, past window, empty list
- `bodyContainsKeyword` — found, not found, no keyword configured
- `buildDailyBuckets` — 30 entries, no_data, DOWN day, maintenance-only day
- `escapeCsvCell` — plain string, comma, formula injection, null
- `generateSlug` — correct length, uniqueness
- `computeUptimeExcludingMaintenance` — excludes MAINTENANCE, empty → null


---

## Phase 7 — Advanced Free Features

### Schema migration
```bash
npm run migrate   # applies 011_phase7_schema.sql
```

Adds to `websites`: `type`, `method`, `headers_encrypted`, `body`, `expected_status`, `port`, `heartbeat_token`, `heartbeat_grace_minutes`, `last_heartbeat_at`.
Adds to `check_results`: `dns_ms`, `connect_ms`, `tls_ms`, `ttfb_ms`.
Creates `ssl_checks` and `api_keys` tables.

### Environment variables
```
ENCRYPTION_KEY=<64 hex chars>   # required for API monitors with headers
# Generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Unit tests
```bash
node scripts/unit-test.js   # expect 124 pass, 0 fail
```

### 1. API monitoring
```bash
# Create API monitor
curl -X POST http://localhost:3000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"My API","type":"api","url":"https://httpbin.org/get","method":"GET","expected_status":200}'

# With headers (encrypted at rest)
  -d '{"name":"Auth API","type":"api","url":"https://api.example.com","headers":{"Authorization":"Bearer token"}}'
# Response shows headers with values as "hidden"
```

### 2. Response time breakdown
After a check runs, `GET /api/websites/:id` returns `last_dns_ms`, `last_connect_ms`, `last_tls_ms`, `last_ttfb_ms`.
The Website Detail page shows a stacked timing bar under the response time chart.
Check history table shows all four timing columns.

### 3. SSL expiry monitoring
SSL checks run hourly. To trigger immediately:
```bash
# Manually test ssl.service (needs HTTPS website in DB)
node -e "require('./src/services/ssl.service').runSslChecks()"
```
- Days-left pill appears on Website Detail and Website Table.
- Overview shows "SSL Expiring Soon" panel for sites ≤30 days.
- Alert sent at 30, 14, 7 days (each threshold once per certificate).

### 4. TCP port monitoring
```bash
# Create TCP monitor
curl -X POST http://localhost:3000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"DB Port","type":"tcp","host":"db.example.com","port":5432}'

# Test with closed port - should create DOWN check
  -d '{"name":"Closed","type":"tcp","host":"example.com","port":9999}'
```
- SSRF protection: private IPs and localhost are blocked (unless `ALLOW_PRIVATE_URLS=true`).
- Website Detail hides HTTP column; shows port number stat.

### 5. Heartbeat monitoring
```bash
# Create heartbeat monitor
curl -X POST http://localhost:3000/api/websites \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"My Cron","type":"heartbeat","heartbeat_grace_minutes":5}'
# Response includes heartbeat_token

# Ping the heartbeat (GET or POST, no auth needed)
curl http://localhost:3000/api/heartbeat/<token>   # → 200 OK
# Unknown token → 404 (no extra details)

# Rate limit: 60 pings/minute per IP
```
- Settings page → Website Detail shows the full ping URL with copy button.
- Scheduler marks DOWN after `interval_minutes + grace_minutes` with no ping.

### 6. Uptime badges
```bash
# Public website badge (no auth)
curl http://localhost:3000/api/public/badge/<websiteId>.svg
# Private or unknown → 404

# Badge markdown shown on Website Detail for public monitors
```

### 7. API keys
```bash
# List keys
curl http://localhost:3000/api/api-keys -H "Authorization: Bearer <token>"

# Create key (returns raw key once)
curl -X POST http://localhost:3000/api/api-keys \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"label":"CI pipeline"}'
# response: { key: "wm_...", record: {...} }

# Use key for read-only access
curl http://localhost:3000/api/websites -H "x-api-key: wm_..."
# POST/PUT/DELETE returns 403 when using API key

# Revoke key
curl -X DELETE http://localhost:3000/api/api-keys/<id> -H "Authorization: Bearer <token>"
```
- Settings page → API Keys section: list, create (shows key once with copy), revoke with confirmation.

### Frontend — WebsiteForm
- Type selector (HTTP / API / TCP / Heartbeat) at top of form.
- Cannot change type after creation (selector is disabled in edit mode).
- TCP shows Host + Port fields; Heartbeat shows only Name + Grace period.
- API type shows Method selector, Headers (JSON), Body, Expected Status.

### Rate limits
- Global API: 300 requests/minute per IP.
- Heartbeat ping: 60/minute per IP.
- Public status/badge: 60/minute per IP.
