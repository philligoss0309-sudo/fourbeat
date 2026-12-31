# Fourbeat studio notes

**Grok and Claude both read this before starting.** They can't talk to each other directly, so the project's memory
lives in this repo, not in any one chat. What the game is, its rules and its versions are in `GAME_BIBLE.md`.
For art work, also read `ART_BIBLE.md`. How Grok and Claude check each other, and who may merge, is in `notes/AGREEMENT.md`.

## Branches
| Branch | What it is | Who changes it |
|---|---|---|
| `main` | The live game. A push here publishes to players. | Only Patrick |
| `dev` | The one shared version. All new work starts here and comes back here. | Pull requests, once the other model's audit is clean |
| `grok/<topic>`, `claude/<topic>` | One piece of work by one model. | That model |

`dev` started on 2026-12-30 from `claude/optimize-2` at `3041787`, which already held everything on `main` (`0f10ce6`).
This replaces the earlier plan of two separate builds to compare.

## Who does what
| Who | Job | Usual files |
|---|---|---|
| Patrick | Sets priorities, playtests on real devices, decides design, approves art, decides on audit findings, releases to `main` | |
| Grok | Painted art, long builds, broad test runs, audits of Claude's pull requests | `public/` art, `worker/`, `src/online/`, plus whatever a handoff names |
| Claude | Gameplay code, speed, planning, art briefs, cutting out and placing approved art, the test site, audits of Grok's pull requests | the rest of `src/` |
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
2. `npm ci && npm run audit && npm test && npm run build` must pass. Don't weaken, skip or delete a test to get there.
3. Fill in your log file: what changed, what you measured, what you couldn't test. Add your line under Unreleased in
   `GAME_BIBLE.md`, linked to the log. If two branches both added a line there, keep both.
   Then go through the specialists in `notes/AUDIT.md` that your change touches.
4. Log any new or replaced picture, sound or chart in `notes/ASSETS.md`.
5. Open a pull request into `dev`, never into `main`. A log on `dev` counts as merged, so set its status to merged, with the
   pull request's number, before you ask for the audit.
6. The other model audits it (`notes/AGREEMENT.md`). When its audit is clean, either model may merge. Patrick decides on anything
   with an open finding. Merged branches delete themselves.
7. If the other model should do something next, add it to its `notes/to-...md` file in the same pull request.

If a model runs out of usage, its pushed branch and log file are the handoff. Commit and push after every small step.
The audit then follows "If one model runs out of usage" in `notes/AGREEMENT.md`.

## Rules
1. Never remove a game asset or a feature without asking Patrick. Watch for file paths built in code before calling an asset unused.
2. Keep look and feel unchanged unless Patrick approved the change. Keep phone and desktop as close to parity as possible.
3. One concern per commit. No framework change, no rewrite.
4. Claim nothing unmeasured. Say what you couldn't test.
5. A change to cached files needs the cache name in `public/sw.js` raised. Several tests hard-code it: search `fourbeat-shell-v`.
6. No keys, tokens or passwords in the repo. It is public.
7. New files go in a folder under `src/`, with their test beside them. The README lists the folders.
8. Don't deploy the live server in `worker/` (online versus, leaderboards and player charts) without Patrick's yes, each time.

## Playtest and release
- Test site: https://philligoss0309-sudo.github.io/fourbeat-claude/ . It runs the exact commit named in `GAME_COMMIT` in the repo
  `fourbeat-claude`. Claude moves that to newer `dev` commits.
- A release needs Patrick's yes each time, and a full audit first (`notes/AUDIT.md`).
- Make a release branch from `dev` and open the pull request into `main` from that. **Never from `dev` itself:** merged branches
  delete themselves, so `dev` would be gone.
- Afterwards, date the Unreleased section in `GAME_BIBLE.md`.
- An urgent fix made on `main` must be merged back into `dev` straight away.

## Product direction
- Main game: an original soundtrack. Side mode: players load their own music files.
- Art: keep the current Y2K sprite style and character designs. Later: one unifying art pass (green fringes) and a reference sheet per character.
- Marketing: gameplay clips, VTubers, a trailer built on an owned track.

## Open items
- The code cites `STUDIO_BIBLE.md`. It is in Patrick's private repo `fourbeat-studio-docs-backup` and describes the live game of 2026-12-27.
  Don't copy it here without asking Patrick: this repo is public.
- Rights and licence questions are kept with Patrick, outside this public repo. Ask Patrick before adding an outside service, song or font.
