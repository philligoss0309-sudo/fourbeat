# Fourbeat

A four-lane rhythm game for the browser, on phones and computers.

- **Play the live game:** https://philligoss0309-sudo.github.io/fourbeat/
- **Try the test site** (newest work): https://philligoss0309-sudo.github.io/fourbeat-claude/

## What's in it

- Built-in songs in four difficulties, Chill to Expert, with holds, swipes, slams and glides
- YouTube and SoundCloud links, and your own music files
- Tour, Battle against the computer, local versus and online versus
- A chart editor, a tutorial, six looks, and unlocks for every dancer

## Run it

```bash
npm ci
npm run dev        # http://localhost:5173
npm run audit      # do the documents, art and code agree?
npm test           # unit tests
npm run build      # type check, then write dist/
```

Browser checks need Chrome. Start the built game first with `npm run build && npm run preview`, then:

```bash
node scripts/smoke.mjs
npm run test:iphone    # Safari's engine too, if Playwright's WebKit is installed
npm run test:android
```

Online versus needs a relay. `npm run relay` starts a local one; `worker/` is the live one, on Cloudflare. `npm run dev` in `worker/` also runs the leaderboards, which the plain relay has not.

## Where things are

| Place | What it holds |
|---|---|
| `src/` | The game. `main.ts` starts it, `style.css` is the main stylesheet |
| `src/rules/` | Scoring, timing, input, settings, holds and swipes |
| `src/songs/`, `sound/` | Tracks, charts, YouTube and SoundCloud; music, voices and callouts |
| `src/stage/`, `dancers/`, `menu/` | Drawing and effects (`render.ts`); the cast and duos; menu, tutorial, unlocks |
| `src/tour/`, `battle/`, `online/`, `local/`, `own/`, `player-charts/`, `looks/`, `effects/` | One folder per mode or feature |
| `src/app/` | Install, offline, saves per site, clip recording |
| `src/versions/` | Older modules named by game version. Still in use; put new code in the folders above |
| `public/` | Art, music, voices and the offline worker, `sw.js` |
| `scripts/` | Browser checks, chart tools (`charts/`), the Tour simulator, picture tools |
| `worker/` | The online server: versus rooms and the leaderboards |
| `notes/` | Handoffs, the merge audit, and one log per piece of work |

## Branches

`main` is the live game: a push there publishes it. New work goes into `dev` by pull request.
`GAME_BIBLE.md` says what the game is and lists every version. Read `STUDIO_NOTES.md` and `notes/AGREEMENT.md` before changing anything, and `ART_BIBLE.md` before making art.
