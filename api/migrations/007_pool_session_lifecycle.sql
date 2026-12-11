-- Mark the real start without changing existing booking rules.
ALTER TABLE pool_sessions ADD COLUMN started_at INTEGER;
