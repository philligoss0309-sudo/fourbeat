# The story of Static and the neon signs

- Model and branch: Claude, `claude/tour-story` (on top of `claude/chart-editor`)
- Started from `dev` at commit: 0f684be
- Status: merged into `dev`
- Files this touches: `src/tour/story.ts` (new), `tour/view.ts`, `tour/controller.ts`, `tour/profile.ts`, `tour/tour.css`

## What changed
Patrick asked for a short story that explains the neon signs and Static. Tour has a Story tab with six chapters. They open as the
player restores signals and wins signs, and like the other stories they only open from a tap. The writing is Claude's and
Patrick has not read it yet. In short: the signs burn when a crowd sings back, Static is the echo left in an empty hall, and at the
end it gets a hook on the wall for its own sign. Fights go on after that, because it asked for a round every tour.

The tour save has two new fields, `restored` and `read`. Older saves count each won sign as one restored signal.

## Not tested
A real phone. No voice lines were made for these chapters.
