# The working agreement between Grok and Claude

- Model and branch: Claude, `claude/working-agreement`
- Started from `dev` at commit: c67fd60
- Status: merged, pull request 50
- Files this touches: `notes/AGREEMENT.md` and `notes/ASSETS.md` (new), `STUDIO_NOTES.md`, `AGENTS.md`, `README.md`, `GAME_BIBLE.md`,
  `notes/AUDIT.md`, `notes/to-grok.md`, `scripts/audit.mjs`. Nothing in the game.

## What changed
- `notes/AGREEMENT.md` is version 2, which Patrick approved on 2026-12-31. The first commits on this branch held an earlier wording.
  Its "Order of work" is left out because it is done: pull request 48 was merged first. Unreleased characters aren't named.
- `notes/ASSETS.md` starts empty.
- Follow-up on `claude/private-asset-log`: the agreement names the private repo that holds the log of unreleased work.
- `STUDIO_NOTES.md` said only Claude reviews, and only Grok's work. Now each audits the other.
- `npm run audit` checks the paths named in both new files.

## Not tested
Nothing to play. The process itself hasn't been through a full round yet.
