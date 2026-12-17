-- 凍結：遷移 001 開始前的資料表（取自 build-src 2cf2e09 的 api/schema.sql，已含早期在 D1 主控台手動加的 teams.deps 欄）。
-- 不要改這個檔。資料表變動一律新增 api/migrations/NNN_*.sql，再跑 python tools/d1_schema.py --write 更新 api/schema.sql。
-- Raid Notes 團練喬時間：Cloudflare D1 資料表
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  code_hash TEXT UNIQUE NOT NULL,   -- 同步碼的 SHA-256（不存明碼）
  cal TEXT UNIQUE NOT NULL,         -- 行事曆訂閱用的隨機代碼
  prof TEXT NOT NULL DEFAULT '{}',  -- {ign, world, main, alts}
  weekly TEXT NOT NULL DEFAULT '{}',-- 每週固定時段
  ov TEXT NOT NULL DEFAULT '{}',    -- 單日請假／改時間
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  raid TEXT NOT NULL DEFAULT '',
  code TEXT UNIQUE NOT NULL,        -- 加入碼
  leader TEXT NOT NULL,
  comp TEXT NOT NULL,               -- 隊伍配置 ["MT","ST",...]
  conf TEXT NOT NULL DEFAULT '[]',  -- 已確定團練 [{date,from,to}]
  dc TEXT NOT NULL DEFAULT '{}',    -- Discord：{url, notify, msg}（網址只存在伺服器）
  deps TEXT NOT NULL DEFAULT '[]',  -- 副團長 [uid]（可以確定團練時間）
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  team_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  slot TEXT NOT NULL,               -- MT/ST/H1…/D4 或 SUB（替補）
  job TEXT NOT NULL DEFAULT '',
  ign TEXT NOT NULL DEFAULT '',
  covers TEXT NOT NULL DEFAULT '[]',-- 替補可以補的位置
  joined INTEGER NOT NULL,
  PRIMARY KEY (team_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
CREATE TABLE IF NOT EXISTS fails (  -- 同步碼輸錯次數（防亂試）
  ip TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  t INTEGER NOT NULL
);
