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
  state TEXT NOT NULL DEFAULT 'lock', revision INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS pool_sessions_gid_day ON pool_sessions(gid,day);
CREATE INDEX IF NOT EXISTS pool_sessions_active_day ON pool_sessions(state,day);

-- 單一 SQL 寫入內檢查：避免兩個瀏覽器同時定案時重疊。
CREATE VIEW IF NOT EXISTS pool_bookings AS
  SELECT s.id,s.gid,date(s.day) AS day,julianday(s.day)*1440+s.start AS start_min,
    json_extract(x.value,'$.uid') AS uid
  FROM pool_sessions s, json_each(s.lineup) x
  WHERE s.state='lock' AND x.type='object'
    AND NOT EXISTS(SELECT 1 FROM json_each(s.no) n WHERE n.value=json_extract(x.value,'$.uid'))
    AND EXISTS(SELECT 1 FROM pool_members m WHERE m.gid=s.gid AND m.uid=json_extract(x.value,'$.uid'));

CREATE TRIGGER IF NOT EXISTS pool_sessions_insert_guard BEFORE INSERT ON pool_sessions
WHEN NEW.state='lock' BEGIN
 SELECT CASE WHEN EXISTS(
   SELECT 1 FROM pool_sessions s WHERE s.gid=NEW.gid AND s.state='lock'
     AND abs((julianday(s.day)-julianday(NEW.day))*1440+s.start-NEW.start)<120
 ) OR EXISTS(
   SELECT 1 FROM pool_bookings b, json_each(NEW.lineup) x
   WHERE x.type='object' AND b.uid=json_extract(x.value,'$.uid')
     AND abs(b.start_min-(julianday(NEW.day)*1440+NEW.start))<120
 ) OR EXISTS(
   SELECT 1 FROM json_each(NEW.lineup) x JOIN members m ON m.user_id=json_extract(x.value,'$.uid')
   JOIN teams t ON t.id=m.team_id, json_each(t.conf) c
   WHERE x.type='object'
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.from') < NEW.start+120
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.to') > NEW.start
 ) THEN RAISE(ABORT,'pool_time_conflict') END;
END;
CREATE TRIGGER IF NOT EXISTS pool_sessions_update_guard BEFORE UPDATE OF lineup ON pool_sessions
WHEN NEW.state='lock' BEGIN
 SELECT CASE WHEN EXISTS(
   SELECT 1 FROM pool_bookings b, json_each(NEW.lineup) x
   WHERE b.id<>NEW.id AND x.type='object' AND b.uid=json_extract(x.value,'$.uid')
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.no) n WHERE n.value=b.uid)
     AND abs(b.start_min-(julianday(NEW.day)*1440+NEW.start))<120
 ) OR EXISTS(
   SELECT 1 FROM json_each(NEW.lineup) x JOIN members m ON m.user_id=json_extract(x.value,'$.uid')
   JOIN teams t ON t.id=m.team_id, json_each(t.conf) c
   WHERE x.type='object'
      AND NOT EXISTS(SELECT 1 FROM json_each(NEW.no) n WHERE n.value=m.user_id)
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.from') < NEW.start+120
      AND (julianday(json_extract(c.value,'$.date'))-julianday(NEW.day))*1440+json_extract(c.value,'$.to') > NEW.start
 ) THEN RAISE(ABORT,'pool_time_conflict') END;
END;
