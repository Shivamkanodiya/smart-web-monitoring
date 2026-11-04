-- Migration 002: websites table
CREATE TABLE IF NOT EXISTS websites (
  id                      SERIAL PRIMARY KEY,
  user_id                 INTEGER             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                    VARCHAR(100)        NOT NULL,
  url                     TEXT                NOT NULL,
  interval_minutes        INTEGER             NOT NULL DEFAULT 5,
  timeout_seconds         INTEGER             NOT NULL DEFAULT 30,
  degraded_threshold_ms   INTEGER             NOT NULL DEFAULT 2000,
  status                  VARCHAR(20)         NOT NULL DEFAULT 'PENDING',
                                              -- PENDING | UP | DOWN | DEGRADED
  is_paused               BOOLEAN             NOT NULL DEFAULT FALSE,
  created_at              TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

