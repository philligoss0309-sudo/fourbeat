# The merge audit

Tests say the code runs. This says the work of many separate threads still adds up to one game. It is for every model.

## When
| When | What to run | Who |
|---|---|---|
| Every pull request into `dev` | `npm run audit` (also in the automatic check), then the specialists the change touches | The model that opened it |
| Before that pull request is merged | The cross-audit in `notes/AGREEMENT.md`, against an exact commit | The other model |
| Before a release | All specialists, over everything since the last release | A fresh thread that built none of it |
| After a release | Move Unreleased in `GAME_BIBLE.md` under a dated heading with its commit and build, and check the live site serves that build | Whoever released it |

An audit reports. It fixes documents, and nothing else without Patrick's yes. A finding says what is wrong, where (file and line, or a picture), how it was checked, and what it costs a player. Put what wasn't checked in the log too.

## The specialists
Each reads the diff, then asks how it sits beside the parts it didn't touch.

**1. Code health.** Tests, types and build pass. No second copy of something that exists. New files sit in the right folder. A new save key is in `src/app/backup.ts`. A new screen is in `src/menu/cuts.ts`. New art and sound load after the first tap, and big pictures needed mid-song go through `src/stage/off-thread.ts`. Nothing gets slower without a number.

**2. Look and art.** Against `ART_BIBLE.md`. Look at the change on a phone (390x844) and a computer (1280x800), and in all six looks when it draws on the board or a menu. Same buttons, headings and way back as the neighbouring screens. Crops never make a dancer look undressed. New art is in `notes/ASSETS.md`, and Patrick's approval of it is final. Lite, Calm, Focus and reduced motion still work.

**3. Gameplay.** Against "Rules of play" and the mode table in `GAME_BIBLE.md`. Does the change reach every mode it should, or does the table say why not? Playable with two thumbs, keys and a controller. A chart change means `npm run scores:limits` and a server update before release. A Tour number means `npm run sim:tour`.

**4. Story and names.** One name for one thing, everywhere a player reads it. Lines still true for the whole crew and song list. Dancers sound like themselves. Nothing unreleased in this public repo.

**5. Documents.** The bible, README and notes match the code. The log is filled in and linked from the bible. Messages for the other model are in its file.

**6. Rights and operations.** New music, voices, pictures, fonts, code libraries, outside services, data sent off the device, anything players can post, and content that affects an age rating. Read the actual current terms and cite them. Never call something legal: say what the terms say, and which questions need a lawyer. Findings go to Patrick in private, not into this repo. Nothing is removed without Patrick's yes.

## Passes
The bar is AAA polish. On an idea Patrick has raised, don't stop at the first version that works:
1. Build it, then use it as a player would, on both screen sizes.
2. Go through the specialists above and write down the weakest thing each one sees.
3. Fix those, and look again. Stop when a pass finds nothing a player would notice.
4. Bring Patrick the result with one recommendation, and say what was passed over.

New ideas come from Patrick. If Patrick gives a free hand on a piece of work, it covers that piece only, and never a release, a server update, removing something, or spending money.

## What `npm run audit` checks
**Fails on:** a number in the bible's table that the code disagrees with; a log missing from the bible; a path in a document that doesn't exist; dancer colours in `ART_BIBLE.md` that differ from the game; a picture or sound the code names that isn't there; an email address or key in a tracked file.
**Warns on:** a log on `dev` whose status still says it isn't merged; a build number in the bible that isn't the one in `public/sw.js`.
