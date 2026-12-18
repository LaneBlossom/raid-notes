-- 多份筆記（批次 4）：同一個副本可以有多份同步筆記。只加欄位和一張計數表，舊 Worker 不受影響。
-- title：使用者自己取的名稱（只有 nb<id>- 的筆記會帶）；page：這份屬於哪個副本頁（例如 'm8sb-'）。
-- 舊列兩個都是 NULL：note_key 本身就是頁面前綴。
ALTER TABLE personal_notes ADD COLUMN title TEXT;
ALTER TABLE personal_notes ADD COLUMN page TEXT;
-- 每帳號每天新增幾份有內容的筆記（台灣日期）；修改既有筆記不算。
CREATE TABLE IF NOT EXISTS note_quota_daily (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, day)
);
