ALTER TABLE rn_feedback ADD COLUMN origin TEXT NOT NULL DEFAULT 'unknown' CHECK (origin IN ('guest','signed-in','unknown'));
ALTER TABLE rn_feedback ADD COLUMN contact TEXT DEFAULT NULL;
