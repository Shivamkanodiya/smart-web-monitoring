-- Migration 004: incidents table
CREATE TABLE IF NOT EXISTS incidents (
  id           SERIAL PRIMARY KEY,
  website_id   INTEGER         NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  started_at   TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  resolved_at  TIMESTAMPTZ,
  failure_type VARCHAR(100),
  http_code    INTEGER,
  status       VARCHAR(20)     NOT NULL DEFAULT 'OPEN'  -- OPEN | RESOLVED
);

