-- 020：我的配裝跟著帳號同步，以及配裝分享短連結（第 4 批，2026-12-19）。
-- 只新增表和索引，不改任何既有的表；重跑安全（IF NOT EXISTS）。
-- 正式 D1 沒有 migration 紀錄表：上線時用 wrangler d1 execute raid-notes --remote --yes --file migrations/020_bis_builds.sql。

-- 我的配裝：每個帳號一列一套。build 為 NULL 表示已刪除（墓碑，讓其他裝置知道要刪，不是軟刪除可救回的內容）。
CREATE TABLE IF NOT EXISTS rn_bis_builds (
  uid     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id      TEXT NOT NULL,                 -- 前端產生的 UUID（bis-builds.js 的 entry.id），帳號內唯一
  rev     INTEGER NOT NULL CHECK(rev > 0),  -- 伺服器版本，每次寫入 +1；樂觀鎖用
  build   TEXT,                          -- 配裝碼 v:1 的 JSON（{v,d,j,n,g,r,c,p,tv}），上限 4 KB；NULL＝已刪除
  name    TEXT,                          -- 顯示名稱（=build.n，抽出來方便列表與後台不解 JSON）；刪除時清成 NULL
  duty    TEXT,                          -- build.d
  job     TEXT,                          -- build.j
  tv      TEXT,                          -- build.tv：存的時候的繁中服版本，例如 '7.3'；舊資料可能沒有
  src     TEXT,                          -- 來源標籤 JSON：{k:'rn'|'share'|'shot'|'legacy'|'team', at, edited?}；NULL＝手動存
  fp      TEXT,                          -- 內容指紋（前端 fingerprint() 的 SHA-256 前 16 hex），只用來擋重複搬遷
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (uid, id)
);
-- 增量同步（GET ?since=）與清墓碑
CREATE INDEX IF NOT EXISTS rn_bis_builds_uid_updated ON rn_bis_builds(uid, updated);

-- 每日新增次數（防濫用），和 note_quota_daily 同一套做法；只留 3 天
CREATE TABLE IF NOT EXISTS rn_bis_quota_daily (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  n   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, day)
);

-- 配裝短連結 /s/?<id>：內容是發布當下的快照，之後改原本那套不會影響連結。
CREATE TABLE IF NOT EXISTS rn_bis_shares (
  id        TEXT PRIMARY KEY,            -- 8 碼 base62（約 47 bits），碰撞時重試
  publisher TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  build     TEXT NOT NULL,               -- 同上的 JSON，上限 4 KB
  fp        TEXT NOT NULL,               -- 同一人同內容重複產生時回傳舊的 id
  created   INTEGER NOT NULL,
  revoked   INTEGER,                     -- 關閉時間；關閉 30 天後由每日清理刪掉
  closed_by TEXT                         -- 誰關的：owner（分享的人）／admin（管理員處理檢舉）；打開連結時都只顯示「這則分享已關閉」
);
CREATE INDEX IF NOT EXISTS rn_bis_shares_publisher ON rn_bis_shares(publisher, revoked, created);
CREATE INDEX IF NOT EXISTS rn_bis_shares_fp ON rn_bis_shares(publisher, fp);
