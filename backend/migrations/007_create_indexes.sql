-- Migration 007: performance indexes
-- Index for fast time-range queries on check results per website
CREATE INDEX IF NOT EXISTS idx_check_results_website_checked
  ON check_results (website_id, checked_at DESC);

-- Index for fast per-user website listing
CREATE INDEX IF NOT EXISTS idx_websites_user_id
  ON websites (user_id);

-- Index for fast open-incident lookups per website
CREATE INDEX IF NOT EXISTS idx_incidents_website_status
  ON incidents (website_id, status);

-- Index for fast per-user notification queries
CREATE INDEX IF NOT EXISTS idx_notifications_user_id
  ON notifications (user_id, sent_at DESC);

