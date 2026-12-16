-- Phase 7: Advanced monitoring features
-- Migration 011 — adds monitor types, timing breakdown, SSL checks, API keys

-- ── 1. Add new columns to websites ───────────────────────────────────────────

ALTER TABLE websites
  ADD COLUMN IF NOT EXISTS type                   VARCHAR(20)   NOT NULL DEFAULT 'http',
  ADD COLUMN IF NOT EXISTS method                 VARCHAR(10)   DEFAULT 'GET',
  ADD COLUMN IF NOT EXISTS headers_encrypted      TEXT          DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS body                   TEXT          DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS expected_status        INTEGER       DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS port                   INTEGER       DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS heartbeat_token        VARCHAR(64)   DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS heartbeat_grace_minutes INTEGER      DEFAULT 5,
  ADD COLUMN IF NOT EXISTS last_heartbeat_at      TIMESTAMPTZ   DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'websites_heartbeat_token_key'
  ) THEN
    ALTER TABLE websites ADD CONSTRAINT websites_heartbeat_token_key UNIQUE (heartbeat_token);
  END IF;
END $$;

-- url is already nullable-ish (NOT NULL in original) — keep NOT NULL but allow
-- tcp/heartbeat to skip it by enforcing at app layer, not DB layer.
-- We make url nullable for heartbeat/tcp types:
ALTER TABLE websites ALTER COLUMN url DROP NOT NULL;

-- ── 2. Add timing breakdown columns to check_results ─────────────────────────

ALTER TABLE check_results
  ADD COLUMN IF NOT EXISTS dns_ms     INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS connect_ms INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS tls_ms     INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS ttfb_ms    INTEGER DEFAULT NULL;

-- ── 3. SSL checks table ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS ssl_checks (
  id                   SERIAL PRIMARY KEY,
  website_id           INTEGER NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  checked_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_to             TIMESTAMPTZ,
  days_left            INTEGER,
  issuer               VARCHAR(500),
  last_alert_threshold INTEGER DEFAULT NULL   -- last threshold (30/14/7) already alerted; NULL = none
);

CREATE INDEX IF NOT EXISTS idx_ssl_checks_website_id ON ssl_checks(website_id);
CREATE INDEX IF NOT EXISTS idx_ssl_checks_checked_at ON ssl_checks(checked_at);

-- ── 4. API keys table ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS api_keys (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key_hash     VARCHAR(64) NOT NULL UNIQUE,  -- SHA-256 hex
  key_prefix   VARCHAR(8)  NOT NULL,         -- first 8 chars shown as hint
  label        VARCHAR(100) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ DEFAULT NULL,
  revoked_at   TIMESTAMPTZ DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user_id  ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys(key_hash);

-- ── 5. Update type CHECK for existing http websites ───────────────────────────
-- (no CHECK constraint added — VARCHAR allows any value; app layer validates)
UPDATE websites SET type = 'http' WHERE type IS NULL OR type = '';
