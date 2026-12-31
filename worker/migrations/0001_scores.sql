-- Leaderboards. `id` is a hash of the player's secret key, so the database can't be used to post as someone.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created INTEGER NOT NULL,
  -- Set to 1 to take a player off every board. They are not told.
  hidden INTEGER NOT NULL DEFAULT 0
);
-- Each player's best run on each board (song:level:chart edition).
CREATE TABLE scores (
  board TEXT NOT NULL,
  player TEXT NOT NULL REFERENCES players (id),
  score INTEGER NOT NULL,
  accuracy REAL NOT NULL,
  combo INTEGER NOT NULL,
  clear TEXT,
  dancer TEXT NOT NULL,
  at INTEGER NOT NULL,
  -- The run itself, for looking into a score that seems wrong.
  log TEXT NOT NULL,
  PRIMARY KEY (board, player)
);
CREATE INDEX scores_rank ON scores (board, score DESC, accuracy DESC, combo DESC, at);
CREATE INDEX scores_player ON scores (player);
