CREATE TABLE IF NOT EXISTS rn_analytics_admins (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), uid TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS rn_usage_daily (
 day TEXT NOT NULL, feature TEXT NOT NULL, page_id TEXT NOT NULL, browser_day TEXT NOT NULL,
 seconds INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0, error_mask INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day, feature, page_id)
);
CREATE INDEX IF NOT EXISTS rn_usage_daily_day_browser ON rn_usage_daily(day,browser_day);
