-- Migration 005: notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id               BIGSERIAL PRIMARY KEY,
  user_id          INTEGER         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  incident_id      INTEGER         REFERENCES incidents(id) ON DELETE SET NULL,
  type             VARCHAR(20)     NOT NULL,  -- failure | recovery
  channel          VARCHAR(30)     NOT NULL,  -- email | telegram | discord
  sent_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  delivery_status  VARCHAR(20)     NOT NULL DEFAULT 'pending' -- pending | sent | failed
);

