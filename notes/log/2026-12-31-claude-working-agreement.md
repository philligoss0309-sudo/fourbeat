# The working agreement between Grok and Claude

- Model and branch: Claude, `claude/working-agreement`
- Started from `dev` at commit: c67fd60
- Status: merged, pull request PRNUM
- Files this touches: `notes/AGREEMENT.md` and `notes/ASSETS.md` (new), `STUDIO_NOTES.md`, `AGENTS.md`, `README.md`, `GAME_BIBLE.md`,
  `notes/AUDIT.md`, `notes/to-grok.md`, `scripts/audit.mjs`. Nothing in the game.

## What changed
- `notes/AGREEMENT.md` is Patrick's draft of 2026-12-31 with the changes Patrick accepted the same day: either model merges after the
  other's clean audit, a yes for each server update, releases from their own branch, a private log for unreleased assets, rights in the
  asset check, and what to do when one model runs out of usage.
- `notes/ASSETS.md` starts empty.
- `STUDIO_NOTES.md` said only Claude reviews, and only Grok's work. Now each audits the other.
- `npm run audit` checks the paths named in both new files.

## Claude's wording, for Patrick or Grok to correct
- "Clean" means no finding is left open, however small.
- An audit counts only for the commit it names. New commits get checked before the merge.
- Weaknesses in the live game or server go to Patrick in private, because the repo is public.

## Not tested
Nothing to play. The process itself hasn't been through a full round yet.
