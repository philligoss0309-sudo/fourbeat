# Online versus effects

- Model and branch: Claude Opus 5.6, `claude/online-effects`
- Started from `dev` at commit: 96d1d36, with c151433 merged in
- Status: merged into `dev`
- Files this touches: `src/online/`, `src/face-off.*` (new, shared), `src/local/split.*`, a few lines of `src/main.ts`

Patrick asked on 2026-12-29 (Pacific) to line online versus up with local versus, then test it many times and fix the bugs.

## What changed

- The face-off is shared (`src/face-off.ts`). Online it runs while the song loads, with guest names, for two to four players. Everyone starts together because each game waits for the later of the relay's go and the end of the face-off.
- With three or four players each one hears only their own dancer's name; all the names would take up to 7 seconds.
- Lead changes: the lead plate jumps, the leader's stage or panel lights up. Panels have a score share bar and a rival's 50, 100, 150 and 200 combo cheer.
- Dancer and song pickers are whole pages with the menu's frames.
- Removed a mock-up caption from the results ("... plays her loss animation").
- No change to the room messages, `room.ts` or `worker/`.

## Bugs fixed

- A player who left or ran out of time while ahead was shown as the winner. Finishers now rank first. Ranking runs in each game, so an older build in the same room can still show the old order.
- Losing the connection just before the start could make that player start seconds late. They now start on time.
- A rival's dancer could blink out for a moment when her frame changed.
- In the small panels of a four player match, accuracy ran past the edge.

## Measured

- Matches ran on the local Node relay with headless Chrome on one machine. Four full songs between two browsers (one before the changes) and many short matches: leaving at each point, host leaving, ties, six matches in a row, slow loading on either side, cut connections in the lobby, face-off, song and results.
- Both browsers showed the same result in the three full matches after the changes. Song positions differed by 0.02 to 0.22 s at worst, sampled every 2 s.

## Not tested

- The Cloudflare relay (blocked from this workspace), two real computers over the internet, phones, and the sound by ear.
- One unit test failed once while four browsers were running; its name was not captured. The full suite passed alone afterwards.

## Next step, if someone else picks this up

- Relay hardening in `notes/to-grok.md` item 2 is still open: none of it was done here. A player whose tab is hidden is timed out 30 s after the first finisher; if every tab is hidden, the match waits until one returns.
