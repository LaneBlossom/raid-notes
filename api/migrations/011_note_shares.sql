CREATE TABLE IF NOT EXISTS note_shares (
  id TEXT PRIMARY KEY, publisher TEXT NOT NULL, author TEXT NOT NULL, origin_uuid TEXT NOT NULL,
  revised_by TEXT, title TEXT NOT NULL, duty TEXT NOT NULL, team_id TEXT, timeline TEXT NOT NULL,
  created INTEGER NOT NULL, revoked INTEGER
);
CREATE INDEX IF NOT EXISTS note_shares_publisher_active ON note_shares(publisher, revoked);
CREATE TABLE IF NOT EXISTS note_share_images (
  share_id TEXT NOT NULL REFERENCES note_shares(id), row_key TEXT NOT NULL, ordinal INTEGER NOT NULL,
  content TEXT NOT NULL, PRIMARY KEY(share_id, row_key, ordinal)
);
CREATE TABLE IF NOT EXISTS saved_note_shares (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL, share_id TEXT NOT NULL REFERENCES note_shares(id),
  title TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, UNIQUE(uid, share_id)
);
CREATE INDEX IF NOT EXISTS saved_note_shares_uid ON saved_note_shares(uid, updated DESC);
CREATE TABLE IF NOT EXISTS saved_note_annotations (
  saved_id TEXT NOT NULL REFERENCES saved_note_shares(id), row_key TEXT NOT NULL,
  value TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(saved_id, row_key)
);
