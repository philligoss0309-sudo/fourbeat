# Menu transitions

- Model and branch: Claude, `claude/menu-cuts`
- Started from `dev` at commit: 0bac641 (Lite mode, pull request 39)
- Status: merged into `dev` (pull request 41)
- Files this touches: `src/menu/cuts.ts`, `src/menu/cuts.css`, `src/menu/cuts.test.ts`, `src/main.ts` (one import, one block at the end), `public/sw.js` (cache v100)

## What changed

- Patrick picked "Slash" from three moving mock-ups on 2026-12-31. The other two are in this branch's first commit.
- Two blades of lane colour meet on a diagonal, the page changes while they cover it, and they part on the new page.
- Tour, Battle, Online versus, Local versus and Your songs get the dancer and a word. The way back is shorter and has neither. Results back to the menu uses it too.
- Sheets, Options, Unlocks and pause open at once, with four bars of lane colour running ahead of them.
- A tap or key finishes a cut at once. Keys pressed under the cover don't reach the page nobody can see yet.
- Lite mode, Calm Background, Focus Mode and reduced motion get a 0.14 s fade and no wait.
- Each of the six looks has its own surface. Play and How to Play keep the drop they had.
- It sits between the game's buttons and what they do: `ROUTES` lists the buttons. A new page needs a line there, and in `PAGES`.

## Measured

- Going in takes about 0.7 s (the page changes after 0.2 s), going back about 0.5 s, a tap at 0.06 s ends it by 0.2 s.
- Drawing calls take under 0.5 ms of script a frame. The canvas is hidden, and gives its memory back, between cuts.
- Every look and dancer covers the whole screen at the middle and is clear at the end, on phone and desktop sizes.

## Not tested

- Real phones, Safari, Firefox, a real controller (its double press was imitated), sound by ear.
