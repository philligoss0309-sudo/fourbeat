# Sprite cleanup: Cadence, the losing poses and the older duos

- Model and branch: Claude, `claude/cadence-cleanup`
- Started from `dev` at commit: a278b61
- Status: merged into `dev`
- Files this touches: 245 pictures in `public/dancers/`; `characters.ts`, `v14.ts`, `local/split.ts`, `online/view.ts`, `sw.js`, `index.html`, tests that pin versions

## What changed
Patrick asked for Cadence first, then for more sprites.
- Cadence (78 frames: 35 solo, 3 victory, 5 loss, 20 alternate outfit, 15 `drifa-cadence`): white background left in closed gaps and
  beside her hair is now transparent. Two frames had lost a white sock band; it is filled in.
- Losing poses (23 frames of Neon, Ginger, Cherry and Sage): same leftovers, plus holes where the first cut-out had removed white
  that belonged to the art. Neon's teeth (loss 1 and 6) and blank shocked eyes (loss 2) and Ginger's teeth (loss 2 and 6) are white
  again. A stray scrap under Neon's boot (loss 2) is gone.
- Nine older duos (144 frames, every pair without Drífa except `neon-ginger`): the green screen's colour is out of the outlines,
  and white left in Neon's skirt strap and hair loops is gone.
- The other solo, victory and alternate frames, `neon-ginger` and the other Drífa duos were checked and left alone.

Poses and canvas sizes are unchanged. Versions raised: Cadence sprites 3, victory 2, alternate outfit 2; the ten changed duos 2;
losing poses now share `LOSS_VERSION` for local and online versus; cache v87.

## Not tested
A real phone. Cherry's faint puff of breath in loss 2 was mostly lost in the original cut-out and still is.

## Next step
Patrick's yes to merge.
