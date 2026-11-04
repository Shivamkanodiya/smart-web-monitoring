-- Migration 003: check_results table
CREATE TABLE IF NOT EXISTS check_results (
  id          BIGSERIAL PRIMARY KEY,
  website_id  INTEGER         NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  checked_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  status      VARCHAR(20)     NOT NULL,  -- UP | DOWN | DEGRADED
  http_code   INTEGER,
  response_ms INTEGER,
  error_type  VARCHAR(100)
);

