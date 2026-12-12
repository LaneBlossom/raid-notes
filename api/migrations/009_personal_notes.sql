CREATE TABLE IF NOT EXISTS personal_notes (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_key TEXT NOT NULL,
  rev INTEGER NOT NULL CHECK(rev > 0),
  payload TEXT,
  updated INTEGER NOT NULL,
  PRIMARY KEY (uid, note_key)
);
