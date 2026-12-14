-- Existing sessions and older clients retain their two-hour duration.
ALTER TABLE pool_sessions ADD COLUMN duration INTEGER NOT NULL DEFAULT 120 CHECK(duration IN (30,60,90,120));
DROP TRIGGER IF EXISTS pool_sessions_insert_guard;
DROP TRIGGER IF EXISTS pool_sessions_update_guard;
DROP VIEW IF EXISTS pool_bookings;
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
