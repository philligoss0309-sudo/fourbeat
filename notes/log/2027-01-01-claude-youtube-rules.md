# YouTube player rebuilt, SoundCloud removed

- Model and branch: Claude, `claude/youtube-rules`
- Started from `dev` at commit: a33e242, with `claude/menu-cleanup` (pull request 51, afc6259) merged in, because both rewrite the menu
- Status: merged, pull request 53
- Files this touches: `index.html`, `public/privacy.html`, `public/sw.js`, `src/main.ts`, `src/style.css`, `src/songs/`, `src/app/backup.ts`, `src/menu/`, `src/versions/v11.ts`, `src/versions/v13_1.ts`

Patrick chose on 2026-12-31 (16:56 Pacific) to remove SoundCloud and rebuild the YouTube player.

## What changed
- **Player size:** at least 200 pixels tall everywhere, 480 by 270 where there is room. In a song it was 101 to 118 tall, or 44 in compact play. On a phone held sideways the video is on the left and the lanes on the right.
- **Nothing over the player:** the invisible shield is gone, so YouTube's own buttons work during a song. Effects that draw across the whole window get a hole where the player is (`--yt-hole`), and messages moved off it. A screen that covers the player, such as pause, Options or results, puts it away.
- **No playing out of sight:** `watchYoutube` in `src/main.ts` pauses the video when less than half of it can be seen, and when the page is hidden. If a song is on, the song pauses too.
- **Keys:** a tap on the video moves the keyboard into it, so the game takes the keys back during a song. The shield used to do this.
- **Agreement first:** nothing loads from YouTube until the player presses "Agree and load YouTube". It is asked once on each device (`fourbeat-yt-agreed-v1`, left out of backups). YouTube's terms, the privacy page and Google's policy stay linked under the player.
- **Privacy page:** `public/privacy.html`, linked there and in Menu. Change it whenever what the game stores or sends changes.
- **Video titles are no longer saved.** Ones saved earlier are dropped on load. A favorite saved without a label is called "Playlist 1" or "Video 1", not the video's title.
- **SoundCloud is gone:** its button, player, links, per-song saves and styles, and the tempo lookup by ISRC, which only SoundCloud used. Anyone whose last source was SoundCloud opens on Instant Play. A SoundCloud link pasted into the YouTube box gets a short explanation. SoundCloud saves already on a device are left alone but no longer used or backed up. Older backups that hold them still load.
- **No default playlist** (Patrick, 2026-12-31, 17:18 Pacific: open on a soundtrack song, so the effects that follow the music can work). The YouTube box starts empty and the game opens on Hyperdrive Neon, or on the soundtrack song picked last. Old saves hold the default playlist whether or not anyone chose it, so it is dropped unless it is among the favorites. Other saved links still open as before (`openingSource` in `src/songs/youtube-view.ts`).

## Tests removed or changed
- Removed with the feature: `src/songs/soundcloud.test.ts`, the SoundCloud groups in `v13_1.test.ts` and `v14_1.test.ts`, and the ISRC-first test in `bpm-panel.test.ts`.
- Changed: the saved-title check in `v11.test.ts` now checks that titles are dropped, `callouts.test.ts` checks YouTube's resume line in place of SoundCloud's, and `bpm-panel.test.ts` uses a YouTube song.
- Changed for the default playlist: `chart.test.ts` and `v64-visuals.test.ts` use a plain link and label in place of it.
- Added: `src/songs/youtube-view.test.ts`, and an old backup with SoundCloud saves in `backup.test.ts`.

## Measured
- `npm run audit` 0 errors and 0 warnings, 741 of 741 tests pass, and the build passes.
- Chromium with the stand-in player at 1280x800, 1920x1080, 1366x640, 390x844 and 844x390. Pixels inside the player were compared while the menu cleared and a song ran: nothing drew over it. Full-window effect layers painted solid green left the player clear.
- Player size in a song: 356x200 at 1280x800 and 1366x640, 480x270 at 1920x1080, 360x203 at 390x844, 342x200 at 844x390, 330x200 at 360x640, never under 200 tall.
- Lane height in a song, before and after: 363 and 346 at 1280x800, 434 and 377 at 390x844, 301 and 242 at 375x667, 278 and 215 at 360x640, 7 and 227 at 844x390.

## Not tested
- Real YouTube playback, including ads, and any real phone or Safari: YouTube is blocked where this was built, so a stand-in player was used. Try one playlist on an iPhone and one on a computer before release.

## Next step, if someone else picks this up
- Merge pull request 51 first, then this one. Pull request 49 raises the cache number too, so whichever goes last takes the next one.
