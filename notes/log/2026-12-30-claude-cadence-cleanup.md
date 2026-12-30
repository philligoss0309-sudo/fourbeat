# Cadence's frames: leftover white background removed

- Model and branch: Claude, `claude/cadence-cleanup`
- Started from `dev` at commit: a278b61
- Status: ready for review
- Files this touches: 78 Cadence frames in `public/dancers/` (35 solo, 3 victory, 5 loss, 20 alternate outfit, 15 `drifa-cadence` duo); `characters.ts`, `v14.ts`, `local/split.ts`, `sw.js`, `index.html`, tests that pin versions

## What changed
Patrick asked for it. White background left inside closed gaps (between arm and body, jacket and leg) and pale rims beside her hair
are now transparent. Two frames (`cadence-dismal-2`, `cadence-neutral-4`) had a white sock band cut out by mistake; it is filled in.
Pose, canvas size and ground line are unchanged, and pixels that did not need fixing were left as they were.
Versions raised so players get the new files: sprites 3, victory 2, loss 2, alternate outfit 2, `drifa-cadence` 2, cache v87.

## Not tested
A real phone. The four duos named `cadence-*` had no clear leftovers and were left alone.

## Next step
Patrick's yes to merge.
