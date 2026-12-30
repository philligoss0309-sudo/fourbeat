# Moves placed by the sound (a trial)

- Model and branch: Claude, `claude/moves-by-sound`
- Started from `dev` at commit: a278b61
- Status: a demo for Patrick to play. Don't merge without Patrick's yes.
- Files this touches: `src/moves.ts`, `src/move-cues.ts`, `src/move-demo.ts`, `src/move-demo.css`, `scripts/charts/moves.py` (all new), `src/main.ts`,
  `src/render.ts`, `src/swipe-view.ts`

## What changed
- `scripts/charts/moves.py` listens to a song and scores every 16th step: drops, sharp hits, and which way the melody goes. It writes `src/move-cues.ts`.
- `placeMoves` puts Slams on drops and big hits, Swipes on snares, claps and stabs, and Glides on runs, turned the way the melody moves.
  Each style leans its own way (`LEANS`). Patrick's rules (2026-12-30): real moments only, at least 3 plain notes and 3 beats between moves, and the target
  lights up one beat before.
- The game itself still uses `placeSwipes` and `placeGlides`. Only a build with `VITE_MOVE_DEMO=1` opens the comparison page and uses `placeMoves`.
- `firstBeatOffset` is often beat 2 of the real bar. `bar` in the cues says where the real bar line is. Nothing else in the game was changed for that.
- A drop with no note on it borrows the nearest note, up to a beat away.

## Not done
- Twelve songs have no cues yet. How many moves each level gets is unchanged: Chill is still busy.
- Not played on a real phone or judged by ear.
