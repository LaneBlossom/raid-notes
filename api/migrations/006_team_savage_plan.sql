-- Fixed-team Savage series and current progression; legacy raid remains populated.
CREATE TABLE IF NOT EXISTS team_savage_plan(
  team_id TEXT PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK(tier IN ('m1','m5','m9')),
  progress TEXT NOT NULL
);
