-- Google 建立帳號與二擇一（方案 B）。只加不改，舊 Worker 不受影響。
-- code_set：0＝帳號用 Google 建立、還沒給玩家看過同步碼；既有帳號都是 1。
ALTER TABLE users ADD COLUMN code_set INTEGER NOT NULL DEFAULT 1;
-- 裝置類別（作業系統＋瀏覽器，例如「iPhone・Safari」）和最後使用時間（取整到小時）。
-- 不存 IP、不存完整 User-Agent、不存裝置指紋；每個帳號最多留 5 筆。
CREATE TABLE IF NOT EXISTS rn_device_kinds(
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  last INTEGER NOT NULL,
  PRIMARY KEY(uid, kind)
);
-- Google 驗證過、但還要玩家決定的一次性憑證（建立新帳號、二擇一）。10 分鐘、只能用一次。
-- uid：二擇一時是這台用同步碼登入的帳號；建立新帳號時是空字串。
CREATE TABLE IF NOT EXISTS rn_google_tickets(
  hash TEXT PRIMARY KEY, sub TEXT NOT NULL, uid TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rn_google_tickets_exp ON rn_google_tickets(expires);
