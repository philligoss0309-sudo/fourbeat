# Fourbeat

A four-lane rhythm game. Play along with a YouTube or YouTube Music playlist, or start immediately on a built-in synth track.

```bash
npm install
npm test
npm run dev
```

The dev server listens on port 5173. `npm run build` typechecks and writes `dist/`. Asset URLs are relative, so the same build opens at the site root or at `/fourbeat/` on GitHub Pages. The YouTube player origin is the page host (`window.location.origin`).

Pushing `main` runs `.github/workflows/pages.yml`, which publishes `dist/` to GitHub Pages. In the repo settings, set Pages to deploy from GitHub Actions. The project site is https://philligoss0309-sudo.github.io/fourbeat/.

Instant Play includes Arcade Afterglow (135 BPM, Neon), Peach Fuzz Rally (128 BPM, Ginger), and Zero-G Ginga (168 BPM, Sage). YouTube mode opens on the DoNoHarm playlist and accepts any public video or playlist link. Tap tempo, the BPM slider, and the sync offset line the chart up with the player clock.
