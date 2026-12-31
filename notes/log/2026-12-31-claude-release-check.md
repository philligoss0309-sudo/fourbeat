# Release check

- Model and branch: Claude, `claude/release-check`
- Started from `dev` at commit: 460f4dd
- Status: merged (pull request 36) and live (pull request 37)
- Files this touches: `src/versions/v12.ts`, `src/stage/render.ts`, `src/looks/worlds.ts`, `src/style.css`, `src/local/split.ts`, `index.html`, `.github/workflows/pages.yml`, `public/sw.js` (v97)

## What changed
- **Encore Headliner could hardly be earned.** The streak save dropped the four vocal songs every time the game loaded, so all four had
  to be cleared in one visit. The live game has the same bug. They are kept now, and the title also reads the story save, which never
  lost them, so players who already earned it get it after their next finished song.
- **PC player and Disc flashed the whole board white on hits**, about twice a second, with Heavy or Snappy. The hit effect filled the
  note's outline, but these two looks keep the game's own notes and trace no outline, so the fill covered whatever was drawn last.
  Fixed in `drawPops`, with a test over every look.
- **PC player's background also grew very bright on long streaks.** It added a new trace on every drawn frame, so it was brighter the faster the
  screen. It now adds 30 a second everywhere and no longer adds up to white.
- **Pause on short screens** (up to 700 px high, and phones held sideways): Resume, Restart, Settings and Quit come first. Practice and
  hit feel follow. Before, Resume was below the edge on a sideways phone.
- **The live game's publish step shrinks the pictures**, exactly as the test site's does. Without it a release would have shipped the
  full-size files, which nobody had been testing.
- Small: How to Play no longer says "six" lessons (there are nine, eight by touch); spacing in the local versus key hints.

## Measured
Headless Chrome, a scripted player on ginger-02 Normal, average brightness of the board (0 to 255) on every frame for 40 s. A flash is
a rise above 140.

| Look and feel | Before | After |
| --- | --- | --- |
| PC player, Heavy, computer | 67 flashes, peak 255 | 0, peak 97 |
| PC player, Heavy, phone size | 82 flashes, peak 238 | 0, peak 119 |
| PC player, Snappy, computer | 48 flashes, peak 203 | 0, peak 93 |
| Disc, Snappy, computer | 58 flashes, peak 250 | not re-measured |
| Disc, Heavy, computer and phone size | not measured | 0, peak 108 |
| Stage, Vector grid, Chrome video, Candy phone, Heavy, computer | Stage and Chrome video 0 | 0, peak 112 |

Also run with no page errors: 22 to 24 screens in all six looks at 1280x800 and 390x844; all of Tour; an online duel between two
browsers on the local relay; Battle; local versus; Firefox and WebKitGTK. A save made in the live build kept its bests, ghosts, streak,
unlocks, story and settings after the update.

## Not tested
- Real phones, a real Mac or iPhone, a Steam Deck, sound by ear, YouTube and SoundCloud (blocked here).
- The changed publish step itself: it runs first on release. Its commands are the test site's.

## Rights
Notes for Patrick are in the project thread. ElevenLabs' terms depend on the plan each track was made on, and on earnings.
