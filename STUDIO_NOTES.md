# Fourbeat studio notes

**Every model reads this before starting and updates the log before stopping.** For art work, also read `ART_BIBLE.md`.
The project's memory lives here, not in any one chat.

## Who does what
| Who | Plan | Job |
|---|---|---|
| Patrick | | Sets priorities, playtests on real devices, decides design, is the only one who merges to `main` |
| Grok | Ultra (most usage) | Long build and refactor runs, broad audits, repeated testing |
| Claude | Pro, $20 | Plans, reviews diffs, compares approaches, focused fixes |
| ElevenLabs | Creator | Music and voices |

## Rules
1. `main` is the live game. Never push to it. One branch per model and task, such as `grok/loading` or `claude/optimize`.
2. Start from an agreed commit and write it in the log.
3. `npm ci && npm test && npm run build` must pass. Don't weaken a test to make it pass.
4. One concern per commit. Keep look and feel unchanged unless Patrick approved the change.
5. Claim nothing unmeasured. Say what you couldn't test.
6. Stop after each priority stage and report, so Patrick can playtest.

## Saving usage
- Give a reviewer the diff and this file, not the whole repo.
- Small stages: running out of usage loses at most one stage.

## Comparing two builds
Both start from `0f10ce6`. Each finishes before seeing the other's work. Judge on the same phone:
load before and after the first tap, decoded audio, install cache, mash grade, test count, and how it plays.
Keep the best parts of each.

## Priorities
1. Loading and memory
2. Mashing and save bugs
3. Frame cost
4. Online versus hardening
5. Design (proposals until approved)

## Product direction
- Main game: an original soundtrack. Side mode: players load their own music files.
- Art: keep the current Y2K sprite style and character designs. Later: one unifying art pass (green fringes) and a reference sheet per character.
- Marketing: gameplay clips, VTubers, a trailer built on an owned track.

## Open items
- The code cites `STUDIO_BIBLE.md`, which isn't in the repo. Add it so every model can read it.
- Check the ElevenLabs music terms for game use and the plan each track was made on.
- Check YouTube's API terms before charging money for a build with YouTube mode.

## Log
### 2026-12-29, Claude, branch `claude/optimize` from `0f10ce6`
Done: one-song audio loading, smaller offline install, lighter menu and paused screens, share-link BPM,
damaged-ghost and No-Fail fixes, stray presses now count against accuracy and full combo.
Changed behaviour: songs, voices and most dancer frames are only available offline after first use.
Some older tests check that names appear in `sw.js`; they pass but no longer prove offline availability.
Left: 22 MB still loads before the first tap; gameplay frame cost; online versus; `npm audit`.
- Drafted `ART_BIBLE.md`. Patrick approved a gentle progression for Neon and Sage; details in the bible.

### 2026-12-29, Claude, second pass
Done: art for a full song now waits for the first tap or key; 256px jacket thumbnails in the menu.
Check on a slow phone: tapping Play first may show crowd or dancer art arriving a moment late.
Profiled gameplay (headless, software rendering): game logic is a few percent; most time is canvas drawing,
mainly the full-width crowd layer. Measure on a real phone before changing it.
Next: dancer frames to WebP (with the art pass), crowd atlas size, gameplay draw cost on real hardware,
split online versus and clip recording out of the main bundle, re-encode audio, trim web fonts, npm audit.

### 2026-12-29, Claude, branch `claude/tutorial` from `7913d65` (`claude/optimize`)
Done: tutorial mode, asked for by Patrick. "How to Play" on the menu opens six lessons over Crimson Afterhours (116 BPM):
lanes, targets, timing, doubles, groove, and a short final run. Lesson logic is in `src/tutorial.ts`.
It borrows song, difficulty and assists the way local versus does, and saves no scores, streaks or unlocks.
No assets added or removed. Checked with an automated player at phone and desktop sizes, not on a real phone.

### 2026-12-29, Claude, branch `claude/tour-mode` from `claude/optimize` `7913d65`, with `claude/tutorial` merged in
Done: Tour, a roguelike single-player mode, opened from the menu. Code is in `src/tour/`.
Seven stops: six 60-second song sections, then a rival dancer's full song. Groove is health and carries over.
After each stop, pick one of three upgrades; after stop 3, a guest dancer. Timing windows never change.
Between tours only new upgrades and outfits are kept, no permanent power. Best tours are separate from song bests.
`Run.rules` in `game.ts` is null outside a tour, so normal scoring is unchanged.
Tuning (`HEAL_BUDGET`, `MISS_COST`, `MISS_RAMP` in `src/tour/rules.ts`) came from simulated players, not real ones.
Not done: hold notes are in the charts but the game does not play them, so no upgrade uses holds.
Check on a real phone: difficulty, and how the stop screens feel between songs.

### 2026-12-30, Claude, branch `claude/stage-menu` from `claude/tour-mode` `2d6c859`
Done: the menu is now the stage, asked for by Patrick from the "menu as the stage" mock-up. The real renderer draws the
venue and dancer with the board lifted; buttons are notes in the dancer's shape; Play drops the lanes in.
Code: `src/stage-menu.ts` (layout and scene changes), `src/menu-fx.ts` (hit bursts on every button), `src/spectrum.ts`
(real equalizer levels from the preview song). It holds no game state: every button presses the classic control.
The classic panels stay in the page and open as sheets. Tour is on the main row on every size.
Wide screens (1140px and up) put songs and dancer portraits on the side visualizers. Old gutter art code is kept, not drawn.
Assets added: `public/ui/menu/bust-*.webp`, six portraits cropped from existing art. None removed.
Changed behaviour: the menu draws continuously and loads the selected dancer's venue before the first tap.
The live crowd still waits for the first tap. Calm background and reduced motion turn off the bursts and movement.
Checked in a simulated browser at seven sizes, not on a real phone. Measure menu frame rate and battery there.

### 2026-12-30, Claude, branch `claude/tour-mode`, with `claude/stage-menu` `ee16df6` merged in
Done: Static fights in Tour, asked for by Patrick from the "Neon cast in gameplay" mock-up. Every stop after the opener has a
Static copy of a different dancer; the headliner is the rival herself, half static. Enemies (Skip, Mute, Hum, Clip) come one at a
time and claim a lane: hits there pop them, misses there cost double. Popping them all restores the signal: a heal, and for the
headliner her twist ends too. Beating a headliner with her signal restored unlocks her neon sign, a look she can wear leading a tour.
Code: `src/tour/fight.ts` (rules, no drawing), `stage.ts` and `figure.ts` (drawing), `neon/` (the mock-up's line art, unchanged).
`renderer.stageAct` is null outside a tour song. Notes, speed and timing windows are untouched; no images added or removed.
The pair art waits until a Static copy has left the stage, and does not appear during a headliner.
Tuning: 240 simulated tours per setting, win rates within 4 points of the same tours without fights. Hard is very hard:
simulated players missing about 3% won 8%. That was already so before fights, and is left for a real playtest.
Check on a real phone: frame rate during a fight.

### 2026-12-30, Claude, branch `claude/menu-look` from `claude/tour-mode` `2563a85`
Done: the menu's new look, picked by Patrick from the four-pass mock-up: pass 2's frames with pass 3's lights.
Every button, song row and portrait has a chrome frame with parts from its dancer (brackets, goggle straps, pearls, ears and
whiskers, ring ropes, icicles). Light runs round the frames, the wires, the grid and the ring behind the dancer, driven by the song.
Code: `src/menu-frames.ts` (shapes and drawing, no game state), used by `src/stage-menu.ts`. `renderer.behindDancer` draws the ring.
Classic note style keeps plain frames. Calm background and reduced motion hold the lights still.
Portraits now show on phones too. No assets added or removed. Notes, timing and scoring are untouched.
Cost: in a simulated browser without a graphics card, a menu frame took 27 ms against 22 ms before on a phone size, and 33 ms
against 22 ms on desktop. The menu lowers its own drawing resolution when frames run slow. Not measured on a real phone.

### 2026-12-30, Claude, branch `claude/stage-menu`, with `claude/tour-mode` and `claude/menu-look` merged in
Done, asked for by Patrick: the music carries between screens. Timing rules are in `src/flow.ts`, tested for all 18 songs.
Play: the menu music keeps going, 3-2-1-GO lands on its beat, and the song starts with its own beat on GO.
Songs with beats closer than 0.38 s (158 BPM and up) count every second beat, so the words do not overlap.
Pause: the last bars loop behind a low-pass filter and the song clock is held. Resume rewinds two bars (one for very slow
songs) and counts back in. Presses before the pause point are ignored and nothing is scored twice. Tour works the same way.
Results: the song fades and the same dancer's next song plays softly; Menu lands on that song. "Next track" now works for built-in songs.
A rewind sound goes in `REWIND_SOUND` in `src/flow.ts`. The rewind lasts `REWIND_SEC` (0.45 s).
Not changed: YouTube and SoundCloud pause and count as before, because their sound cannot be filtered. How to Play and the
tour's first count too. At practice speeds the song is silent while paused, then rewinds the same way.
Checked in a simulated browser from the recorded sound output, not by ear or on a real phone.

### 2026-12-30, Claude, branch `claude/optimize-2`, with `claude/stage-menu` `bf0c8a7` merged in
Done, asked for by Patrick: several optimization passes over the full build, then a public test site. No assets or features removed.
Drawing: crowd sheets are cut into single frames at load, the still parts of the stage are painted once, and empty overlays are hidden.
On a phone size in a simulated browser without a graphics card: game code 13.7 to 2.1 ms per frame, all CPU about 43 to 26 ms.
Menu: three ideas gave no real gain and were dropped. Its automatic lower resolution is now undone if it does not help.
Loading: 8.8 to 3.5 MB before the first tap. Crowd, cut-in art and hidden pictures wait until needed.
Memory: crowd sheets decode one at a time, so decoded crowd frames peak at about 204 MB, not 290.
Test site: `src/site.ts` keeps saves separate on any other `github.io` path, starting from a copy of the live saves. `public/sw.js` keeps
its offline files separate too. `scripts/shrink-pictures.py` makes built pictures 26% smaller, pixel for pixel the same; never run it on `public/`.
The site is published from the repo `philligoss0309-sudo/fourbeat-claude`, which pins one commit of this branch in `GAME_COMMIT`.
Known limit: when the live game's service worker updates, it clears the test site's offline files. They come back on the next online visit.
Compared pixel by pixel on a fake clock: gameplay looks the same as before. Not checked: a real phone, YouTube, SoundCloud, online versus.

### 2026-12-30, Claude, branch `claude/optimize-2`, after Patrick's first phone test
SoundCloud: Play now starts the song once. The countdown used to pause it before any sound came out, and phones block a restart
that has no tap behind it. `SoundCloudPlayer.holdAtStart` lets it start silently first, then holds it at 0:00. If a phone still
blocks it, "Tap anywhere to start the music" shows. Tested against a stand-in player with the phone rule, not SoundCloud itself.
Menu: measured in WebKitGTK, Safari's engine on Linux, where it ran at 20 to 27 fps. About 42 to 30 ms per frame after:
the board is not drawn while it waits above the stage, resting frames and the border are painted once on `#sm-still`, frames no
longer repaint as they swell, and a slow device refreshes the button lights every second frame (`PACES`). All effects stay.
Grouping small dots into one path or into sprites was slower there, so they stay as they were.

### 2026-12-30, Claude, neon backup dancers (`src/neon-crew.ts`)
Patrick asked for the neon cast in normal songs. Two line-drawn backup dancers and phone charms of the others start dim and
brighten with the streak: 25 lights the lead's own sign, 50 changes the crew's colors, 100 is Overdrive (wings and echoes).
A break dims them. Desktop: dancers in the side gutters, four charms. Phone: dancers behind the lead, two charms.
The painted dancer, side figures and clouds are unchanged. Off in tours, online versus panels and Focus Mode; switch in Options.
Drawn by the tour's `NeonFigure`; charms are `tour/neon/chibi.js` from the mock-up. One dancer is repainted per frame, half as
often on a device that can't hold 60 fps (WebKit test: 17 to 18 ms per frame on a phone-sized screen, 50 to 60 on desktop size, both without a graphics card).
