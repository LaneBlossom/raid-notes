-- Usage cohorts are page states, not identities; old rows cannot be classified.
ALTER TABLE rn_usage_daily ADD COLUMN audience TEXT NOT NULL DEFAULT 'unknown'
  CHECK (audience IN ('guest', 'signed_in', 'unknown'));
ALTER TABLE rn_usage_hourly ADD COLUMN audience TEXT NOT NULL DEFAULT 'unknown'
  CHECK (audience IN ('guest', 'signed_in', 'unknown'));
