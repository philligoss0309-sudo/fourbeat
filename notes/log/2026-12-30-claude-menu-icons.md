# Smaller frames on the phone menu

- Date: 2026-12-30
- Model and branch: Claude, `claude/menu-icons`
- Files this touches: `src/stage-menu.css`, `src/stage-menu.ts`

Patrick found the menu's icons a little crowded on a phone. In portrait under 900px wide, the dancer, source, song and
Play row frames are drawn smaller, with more air between them. Each button gets a clear border: the canvas draws its frame
inside that border, so what you can press is as big as before. Desktop and sideways phones are unchanged.

## Not tested
A real phone.
