-- Migration 009: add missing columns to notifications table
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS channel_id    INTEGER REFERENCES notification_channels(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS error_message TEXT;

-- Index so the notification history page loads fast
CREATE INDEX IF NOT EXISTS idx_notifications_channel_id
  ON notifications (channel_id);

