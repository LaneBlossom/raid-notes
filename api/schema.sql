-- 自動產生，不要手改：python tools/d1_schema.py --write
-- 內容＝api/schema-baseline.sql 依序套用 api/migrations/001～020 的結果（正式 D1 的實際來源是 migrations）。
-- 用途：本機測試、全新建庫。正式 D1 只套用還沒跑過的 migration，不要對正式 D1 執行這個檔。

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  code_hash TEXT UNIQUE NOT NULL,   -- 同步碼的 SHA-256（不存明碼）
  cal TEXT UNIQUE NOT NULL,         -- 行事曆訂閱用的隨機代碼
  prof TEXT NOT NULL DEFAULT '{}',  -- {ign, world, main, alts}
  weekly TEXT NOT NULL DEFAULT '{}',-- 每週固定時段
  ov TEXT NOT NULL DEFAULT '{}',    -- 單日請假／改時間
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL
, raid_status TEXT NOT NULL DEFAULT '{}', code_set INTEGER NOT NULL DEFAULT 1);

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
  joined INTEGER NOT NULL, team_avail TEXT NOT NULL DEFAULT '{}',
  PRIMARY KEY (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS members_user ON members(user_id);

CREATE TABLE IF NOT EXISTS fails (  -- 同步碼輸錯次數（防亂試）
  ip TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  t INTEGER NOT NULL
);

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
  state TEXT NOT NULL DEFAULT 'lock', revision INTEGER NOT NULL DEFAULT 1
, started_at INTEGER, duration INTEGER NOT NULL DEFAULT 120 CHECK(duration IN (30,60,90,120)));

CREATE INDEX IF NOT EXISTS pool_sessions_gid_day ON pool_sessions(gid,day);

CREATE INDEX IF NOT EXISTS pool_sessions_active_day ON pool_sessions(state,day);

CREATE TABLE IF NOT EXISTS discord_link_states (
  uid TEXT PRIMARY KEY REFERENCES users(id),
  state_hash TEXT NOT NULL,
  proof_hash TEXT NOT NULL,
  expires INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS discord_link_expiry ON discord_link_states(expires);

CREATE TABLE IF NOT EXISTS pool_fill_requests (
  sid TEXT NOT NULL REFERENCES pool_sessions(id),
  uid TEXT NOT NULL REFERENCES users(id),
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 7),
  job TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (sid, uid)
);

CREATE TABLE IF NOT EXISTS team_loot_boards (
  team_id TEXT NOT NULL REFERENCES teams(id),
  tier TEXT NOT NULL CHECK(tier IN ('m1','m5','m9')),
  revision INTEGER NOT NULL DEFAULT 1,
  entries TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY(team_id,tier)
);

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
  updated INTEGER NOT NULL, title TEXT, page TEXT,
  PRIMARY KEY (uid, note_key)
);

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

CREATE TABLE IF NOT EXISTS note_shares (
  id TEXT PRIMARY KEY, publisher TEXT NOT NULL, author TEXT NOT NULL, origin_uuid TEXT NOT NULL,
  revised_by TEXT, title TEXT NOT NULL, duty TEXT NOT NULL, team_id TEXT, timeline TEXT NOT NULL,
  created INTEGER NOT NULL, revoked INTEGER
, native TEXT);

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

CREATE TABLE IF NOT EXISTS rn_analytics_admins (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), uid TEXT NOT NULL, created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rn_usage_daily (
 day TEXT NOT NULL, feature TEXT NOT NULL, page_id TEXT NOT NULL, browser_day TEXT NOT NULL,
 seconds INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0, error_mask INTEGER NOT NULL DEFAULT 0, audience TEXT NOT NULL DEFAULT 'unknown'
  CHECK (audience IN ('guest', 'signed_in', 'unknown')), source TEXT DEFAULT NULL, duty TEXT DEFAULT NULL,
 PRIMARY KEY(day, feature, page_id)
);

CREATE INDEX IF NOT EXISTS rn_usage_daily_day_browser ON rn_usage_daily(day,browser_day);

CREATE TABLE IF NOT EXISTS rn_usage_hourly(
 period TEXT NOT NULL, feature TEXT NOT NULL, page_id TEXT NOT NULL, browser_day TEXT NOT NULL,
 seconds INTEGER NOT NULL, errors INTEGER NOT NULL, audience TEXT NOT NULL DEFAULT 'unknown'
  CHECK (audience IN ('guest', 'signed_in', 'unknown')), PRIMARY KEY(period,feature,page_id)
);

CREATE TABLE IF NOT EXISTS rn_usage_flows(
 day TEXT NOT NULL, flow TEXT NOT NULL, page_id TEXT NOT NULL,
 started INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,flow,page_id)
);

CREATE TABLE IF NOT EXISTS rn_feedback(
 id TEXT PRIMARY KEY, day TEXT NOT NULL, browser TEXT NOT NULL, kind TEXT NOT NULL, feature TEXT NOT NULL,
 title TEXT NOT NULL, detail TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',
 created INTEGER NOT NULL,updated INTEGER NOT NULL
, origin TEXT NOT NULL DEFAULT 'unknown' CHECK (origin IN ('guest','signed-in','unknown')), contact TEXT DEFAULT NULL, category TEXT DEFAULT NULL, priority TEXT DEFAULT NULL, note TEXT DEFAULT NULL, version TEXT DEFAULT NULL, page TEXT DEFAULT NULL, source TEXT NOT NULL DEFAULT 'site');

CREATE INDEX IF NOT EXISTS rn_feedback_throttle ON rn_feedback(day,browser);

CREATE INDEX IF NOT EXISTS rn_feedback_new ON rn_feedback(status,updated DESC);

CREATE TABLE IF NOT EXISTS note_quota_daily (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, day)
);

CREATE TABLE IF NOT EXISTS rn_api_daily(
 day TEXT NOT NULL, route TEXT NOT NULL, outcome TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '',
 n INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,route,outcome,kind)
);

CREATE TABLE IF NOT EXISTS rn_client_errors_daily(
 day TEXT NOT NULL, version TEXT NOT NULL, feature TEXT NOT NULL, page TEXT NOT NULL,
 file TEXT NOT NULL, line INTEGER NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,version,feature,page,file,line,kind)
);

CREATE TABLE IF NOT EXISTS rn_test_accounts(
 uid TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rn_device_kinds(
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  last INTEGER NOT NULL,
  PRIMARY KEY(uid, kind)
);

CREATE TABLE IF NOT EXISTS rn_google_tickets(
  hash TEXT PRIMARY KEY, sub TEXT NOT NULL, uid TEXT NOT NULL, expires INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS rn_google_tickets_exp ON rn_google_tickets(expires);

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

CREATE INDEX IF NOT EXISTS rn_bis_builds_uid_updated ON rn_bis_builds(uid, updated);

CREATE TABLE IF NOT EXISTS rn_bis_quota_daily (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  n   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uid, day)
);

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
