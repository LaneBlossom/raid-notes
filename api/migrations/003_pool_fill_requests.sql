-- Pending applications to fill a single open place in a party session.
CREATE TABLE IF NOT EXISTS pool_fill_requests (
  sid TEXT NOT NULL REFERENCES pool_sessions(id),
  uid TEXT NOT NULL REFERENCES users(id),
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 7),
  job TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (sid, uid)
);
