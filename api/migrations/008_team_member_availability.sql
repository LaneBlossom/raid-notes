-- Existing members retain their existing one-off exceptions in each current team.
ALTER TABLE members ADD COLUMN team_avail TEXT NOT NULL DEFAULT '{}';
UPDATE members SET team_avail=json_object('ov',json((SELECT ov FROM users WHERE users.id=members.user_id)))
WHERE EXISTS(SELECT 1 FROM users WHERE users.id=members.user_id AND json_valid(ov) AND ov<>'{}');
ALTER TABLE users ADD COLUMN raid_status TEXT NOT NULL DEFAULT '{}';
