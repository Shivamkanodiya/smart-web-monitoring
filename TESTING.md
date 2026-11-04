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

