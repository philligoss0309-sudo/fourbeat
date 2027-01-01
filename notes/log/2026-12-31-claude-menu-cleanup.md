# Menu cleanup

- Model and branch: Claude, `claude/menu-cleanup`
- Started from `dev` at commit: c67fd60
- Status: merged, pull request 51
- Files this touches: `index.html`, `src/main.ts`, `src/style.css`, `src/menu/`, `src/tour/view.ts`, `src/tour/tour.css`, `src/scores/`, `src/player-charts/view.ts`, `src/app/backup-panel.ts`, `src/battle/mode.ts`, `src/local/split.ts`

## What changed
Patrick asked for cleaner, more condensed menus, and picked "Build all of it" from mock-ups. No setting, reward or feature was removed.
- **Main menu:** three groups instead of one long list, 11 buttons instead of 13. The three versus modes sit behind Versus. Looks is the first tab in Options.
- **Options:** tabs for Look, Notes, Sound, Controls and Practice. On and off settings are switches.
- **Unlocks:** tabs for Outfits, Skins, Frames, Titles and Stories. Stories show one dancer at a time. It opens on the tab with something new.
- **Pause:** practice tools fold away. Hit feel is only in Options, under Controls.
- **Results:** the timing chart, ghost and grade scale fold away on phones, so Retry and Next Track stay in view. A computer shows them all.
- **Tour on phones:** smaller dancer cards on short screens, so Start tour is on the first screen.
- **Names:** "Options" and "Back to menu" are the same words everywhere.
- `src/menu/tabs.ts` runs the tabs and folds. The arrow keys, Home and End move between tabs, and a controller can pick them.
- Cache name is v107, because pull request 49 uses v106.

## Measured
Chromium at 390x664 (iPhone 14 with Safari's bars), height of the content against the height of the card:

| Screen | Before | After |
|---|---|---|
| Main menu | 1003 / 577 | 577 / 577 |
| Options | 4874 / 482 | 939 / 472 at most, in Notes |
| Unlocks | 4880 / 461 | 684 / 472 at most, in Stories |
| Pause | 711 / 628 | 426 / 426 |
| Results | Retry and Next cut off | 588 / 588 |
| Tour | 1032 / 664, Start below | 801 / 664, Start in view |

Looked at in all six looks at 390x664, and in Stage at 390x844, 844x390 and 1440x900. Settings survive a reload.

## Not tested
A real phone, Safari, Firefox, a real controller (a simulated one works), a live online match.

## Next step, if someone else picks this up
Patrick plays it on an iPhone 14 from the test site.
