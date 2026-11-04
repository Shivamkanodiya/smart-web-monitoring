-- Migration 006: notification_channels table
CREATE TABLE IF NOT EXISTS notification_channels (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(20)     NOT NULL,  -- email | telegram | discord
  target      TEXT            NOT NULL,  -- email address, telegram chat id, discord webhook URL
  is_enabled  BOOLEAN         NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

