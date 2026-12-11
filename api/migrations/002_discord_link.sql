-- OAuth 連結一次用狀態，只保存雜湊，不保存 Discord token。
CREATE TABLE IF NOT EXISTS discord_link_states (
  uid TEXT PRIMARY KEY REFERENCES users(id),
  state_hash TEXT NOT NULL,
  proof_hash TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS discord_link_expiry ON discord_link_states(expires);
