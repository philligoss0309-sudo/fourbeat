// Plays the same stretch in each hit feel on desktop and phone sizes, and reports kicks, dips and frame cost.
import { chromium } from 'playwright';
const base = process.env.APP_URL ?? 'http://127.0.0.1:4173', shots = process.env.SHOT_DIR ?? '/tmp/t';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
async function play(size, feel, shake = 'full') {
  const ctx = await browser.newContext(size === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(([feel, shake]) => {
    localStorage.setItem('fourbeat-timing-setup-v1', '1');
    localStorage.setItem('fourbeat-prefs-v1', JSON.stringify({ feel, shake }));
    const real = BiquadFilterNode.prototype;
    window.shelves = [];
    const make = AudioContext.prototype.createBiquadFilter;
    AudioContext.prototype.createBiquadFilter = function () { const n = make.call(this); window.shelves.push(n); return n; };
  }, [feel, shake]);
  await page.goto(base);
  await page.waitForTimeout(1200);
  await page.click('#sm-play');
  await page.waitForFunction(() => window.__fourbeat.status === 'playing' && window.__fourbeat.nextNote()?.time - window.__fourbeat.chartTime < 0.6, null, { timeout: 40000 });
  const seen = await page.evaluate(async () => {
    const fb = window.__fourbeat, keys = ['d', 'f', 'j', 'k'], out = { maxX: 0, maxY: 0, shelf: 0, dts: [] };
    const press = (l) => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { key: keys[l], bubbles: true })); };
    let last = 0, started = performance.now(), dn = 0;
    await new Promise((done) => {
      const tick = (now) => {
        if (last) out.dts.push(now - last);
        last = now;
        const m = /translate\(([-\d.]+)px, ?([-\d.]+)px/.exec(document.getElementById('stage').style.transform);
        if (m) { out.maxX = Math.max(out.maxX, Math.abs(m[1])); out.maxY = Math.max(out.maxY, Math.abs(m[2])); }
        for (const n of window.shelves) if (n.type === 'highshelf') out.shelf = Math.min(out.shelf, n.gain.value);
        const n = fb.nextNote();
        const t = now - started;
        if (n && t < 6000 && fb.chartTime >= n.time - 0.008) { press(n.lane); dn++; }
        if (t > 9000) done(); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    out.score = fb.score; out.pressed = dn; out.dts.sort((a, b) => a - b); out.median = out.dts[out.dts.length >> 1]; delete out.dts;
    return out;
  });
  console.log(size, feel, shake, JSON.stringify(seen), errors.length ? errors : 'no errors');
  await ctx.close();
}
// Two at a time, so the frame times stay honest.
const runs = [['desktop', 'classic'], ['phone', 'classic'], ['desktop', 'snappy'], ['phone', 'snappy'], ['desktop', 'heavy'], ['phone', 'heavy'], ['desktop', 'heavy', 'light'], ['phone', 'heavy', 'off']];
while (runs.length) await Promise.all(runs.splice(0, 2).map((run) => play(...run)));
await browser.close();
