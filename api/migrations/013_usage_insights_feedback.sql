CREATE TABLE IF NOT EXISTS rn_usage_hourly(
 period TEXT NOT NULL, feature TEXT NOT NULL, page_id TEXT NOT NULL, browser_day TEXT NOT NULL,
 seconds INTEGER NOT NULL, errors INTEGER NOT NULL, PRIMARY KEY(period,feature,page_id)
);
CREATE TABLE IF NOT EXISTS rn_usage_flows(
 day TEXT NOT NULL, flow TEXT NOT NULL, page_id TEXT NOT NULL,
 started INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,flow,page_id)
);
CREATE TABLE IF NOT EXISTS rn_feedback(
 id TEXT PRIMARY KEY, day TEXT NOT NULL, browser TEXT NOT NULL, kind TEXT NOT NULL, feature TEXT NOT NULL,
 title TEXT NOT NULL, detail TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',
 created INTEGER NOT NULL,updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rn_feedback_throttle ON rn_feedback(day,browser);
CREATE INDEX IF NOT EXISTS rn_feedback_new ON rn_feedback(status,updated DESC);
