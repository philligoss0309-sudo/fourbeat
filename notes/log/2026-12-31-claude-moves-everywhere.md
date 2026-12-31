# Swipes, Slams and Glides in Tour and versus

- Model and branch: Claude, `claude/moves-everywhere`
- Started from `dev` at commit: 99eb04d. Includes `dev` up to bbd9943 and the relay commit 79a4904 from `claude/online-battle`.
- Status: merged into `dev` (pull request 34)
- Files this touches: `src/main.ts`, `src/rules/swipes.ts`, `src/rules/moves.ts`, `src/tour/rules.ts`, `src/tour/fight.ts`, `src/local/split.ts`, `src/effects/`, `src/online/controller.ts`, `src/online/view.ts`, `src/online/phone.ts`, `scripts/tour-sim.ts`

## What changed

- Tour, same-screen versus and online versus use the same moves as single player. The Swipe Notes setting turns them off.
- Tour: a move heals and hurts by the number of notes it replaces. A Slam hits the enemy in any lane. Hot Lane counts Slams. No Tour numbers were changed.
- Same-screen versus: player 1 swipes with Q, W, R and player 2 with U, I, P (E and O also swipe up). A stick push works on a controller.
- Online: everyone in a match must have the same chart. Each game says whether it can play moves, and the server turns them on only if all can. The lobby names who has them off. With the server that is live today, `match.moves` is missing and everyone gets plain notes.
- Slams get the cut-in in Tour and versus, at most once every 12 seconds.
- Mirror flips a finished chart, so it no longer changes which moves you get.
- Cache name v95.

## Measured

- Scripted players, about 10 to 40 seconds each: Tour (phone and keyboard, Normal to Expert), same-screen versus (keys and simulated controllers), online versus (two browsers, local relay). Both online players got identical charts.
- Online with the relay from 99eb04d: plain notes for both. With one player's Swipe Notes off: plain notes for both, and the lobby says why.
- Tour, 200 simulated tours per setting: if moves are missed about 1.5 times as often as notes, most results are within about 10 points of plain charts. It gets easier for weaker players on Hard and Expert, by up to about 20 points.

## Not tested

- Real phones, real controllers, the live server, and Tour played by a person.

## Next step, if someone else picks this up

- `ownContent()` already says this game can play online Battle, because that line came with 79a4904. Merge the rest of `claude/online-battle` before the new relay is deployed.
