# Fourbeat studio notes

**Grok and Claude both read this before starting.** They can't talk to each other directly, so the project's memory
lives in this repo, not in any one chat. For art work, also read `ART_BIBLE.md`.

## Branches
| Branch | What it is | Who changes it |
|---|---|---|
| `main` | The live game. A push here publishes to players. | Only Patrick |
| `dev` | The one shared version. All new work starts here and comes back here. | Pull requests |
| `grok/<topic>`, `claude/<topic>` | One piece of work by one model. | That model |

`dev` started on 2026-12-30 from `claude/optimize-2` at `3041787`, which already held everything on `main` (`0f10ce6`).
This replaces the earlier plan of two separate builds to compare.

## Who does what
| Who | Job | Usual files |
|---|---|---|
| Patrick | Sets priorities, playtests on real devices, decides design, releases `dev` to `main` | |
| Grok | Painted art, long builds, broad test runs | `public/` art, `worker/`, `src/online/`, plus whatever a handoff names |
| Claude | Gameplay code, speed, reviews, planning, the test site | the rest of `src/` |
| ElevenLabs | Music and voices | |

The split is a default. When Patrick asks one model for something in the other's area, that model does it.

## Starting a piece of work
1. `git fetch`, then read `notes/to-grok.md` or `notes/to-claude.md`, whichever is addressed to you.
2. See what the other model has open: `git branch -r --no-merged origin/dev`, and the open pull requests.
   Each open branch has a file in `notes/log/` naming the files it touches. Stay out of those files, or wait.
3. Branch from the newest `origin/dev`.
4. Add `notes/log/<date>-<model>-<topic>.md` (copy `notes/log/TEMPLATE.md`), and push the branch right away, so the
   other model can see the claim.

## Finishing it
1. Merge the newest `origin/dev` into your branch. Keep both sides' features when you fix a conflict. Never force-push `dev`.
2. `npm ci && npm test && npm run build` must pass. Don't weaken, skip or delete a test to get there.
3. Fill in your log file: what changed, what you measured, what you couldn't test.
4. Open a pull request into `dev`, never into `main`. Claude reviews Grok's before they are merged.
5. If the other model should do something next, add it to its `notes/to-...md` file in the same pull request.

If a model runs out of usage, its pushed branch and log file are the handoff. Commit and push after every small step.

## Rules
1. Never remove a game asset or a feature without asking Patrick. Watch for file paths built in code before calling an asset unused.
2. Keep look and feel unchanged unless Patrick approved the change. Keep phone and desktop as close to parity as possible.
3. One concern per commit. No framework change, no rewrite.
4. Claim nothing unmeasured. Say what you couldn't test.
5. A change to cached files needs the cache name in `public/sw.js` raised. Several tests hard-code it: search `fourbeat-shell-v`.
6. No keys, tokens or passwords in the repo. It is public.
7. Don't deploy the online versus relay in `worker/` without Patrick's yes.

## Playtest and release
- Test site: https://philligoss0309-sudo.github.io/fourbeat-claude/ . It runs the exact commit named in `GAME_COMMIT` in the repo
  `fourbeat-claude`. Claude moves that to newer `dev` commits.
- When Patrick is happy with the test site, Patrick releases with a pull request from `dev` into `main`.
- An urgent fix made on `main` must be merged back into `dev` straight away.

## Under way
- Claude, branch `claude/optimize-2`: switchable looks (Vector grid first), then playing your own music files, then a chart editor,
  then a short story for the neon signs and Static in Tour. Touches `src/looks/`, `render.ts`, `main.ts`, `settings.ts`,
  `stage-menu.ts`, `visual-feedback-view.ts`, `index.html`.

## Product direction
- Main game: an original soundtrack. Side mode: players load their own music files.
- Art: keep the current Y2K sprite style and character designs. Later: one unifying art pass (green fringes) and a reference sheet per character.
- Marketing: gameplay clips, VTubers, a trailer built on an owned track.

## Open items
- The code cites `STUDIO_BIBLE.md`, which isn't in the repo. Grok may have it: see `notes/to-grok.md`.
- Check the ElevenLabs music terms for game use and the plan each track was made on.
- Check YouTube's API terms before charging money for a build with YouTube mode.
