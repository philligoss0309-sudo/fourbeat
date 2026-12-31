-- Charts players post for the game's own songs. Notes only: no music, and no typed text.
CREATE TABLE charts (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL,
  player TEXT NOT NULL REFERENCES players (id),
  -- The notes, in the same form as in a chart link: open the game's address plus #chart= and this to play it.
  code TEXT NOT NULL UNIQUE,
  -- Notes on each level, as JSON.
  notes TEXT NOT NULL,
  at INTEGER NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  -- new: shown. hidden: reported by enough players, or by hand. ok: looked at and fine, so reports no longer hide it.
  -- pulled: hidden, then removed by its maker. Kept so that posting again doesn't bring it back.
  state TEXT NOT NULL DEFAULT 'new',
  -- One chart for each song and player. Posting again replaces it.
  UNIQUE (track, player)
);
CREATE INDEX charts_new ON charts (at DESC);
CREATE INDEX charts_top ON charts (likes DESC, at DESC);
CREATE TABLE chart_votes (
  chart TEXT NOT NULL REFERENCES charts (id) ON DELETE CASCADE,
  player TEXT NOT NULL,
  -- like or report
  kind TEXT NOT NULL,
  PRIMARY KEY (chart, player, kind)
);
