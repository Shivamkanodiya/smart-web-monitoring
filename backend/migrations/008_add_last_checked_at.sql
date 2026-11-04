-- Migration 008: add last_checked_at to websites
-- Used by the scheduler to determine which sites are due for a check.
ALTER TABLE websites
  ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;

-- Index so the scheduler's "due sites" query is fast
CREATE INDEX IF NOT EXISTS idx_websites_last_checked
  ON websites (last_checked_at NULLS FIRST);

