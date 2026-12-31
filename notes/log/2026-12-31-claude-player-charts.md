# Player charts: browse and play charts other players made

- Model and branch: Claude, `claude/shared-charts`
- Started from `dev` at commit: 3010133
- Status: merged into `dev` (pull request 46); live on the server since 2026-12-31 (Patrick's yes, 07:48 Pacific), Worker version 25b694af. The live game does not have it yet
- Files this touches: `src/player-charts/` (new), `worker/`, `src/own/view.ts`, `src/scores/client.ts`, `src/main.ts`, `src/menu/`, `index.html`, `public/sw.js`

## What changed
- Menu > Player charts: charts for the game's own songs, newest or most liked, for all songs or one. A level button plays it, and leaving the
  song goes back to the list with the player's own song and level as they were. Bests are kept for each version of a chart.
- Your songs > a chart for a Fourbeat song > **Post for everyone**. Only levels drawn by hand go up. One chart for each song and player:
  posting again replaces it and keeps its likes.
- Likes and reports, on the list and on the results card.
- Nothing typed is ever sent or stored. A chart shows its song and the maker's arcade name (the leaderboard player, without joining the boards).
  The server reads every note and writes the chart out again itself, with the title taken out.
- Three players reporting a chart hide it until the owner has looked. Since the audit fixes only players with a run on a leaderboard count (`2026-12-31-claude-audit-fixes.md`). Its maker still sees it, marked. Reposting doesn't bring it back.
  Patrick picked this moderation on 2026-12-31.
- Server: `/charts` in `worker/charts.ts`, two tables in the leaderboards' database (`migrations/0002_charts.sql`), no new binding.
  `worker/shared.ts` holds what it has in common with the leaderboards.

## Measured
- `worker/charts-test.mjs` 38 of 38, `scores-test.mjs` 27 of 27, `protocol-test.mjs` 49 of 49, all on a local copy of the server.
- Chrome, two players: one made and posted a chart on a phone-sized page, the other played the whole song from the list on a desktop page,
  liked it, came back to the list and reported it.

## Not tested
- Real phones, Safari, Firefox, a controller on the new page.
- One person could still hide a chart by posting a run from each of three browsers. The limit on writes slows that down, and a chart marked `ok` can't be hidden by reports.

## Going live (done 2026-12-31, together with the leaderboards)
On the live server: charts 38 of 38, leaderboards 26 of 26, versus 49 of 49, and a chart posted, played and removed from the test site in Chrome.
The test rows were deleted. The steps were:

The leaderboards' steps come first (`2026-12-31-claude-leaderboards.md`). Then, or together with them:
1. Run `worker/migrations/0002_charts.sql` on `fourbeat-scores`. **Before** the upload: "Leave the boards" reads the new table.
2. Upload the Worker. Bindings stay as they are for the leaderboards.
3. `node worker/charts-test.mjs` with `SCORES=https://...`. It writes about 40 times from one address, so the limit may refuse some, and
   it leaves one hidden chart (SOLAR OTTER 99) to delete.

To put a server from before this back later, nothing in the database has to change.

## Looking after the charts
- Reported charts waiting for a look: `SELECT id, track, code FROM charts WHERE state = 'hidden'`. To play one, open the game's address plus
  `#chart=` and its code.
- Fine: `UPDATE charts SET state = 'ok' WHERE id = ...`. Hide one by hand: `state = 'hidden'`. Hide everything from one player: `players.hidden = 1`.
- A new song for the game needs `npm run scores:limits` and a server update before charts for it can be posted.
