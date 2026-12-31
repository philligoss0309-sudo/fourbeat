# Fixes from the FourbeatDev audit of 2026-12-31

- Model and branch: Claude, `claude/audit-fixes`
- Started from `dev` at commit: c0b1a5c
- Status: merged into `dev` (pull request 49). The live server has none of this until it is updated, which needs Patrick's yes
- Files this touches: `worker/`, `src/scores/`, `src/player-charts/`, `src/rules/game.ts` (one getter), `src/app/backup*.ts`, `src/main.ts` (one line), `package.json`, `public/sw.js`

## What changed, by finding
1. **Made-up runs.** The game now sends how early or late each hit was (`Run.times`). The server refuses runs without it ("old-game"), with
   hits outside their judgement, or with a spread under 2 ms (`playedByHand` in `src/scores/log.ts`). Made-up times that look real still get
   through. The times are kept behind the log in `scores.log`. Claude's pick, on the coordinator's call; Patrick can change it.
2. **Reports.** Three still hide a chart, but only reports from players with a run on a leaderboard count. Others hide it for that person only.
   Same: Claude's pick, Patrick can change it.
4. **Backups** say to keep them private. Carrying the player is on purpose, so they keep doing it.
5. **Database size.** Past 400 MB nothing new is taken; renaming, leaving and removing still work.
6. **Rows from the server** with odd ids or numbers are left out of the Player charts page.
11. **Vitest 5**, which clears all three warnings of `npm ci`. No test changed for it. It is only used for tests, never shipped.

## Left as it is
- 3, the origin check: a script can send any Origin, so refusing a missing one stops nobody. Local addresses are for testing.
- 7 was fixed by pull request 48.
- 8 is wrong: `deflate` data ends in a checksum that the browser checks. `backup.test.ts` covers a missing letter. The comment now says where it is.
- 9: `npm run audit` is meant for documents and art. The tests check behaviour.
- 10: the first press anywhere already starts the sound (`pointerdown` in `src/main.ts`), before the cut delays the click.
- `worker/` has 3 warnings about `ws` inside Wrangler, the tool that runs the server on our own computer. The live server doesn't use it.

## Going live
Put the game on the test site first, then update the server: the old server ignores the new field, but the new server refuses runs from
the old game. No database change and no new binding.

## Measured
- `npm test` 741 of 741, type check and build. On a local copy of the server: leaderboards 29 of 29, charts 42 of 42, versus 49 of 49.
- The size stop, with the limit lowered for the check: a like was refused, leaving still worked.
- Chrome: a whole song played on the built page, posted to the local server and placed.
- Chrome with a keyboard only: Battle opened after the cut with sound allowed.
- Simulated players with a 4 ms spread pass on every built-in chart that isn't a file, with every glide counted as dead on.

## Not tested
- Real players' hit times, phones, Safari, Firefox. The live server and its database were not touched.
