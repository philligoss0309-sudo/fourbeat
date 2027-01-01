# Fourbeat game bible

What the game is right now, the rules that hold it together, and every version so far. One place for all models.

- **How to work:** `STUDIO_NOTES.md`. **How to draw:** `ART_BIBLE.md`. **How to check a merge:** `notes/AUDIT.md`. Details of one piece of work: its file in `notes/log/`.
- **Only what is built goes here.** This repo is public, so unreleased characters, story and songs stay out until Patrick says otherwise.
- **Keep it current:** a pull request that changes the game adds its line under Unreleased, and corrects anything here it makes untrue.
- Ideas start with Patrick. The bar for what comes back is AAA polish: see "Passes" in `notes/AUDIT.md`.

## At a glance
`npm run audit` checks the numbers in this table against the code.

| Fact | Count | Where |
|---|---|---|
| Dancers | 6 | `src/dancers/characters.ts` |
| Built-in songs | 18 | `src/songs/tracks.ts` |
| Looks | 6 | `src/looks/index.ts` |
| Tour stops | 7 | `src/tour/run.ts` |
| Tour upgrades | 24 | `src/tour/catalog.ts` |
| Tour story chapters | 6 | `src/tour/story.ts` |

**Levels:** Chill, Normal, Hard, Expert. **Notes:** tap, double, hold, swipe, slam, glide.

## Rules of play
Change one of these only on purpose, and change it here too.
- **Timing windows belong to the level, not the mode.** Tour upgrades and Battle attacks never change them. Expert uses Hard's windows: it is harder through its notes. YouTube is wider, because its clock is less exact. Swipes and slams have windows of their own that are never tighter than a tap's.
- **Groove** runs from 0 to 100 and is the health bar in Tour. Perfect +9, Great +5, Good +2, miss -24; Tour has its own costs in `src/tour/rules.ts`.
- **Grades** by accuracy: S 97, A 90, B 80, C 68, then D.
- **Holds play as single taps on touch**, because Patrick plays with two thumbs. Design phone charts for two thumbs. The top score is the same either way.
- **A special move marks a real musical moment**, with plain notes on both sides and a cue one beat before.
- **Unlocks are cosmetic.** Every dancer is open from the start, and Tour gives no lasting power.
- **Practice speeds, loops, Auto-Play, No-Fail and Roomier Timing** save no records and post no scores.
- **Reduced motion, Calm, Focus and Lite** must be honoured by every new effect.

## What each mode has
| | Solo | Tour | Battle | Local versus | Online versus |
|---|---|---|---|---|---|
| Songs | all, plus YouTube and own files | built-in | Barefoot Drift | built-in | built-in |
| Expert | yes | yes | yes | yes | yes |
| Swipes, slams, glides | yes | yes | swipes are throws and blocks | yes | if everyone has them on |
| Picture-in-picture window | yes | yes | no room | no room | yes |
| Leaderboards | built-in songs | no | no | no | no |
| On a phone | yes | yes | yes | no, it needs a wide screen | yes |

## World, as it is in the game
- Six dancers share a crew. Cards are in `src/dancers/profiles.ts`; stories open only from a tap.
- Halls named in the stories: Neon, Prism Arena. Ginger, Rodeo Block Party. Cherry, Velvet Encore Lounge. Sage, Moonlit Rooftop Cypher. Cadence, Final Bell Gym.
- **Static** is the echo left in an empty hall. It copies the dancers on Tour, takes their neon signs, and wants a song that doesn't stop. Its four small noises are Skip, Mute, Hum and Clip. The writing is Claude's; Patrick has not signed it off.

## Versions
Newest first. Dates are Pacific. The cache name in `public/sw.js` is the build number (`v99` means `fourbeat-shell-v99`).

### Unreleased: on `dev` and the test site, v108
- **YouTube player rebuilt, SoundCloud removed:** a bigger player with nothing over it, an agreement before YouTube loads, and a privacy page. No playlist is filled in by default: the game opens on Hyperdrive Neon ([log](notes/log/2027-01-01-claude-youtube-rules.md)).
- **Condensed menus:** a grouped main menu, tabs in Options and Unlocks, and shorter pause, results and Tour screens on phones ([log](notes/log/2026-12-31-claude-menu-cleanup.md)).
- **Player charts:** browse, play, like and report charts others made for the game's songs, and post your own ([log](notes/log/2026-12-31-claude-player-charts.md)). The server part is already live.
- **Leaderboards** for every built-in song and level, under made-up arcade names ([log](notes/log/2026-12-31-claude-leaderboards.md)). The server part is already live.
- **Special moves in the chart editor** and in chart links ([log](notes/log/2026-12-31-claude-editor-moves.md)).
- **Progress backup** as a file or a code ([log](notes/log/2026-12-31-claude-progress-backup.md)).
- **Smoother songs on iPhone:** pictures unpack off the main thread ([log](notes/log/2026-12-31-claude-smooth-phone.md)).
- **Slash transition** between menus ([log](notes/log/2026-12-31-claude-menu-cuts.md)).
- This bible, and the merge audit ([log](notes/log/2026-12-31-claude-bible-audit.md)).
- The working agreement between Grok and Claude, and an asset log ([log](notes/log/2026-12-31-claude-working-agreement.md)).

### 2026-12-30, evening: lighter game and Lite mode, v99 (`c26e24f`) - LIVE NOW
- Less drawing and memory in every mode and look ([log](notes/log/2026-12-31-claude-optimize-3.md)).
- Lite mode, off by default ([log](notes/log/2026-12-31-claude-lite-mode.md)).

### 2026-12-30: the unified game, v97 (`a031cb7`)
The first release from the shared `dev` branch. Everything built since v65:
- **Modes:** Tour with Static fights, How to Play and the stage menu ([log](notes/log/0000-before-dev.md)), the Tour story ([log](notes/log/2026-12-30-claude-tour-story.md)), Tour balance ([log](notes/log/2026-12-30-claude-tour-balance.md)), Battle ([log](notes/log/2026-12-30-claude-battle-mode.md)), online Battle with emotes and Expert ([log](notes/log/2026-12-31-claude-online-battle.md)).
- **Notes and moves:** holds and Expert ([log](notes/log/2026-12-30-claude-holds-expert.md)), holds as taps on touch ([log](notes/log/2026-12-30-claude-phone-taps.md)), swipes and slams ([log](notes/log/2026-12-30-claude-swipes.md)), glides ([log](notes/log/2026-12-30-claude-glide.md)), their look ([log](notes/log/2026-12-30-claude-swipe-look.md)), placed by the sound ([log](notes/log/2026-12-30-claude-moves-by-sound.md)), in Tour and versus ([log](notes/log/2026-12-31-claude-moves-everywhere.md)).
- **Songs and charts:** notes lined up with the drums ([log](notes/log/2026-12-30-claude-note-timing.md)), rewritten charts ([log](notes/log/2026-12-30-claude-chart-quality.md)), lanes that follow the melody ([log](notes/log/2026-12-30-claude-melody-lanes.md)), the research behind them ([log](notes/log/2026-12-30-claude-chart-listening.md)), song endings ([log](notes/log/2026-12-30-claude-song-endings.md)), your own songs ([log](notes/log/2026-12-30-claude-own-music.md)), the chart editor ([log](notes/log/2026-12-30-claude-chart-editor.md)).
- **Look and feel:** alternate looks ([log](notes/log/2026-12-30-claude-looks.md)), grown to six across every screen ([log](notes/log/2026-12-30-claude-six-looks.md)), Heavy hit feel ([log](notes/log/2026-12-30-claude-feel.md)), versus and Tour effects ([log](notes/log/2026-12-30-claude-versus-tour-effects.md)), the picture-in-picture window ([log](notes/log/2026-12-31-claude-pip-window.md)), art and audio flourish ([log](notes/log/2026-12-30-claude-flourish.md)), unlock reveals and frames ([log](notes/log/2026-12-30-claude-reveals-frames.md)), smaller phone frames ([log](notes/log/2026-12-30-claude-menu-icons.md)).
- **Art fixes:** Sage's gold eyes ([log](notes/log/2026-12-30-claude-sage-gold-eyes.md)), 245 cleaned sprites ([log](notes/log/2026-12-30-claude-cadence-cleanup.md)).
- **Versus:** phones and invite links ([log](notes/log/2026-12-30-claude-phone-versus.md)), online effects and fixes ([log](notes/log/2026-12-30-claude-online-effects.md)), dancers back in local versus ([log](notes/log/2026-12-30-claude-versus-dancers.md)).
- **Controls and browsers:** vibration, pad size, timing setup ([log](notes/log/2026-12-30-claude-controls.md)), Firefox, Safari and Steam Deck ([log](notes/log/2026-12-30-claude-browsers.md)).
- **Housekeeping:** the first merge ([log](notes/log/2026-12-30-claude-merge-all.md)), cleanup ([log](notes/log/2026-12-30-claude-cleanup-audit.md)), docs ([log](notes/log/2026-12-31-claude-repo-docs.md)), folders ([log](notes/log/2026-12-31-claude-src-folders.md)), the release check ([log](notes/log/2026-12-31-claude-release-check.md)).

### Before `dev`: Patrick's studio with Grok
From the history of `main`. Commits marked "staged only" are left out.

| Date | Version | Build | What was new |
|---|---|---|---|
| 12-27 | | v65 `0f10ce6` | Faster sidebars, strobe and equalizers on older PCs |
| 12-27 | | v64 `fa05160` | Menu tickers and equalizers, cloudy sidebars, a hitch fix |
| 12-27 | | v63 `06ea543` | Clip recording, "Ready to start?" on restart and resume |
| 12-27 | | v62 `c10ddef` | A quick Play no longer pauses the song start |
| 12-26 | | v61 `722a5d0` | Crowd, duo and cut-in art loads before play |
| 12-26 | | v60 `3a9d25d` | The crowd jumps and flashes at streak milestones |
| 12-26 | | v58, v59 | Voice line timing in the picker and the versus lobby |
| 12-26 | | v57 `85f0e27` | Spoken story dialogue, menu lines, versus callouts |
| 12-26 | | v56 `8d30abf` | Fan-item crowd |
| 12-26 | | v55 `b0b52e1` | Duo flourish at a 50 streak |
| 12-25, 12-26 | | v52 to v54 | Sage's ribbons, a duo crop fix, Cadence's glove art |
| 12-24 | | v51 `129ca65` | Background effects for each dancer, Drífa's strobe |
| 12-24 | v16.2 | v47 to v50 | Drífa |
| 12-24 | | v43 to v46 | Story dialogue screens, duo menu filter, sidebar strobe, fuller controller support |
| 12-24 | | v39 to v42 | Cadence content, roster and duo polish, grade callouts |
| 12-24 | v16.1 | v38 `73db2c1` | Name callouts, stall recovery, calmer ghost |
| 12-23 | v16 | v37 `ce2a890` | Cadence, duo pairs, local and online versus |
| 12-22 | v15.1.10 | v36 `d466df4` | Visual feedback pass, tempo lookup, venue props and fans |
| 12-21, 12-22 | v15.1 to v15.1.9 | v26 to v35 | Dancer layering, a bolder crowd, smoother dancing, cut-in and countdown fixes |
| 12-21 | v15 | v25 `0df0765` | 44 frames a dancer, four vocal songs, arcade cut-ins |
| 12-21 | v14, v14.1 | v22 to v24 | Duo dances, board skins, stage backdrops, alternate outfits |
| 12-21 | v13, v13.1 | v20, v21 | Neon hit effects, eight-song soundtrack, SoundCloud, story beats |
| 12-21 | v12 | v19 `bf81b2e` | Practice mode, heatmap, ghosts, cosmetics, controllers |
| 12-21 | v11 | v18 `5fdc5df` | Timing setup, volume mixers, keybinds, mods, saved playlists |
| 12-21 | v10 | v17 `1dcdb8b` | Wider board, note shapes, pause menu, visuals menu |
| 12-19 | v9 | v16 `a7a3f30` | New sprites for all four dancers |
| 12-19 | v7 | v13 `a9c18e4` | Arcade menu, idol profiles, song jackets |
| 12-19 | v6 | v12 `a3c7d46` | Sage |
| 12-18 | v5 | v11 `7f15057` | Character select, Ginger, Cherry, voice lines, the crowd |
| 12-18 | v3, v4 | v6, v7 | Smoother dancers, streak rewards |
| 12-17 | | `48690f9` | First version |
