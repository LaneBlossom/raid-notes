-- One versioned loot board per fixed team and Savage tier.
CREATE TABLE IF NOT EXISTS team_loot_boards (
  team_id TEXT NOT NULL REFERENCES teams(id),
  tier TEXT NOT NULL CHECK(tier IN ('m1','m5','m9')),
  revision INTEGER NOT NULL DEFAULT 1,
  entries TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY(team_id,tier)
);
