-- Optional Google account link: no emails, photos, Google tokens or passwords.
CREATE TABLE IF NOT EXISTS rn_google_links(
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, sub TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS rn_google_sessions(
  hash TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, sub TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rn_google_sessions_uid ON rn_google_sessions(uid);
CREATE INDEX IF NOT EXISTS rn_google_sessions_exp ON rn_google_sessions(expires);
CREATE TABLE IF NOT EXISTS rn_google_states(
  hash TEXT PRIMARY KEY, uid TEXT NOT NULL, challenge TEXT NOT NULL, nonce TEXT NOT NULL, expires INTEGER NOT NULL, ip TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rn_google_states_exp ON rn_google_states(expires);
CREATE INDEX IF NOT EXISTS rn_google_states_ip ON rn_google_states(ip);
