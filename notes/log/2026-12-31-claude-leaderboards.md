# Online leaderboards

- Model and branch: Claude, `claude/leaderboards`
- Started from `dev` at commit: e50446e
- Status: merged (pull request 45); live on the server since 2026-12-31 (Patrick's yes, 07:48 Pacific), Worker version 25b694af
- Files this touches: `src/scores/` (new), `worker/`, `src/rules/game.ts` (a run log), `src/rules/scoring.ts` (split out of it),
  `src/rules/grade.ts`, `src/main.ts` (results, one new screen), `src/menu/stage-menu.ts`, `src/menu/cuts.ts`, `index.html`, `public/sw.js`

## What changed
- One board for each built-in song and level: the best run of each player, top 50, and the player's own place below.
  Menu, **Leaderboards**, or the line on the results card.
- Nothing is sent until a player presses **Post to leaderboard** once. After that each counted run is posted. They can take
  a new name or leave, which deletes their scores from the server.
- Runs that don't count for a personal best don't count here: practice speed, loops, Auto-Play, No-Fail, Roomier Timing, chart
  tests. Tour, Battle, versus and the player's own songs have no boards.
- **Names** are made up from lists (TURBO MANGO 42) and the server refuses others, so there is nothing to moderate. Patrick
  picked these on 2026-12-31.
- **Faked scores**: the game sends the run's log (`Run.log`: every judgement, hold and stray press), never a score. The server
  works the score out again (`src/scores/log.ts`) and checks the log against the notes of that chart (`limits.ts`). Made-up numbers
  are refused. Since the audit fixes a run also needs believable hit times (`2026-12-31-claude-audit-fixes.md`). A program that makes those up, or plays the song, still gets through: no browser game can stop that.
  An owner can hide a player, and the log of every run on a board is kept to look into.
- Without a connection the best run for each board is kept on the device and sent later.
- Storage is a D1 database. The versus rooms are not touched, and there is no new Durable Object, so going back is just
  redeploying the old version. The same database has room for shared charts: add tables in a new migration, under `/charts`.

## After a chart change
`npm run scores:limits`, or a test fails. Boards belong to a `CHART_VERSION`, so raising it starts new, empty boards. Update the
server **before** the game goes out, or it answers "old-game" to every run.

## Measured
- `worker/scores-test.mjs`: 27 of 27 on a local copy of the server. `worker/protocol-test.mjs`: 49 of 49, so versus is as before.
- The log gives the exact score of the game over 48 simulated runs, with holds, moves, touch, misses and strays.
- Chrome, local server: whole songs played on a desktop page (Chill) and a phone-sized page (Expert, holds as taps), posted, and the
  board shows the same score. One was posted without a connection and arrived later. New name and leaving work.

## Not tested
- Real phones, Safari, Firefox.

## Going live (done 2026-12-31 with player charts)
1. Create the D1 database `fourbeat-scores` and run `worker/migrations/0001_scores.sql`. Put its id in `worker/wrangler.jsonc`.
2. Upload the Worker with two more bindings: `SCORES` (d1) and `SCORES_LIMIT` (ratelimit, namespace 4001, 60 per 60 s).
3. `node worker/scores-test.mjs` with `SCORES=https://...` and `LIVE=1`, and the versus test.

Before that the game said the leaderboards aren't available, and kept scores to post later.

## Looking after the boards
- Hide a player: `UPDATE players SET hidden = 1 WHERE id = ...`. Find the id: `SELECT p.id, p.name, s.score, s.log FROM scores s JOIN
  players p ON p.id = s.player WHERE s.board = 'neon-01:hard:6' ORDER BY s.score DESC LIMIT 10`.
- The player id is a hash, so nothing in the database can be used to post as someone. No addresses or real names are stored.
