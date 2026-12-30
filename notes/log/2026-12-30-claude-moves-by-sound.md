# Moves placed by the sound

- Model and branch: Claude, `claude/moves-by-sound`
- Started from `dev` at commit: a278b61
- Status: Patrick played the six-song demo and likes it (2026-12-30: "Like this implementation."). Now on for all 18 songs on this branch.
  Patrick said yes to merging it with `claude/melody-lanes` and updating the test site (2026-12-30, 13:13 Pacific).
- Files this touches: `src/moves.ts`, `src/move-cues.ts`, `src/move-demo.ts`, `src/move-demo.css`, `scripts/charts/moves.py` (all new), `src/main.ts`,
  `src/render.ts`, `src/swipe-view.ts`

## What changed
- `scripts/charts/moves.py` listens to a song and scores every 16th step: drops, sharp hits, and which way the melody goes. It writes `src/move-cues.ts`.
- `placeMoves` puts Slams on drops and big hits, Swipes on snares, claps and stabs, and Glides on runs, turned the way the melody moves.
  Each style leans its own way (`LEANS`). Patrick's rules (2026-12-30): real moments only, at least 3 plain notes and 3 beats between moves, and the target
  lights up one beat before.
- Built-in songs in single player use `placeMoves`, on every level, with the one-beat cue. YouTube, SoundCloud and own songs have no cues and
  keep `placeSwipes` and `placeGlides`. Tour, versus and the tutorial still have no moves.
- Glides go the way the chart's lanes climb, since `claude/melody-lanes` makes those follow the tune. The cues only break ties.
- With Mirror Mod on, glides turn the other way from the tune, like the lanes do.
- A build with `VITE_MOVE_DEMO=1` still opens the page that compares the old and new placement.
- `firstBeatOffset` is often beat 2 of the real bar. `bar` in the cues says where the real bar line is. Nothing else in the game was changed for that.
- cherry-03, sage-02 and cadence-02 have their real beat between the grid's beats. Their notes sit on both, so swipes may too.
- Cues count 16th steps from `firstBeatOffset`, and bar lines come from `scripts/charts/bars.json`. If either changes, run `moves.py` again.
- A drop with no note on it borrows the nearest note, up to a beat away.

## Not done
- How many moves each level gets is unchanged: Chill is still busy.
- Not played on a real phone or judged by ear.

## Checks
- All tests, the type check and the build pass, with the newest `dev` and `claude/melody-lanes` merged in. Cache name v89.
- Scripted plays of 45 to 60 seconds in the built game, covering all 18 songs across the levels: at most 1 miss each and no errors.
  Ten of those songs were played before the melody lanes came in, eight after.
