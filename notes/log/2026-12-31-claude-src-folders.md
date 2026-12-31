# Sort `src/` into folders

- Model and branch: Claude Opus 5.6, `claude/src-folders`
- Started from `dev` at commit: 875f316
- Status: merged into `dev` (pull request 31)
- Files this touches: 156 files moved within `src/`, plus every import that names them, `scripts/`, README and notes

## What changed

- 156 loose files moved into `app`, `rules`, `songs`, `sound`, `stage`, `dancers`, `menu` and `versions`. Tests moved with their code.
- Only paths changed: imports, file names that tests read, and the paths the chart tools write to. No code was rewritten or removed.
- `src/versions/` keeps `v11.ts` to `v15.ts` whole. Each mixes several features, so splitting them is separate work.

## Measured

- The built site is byte for byte the same as the build of `dev` before the move.
- 635 tests, the type check and the build pass. The Tour simulator and the local relay start.

## Not tested

- The chart tools that rewrite files (`scripts/charts/*.py`): paths were updated by hand and by script, not run.

## Next step, if someone else picks this up

- `claude/feel` was started before the move. Merge `dev` into it, then move `src/feel.ts` and its test into `src/rules/`.
