-- Migration 010: Phase 6 schema additions
-- 1. Add expected_keyword and is_public to websites
ALTER TABLE websites
  ADD COLUMN IF NOT EXISTS expected_keyword TEXT,
  ADD COLUMN IF NOT EXISTS is_public        BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Add status_slug to users (unique, generated per user)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS status_slug TEXT;

-- Backfill existing users: generate a unique slug using md5(random())
UPDATE users
  SET status_slug = LEFT(md5(random()::text || id::text), 20)
WHERE status_slug IS NULL;

-- Now make it NOT NULL and UNIQUE (idempotent)
ALTER TABLE users
  ALTER COLUMN status_slug SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_status_slug_unique'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_status_slug_unique UNIQUE (status_slug);
  END IF;
END $$;

-- 3. Add maintenance status to check_results (VARCHAR(20) allows it without constraint change)
-- The existing comment says UP|DOWN|DEGRADED — no CHECK constraint exists, so just document it.
-- websites.status also uses VARCHAR(20), no CHECK constraint.

-- 4. maintenance_windows table
CREATE TABLE IF NOT EXISTS maintenance_windows (
  id          SERIAL      PRIMARY KEY,
  website_id  INTEGER     NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT maintenance_window_end_after_start CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_mw_website_times
  ON maintenance_windows (website_id, starts_at, ends_at);

-- 5. incident_notes table
CREATE TABLE IF NOT EXISTS incident_notes (
  id          SERIAL      PRIMARY KEY,
  incident_id INTEGER     NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  user_id     INTEGER     NOT NULL REFERENCES users(id)     ON DELETE CASCADE,
  body        TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incident_notes_incident
  ON incident_notes (incident_id);
