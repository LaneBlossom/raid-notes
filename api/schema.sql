-- Raid Notes 團練喬時間：Cloudflare D1 資料表
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  code_hash TEXT UNIQUE NOT NULL,   -- 同步碼的 SHA-256（不存明碼）
  cal TEXT UNIQUE NOT NULL,         -- 行事曆訂閱用的隨機代碼
  prof TEXT NOT NULL DEFAULT '{}',  -- {ign, world, main, alts}
  weekly TEXT NOT NULL DEFAULT '{}',-- 每週固定時段
  ov TEXT NOT NULL DEFAULT '{}',    -- 單日請假／改時間
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  raid_status TEXT NOT NULL DEFAULT '{}'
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
  team_avail TEXT NOT NULL DEFAULT '{}', -- 個別固定團時段
  joined INTEGER NOT NULL,
  PRIMARY KEY (team_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
CREATE TABLE IF NOT EXISTS fails (  -- 同步碼輸錯次數（防亂試）
  ip TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  t INTEGER NOT NULL
);
-- 新增揪團表，不修改既有團練、個人設定或同步碼。
CREATE TABLE IF NOT EXISTS pool_groups (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT UNIQUE NOT NULL,
  owner TEXT NOT NULL REFERENCES users(id), settings TEXT NOT NULL DEFAULT '{}',
  webhook TEXT NOT NULL DEFAULT '', ping_at INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pool_members (
  gid TEXT NOT NULL REFERENCES pool_groups(id), uid TEXT NOT NULL REFERENCES users(id),
  prefs TEXT NOT NULL DEFAULT '{}', joined INTEGER NOT NULL,
  PRIMARY KEY(gid, uid)
);
CREATE INDEX IF NOT EXISTS pool_members_uid ON pool_members(uid);
CREATE TABLE IF NOT EXISTS pool_progress (
  uid TEXT PRIMARY KEY REFERENCES users(id), data TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS pool_sessions (
  id TEXT PRIMARY KEY, gid TEXT NOT NULL REFERENCES pool_groups(id),
  day TEXT NOT NULL, start INTEGER NOT NULL, raid TEXT NOT NULL, by_uid TEXT NOT NULL REFERENCES users(id),
  lineup TEXT NOT NULL, yes TEXT NOT NULL DEFAULT '[]', no TEXT NOT NULL DEFAULT '[]',
  state TEXT NOT NULL DEFAULT 'lock', revision INTEGER NOT NULL DEFAULT 1, started_at INTEGER,
  duration INTEGER NOT NULL DEFAULT 120 CHECK(duration IN (30,60,90,120))
);
CREATE INDEX IF NOT EXISTS pool_sessions_gid_day ON pool_sessions(gid,day);
CREATE INDEX IF NOT EXISTS pool_sessions_active_day ON pool_sessions(state,day);

-- 單一 SQL 寫入內檢查：避免兩個瀏覽器同時定案時重疊。
CREATE VIEW IF NOT EXISTS pool_bookings AS
  SELECT s.id,s.gid,date(s.day) AS day,julianday(s.day)*1440+s.start AS start_min,julianday(s.day)*1440+s.start+s.duration AS end_min,
    json_extract(x.value,'$.uid') AS uid
  FROM pool_sessions s, json_each(s.lineup) x
  WHERE s.state='lock' AND x.type='object'
    AND NOT EXISTS(SELECT 1 FROM json_each(s.no) n WHERE n.value=json_extract(x.value,'$.uid'))
    AND EXISTS(SELECT 1 FROM pool_members m WHERE m.gid=s.gid AND m.uid=json_extract(x.value,'$.uid'));

CREATE TRIGGER IF NOT EXISTS pool_sessions_insert_guard BEFORE INSERT ON pool_sessions
WHEN NEW.state='lock' BEGIN
 SELECT CASE WHEN EXISTS(
   SELECT 1 FROM pool_sessions s WHERE s.gid=NEW.gid AND s.state='lock'
     AND (julianday(s.day)-julianday(NEW.day))*1440+s.start < NEW.start+NEW.duration
     AND (julianday(s.day)-julianday(NEW.day))*1440+s.start+s.duration > NEW.start
 ) OR EXISTS(
   SELECT 1 FROM pool_bookings b, json_each(NEW.lineup) x
   WHERE x.type='object' AND b.uid=json_extract(x.value,'$.uid')
     AND b.start_min < julianday(NEW.day)*1440+NEW.start+NEW.duration
     AND b.end_min > julianday(NEW.day)*1440+NEW.start
 ) OR EXISTS(
   SELECT 1 FROM json_each(NEW.lineup) x JOIN members m ON m.user_id=json_extract(x.value,'$.uid')
   JOIN teams t ON t.id=m.team_id, json_each(t.conf) c
   WHERE x.type='object'
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.from') < NEW.start+NEW.duration
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.to') > NEW.start
 ) THEN RAISE(ABORT,'pool_time_conflict') END;
END;
CREATE TRIGGER IF NOT EXISTS pool_sessions_update_guard BEFORE UPDATE OF lineup ON pool_sessions
WHEN NEW.state='lock' BEGIN
 SELECT CASE WHEN EXISTS(
   SELECT 1 FROM pool_bookings b, json_each(NEW.lineup) x
   WHERE b.id<>NEW.id AND x.type='object' AND b.uid=json_extract(x.value,'$.uid')
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.no) n WHERE n.value=b.uid)
     AND b.start_min < julianday(NEW.day)*1440+NEW.start+NEW.duration
     AND b.end_min > julianday(NEW.day)*1440+NEW.start
 ) OR EXISTS(
   SELECT 1 FROM json_each(NEW.lineup) x JOIN members m ON m.user_id=json_extract(x.value,'$.uid')
   JOIN teams t ON t.id=m.team_id, json_each(t.conf) c
   WHERE x.type='object'
      AND NOT EXISTS(SELECT 1 FROM json_each(NEW.no) n WHERE n.value=m.user_id)
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.from') < NEW.start+NEW.duration
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.to') > NEW.start
 ) THEN RAISE(ABORT,'pool_time_conflict') END;
END;
-- OAuth 連結一次用狀態，只保存雜湊，不保存 Discord token。
CREATE TABLE IF NOT EXISTS discord_link_states (
  uid TEXT PRIMARY KEY REFERENCES users(id),
  state_hash TEXT NOT NULL,
  proof_hash TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS discord_link_expiry ON discord_link_states(expires);

-- Pending applications to fill a single open place in a party session.
CREATE TABLE IF NOT EXISTS pool_fill_requests (
  sid TEXT NOT NULL REFERENCES pool_sessions(id),
  uid TEXT NOT NULL REFERENCES users(id),
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 7),
  job TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (sid, uid)
);

-- One versioned loot board per fixed team and Savage tier.
CREATE TABLE IF NOT EXISTS team_loot_boards (
  team_id TEXT NOT NULL REFERENCES teams(id),
  tier TEXT NOT NULL CHECK(tier IN ('m1','m5','m9')),
  revision INTEGER NOT NULL DEFAULT 1,
  entries TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY(team_id,tier)
);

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

-- Fixed-team Savage series and current progression; legacy raid remains populated.
CREATE TABLE IF NOT EXISTS team_savage_plan(
  team_id TEXT PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK(tier IN ('m1','m5','m9')),
  progress TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS personal_notes (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_key TEXT NOT NULL,
  rev INTEGER NOT NULL CHECK(rev > 0),
  payload TEXT,
  updated INTEGER NOT NULL,
  PRIMARY KEY (uid, note_key)
);
