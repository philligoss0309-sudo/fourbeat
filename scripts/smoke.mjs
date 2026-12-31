import { chromium } from 'playwright';

const base = process.env.APP_URL ?? 'http://127.0.0.1:4173';
const shots = process.env.SHOT_DIR ?? '/tmp/fourbeat-shots';
const consoleErrors = [];
const pageErrors = [];

function allow(text) {
  return /youtube|youtu\.be|ytimg|googlevideo|doubleclick|googleads|fonts\.googleapis|fonts\.gstatic|favicon|net::ERR|Failed to load resource/i.test(
    text,
  );
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});

const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await desktop.addInitScript(() => localStorage.setItem('fourbeat-timing-setup-v1', '1')); // past the first-song timing card
const page = await desktop.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => {
  pageErrors.push(String(error?.stack || error));
});

await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('h1');
const title = await page.locator('h1').innerText();
if (!/fourbeat/i.test(title)) throw new Error(`Unexpected title: ${title}`);
await page.screenshot({ path: `${shots}/menu-desktop.png` });

await page.click('#sm-play');
await page.waitForFunction(() => window.__fourbeat.status === 'playing' && window.__fourbeat.noteCount > 20);
await page.waitForFunction(() => window.__fourbeat.songTime > 0.1); // the countdown runs first

const started = await page.evaluate(() => ({ time: window.__fourbeat.songTime, audio: window.__fourbeat.audio }));
await page.waitForTimeout(900);
const moved = await page.evaluate(() => ({ time: window.__fourbeat.songTime, audio: window.__fourbeat.audio }));
if (moved.time < started.time + 0.4) {
  throw new Error(`Synth clock did not advance (${started.time} -> ${moved.time}, audio ${moved.audio})`);
}

await page.waitForTimeout(2200);
const afterMisses = await page.evaluate(() => window.__fourbeat.score);
if (afterMisses.miss < 1) throw new Error(`Expected auto-misses, got ${JSON.stringify(afterMisses)}`);

const hit = await page.evaluate(async () => {
  const fb = window.__fourbeat;
  const keys = ['d', 'f', 'j', 'k'];
  // Swipes, slams and glides aren't played by a press, so a few notes may pass before one counts.
  for (let i = 0; i < 12; i++) {
    const note = fb.nextNote();
    if (!note) return { ok: false, reason: 'no-note', score: fb.score };
    while (fb.chartTime < note.time - 0.005 && fb.status === 'playing') await new Promise((resolve) => setTimeout(resolve, 4));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: keys[note.lane], bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: keys[note.lane], bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    const score = fb.score;
    if (score.perfect + score.great + score.good > 0) return { ok: true, tries: i + 1, lane: note.lane, score };
  }
  return { ok: false, reason: 'no-hit', score: fb.score };
});
if (!hit.ok || hit.score.perfect + hit.score.great + hit.score.good < 1) {
  throw new Error(`Timed hit failed: ${JSON.stringify(hit)}`);
}

await page.keyboard.down('KeyD');
await page.keyboard.down('KeyK');
await page.waitForTimeout(40);
const pressed = await page.evaluate(() => window.__fourbeat.pressed);
await page.keyboard.up('KeyD');
await page.keyboard.up('KeyK');
if (!pressed[0] || !pressed[3]) throw new Error(`Keyboard lanes not held: ${pressed.join(',')}`);

await page.screenshot({ path: `${shots}/instant-play.png` });
await page.click('#pause-btn');
await page.click('#pause-quit');
await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'menu');

await page.getByRole('button', { name: 'YouTube' }).filter({ visible: true }).first().click();
await page.waitForFunction(() => document.getElementById('app').dataset.mode === 'youtube');
const url = await page.locator('#yt-url').inputValue();
if (!url.includes('PLHr-R-505ZIs')) throw new Error(`Default playlist missing: ${url}`);

const ytState = await page.waitForFunction(
  () => {
    const frame = document.querySelector('#yt-card iframe, #yt-player iframe');
    const error = document.getElementById('yt-error');
    const message = error && !error.hidden ? error.textContent.trim() : '';
    if (frame) return { kind: 'iframe' };
    if (message) return { kind: 'error', message };
    return null;
  },
  { timeout: 20000 },
);
const yt = await ytState.jsonValue();
if (yt.kind === 'error' && !/Instant Play/i.test(yt.message)) {
  throw new Error(`YouTube error was not actionable: ${yt.message}`);
}
await page.click('#tap-tempo');
await page.waitForTimeout(480);
await page.click('#tap-tempo');
await page.waitForTimeout(480);
await page.click('#tap-tempo');
await page.waitForTimeout(480);
await page.click('#tap-tempo');
await page.waitForTimeout(200);
const tapped = Number(await page.locator('#bpm-slider').inputValue());
if (tapped < 90 || tapped > 160) throw new Error(`Tap tempo out of range: ${tapped}`);
await page.click('.preset[data-bpm="145"]');
const preset = await page.locator('#bpm-slider').inputValue();
if (preset !== '145') throw new Error(`BPM preset failed: ${preset}`);
await page.locator('#offset').fill('40');
const offsetText = await page.locator('#offset-readout').innerText();
if (!offsetText.includes('40') || !/earlier/i.test(offsetText)) throw new Error(`Offset label wrong: ${offsetText}`);
await page.screenshot({ path: `${shots}/youtube-mode.png` });

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
await mobile.addInitScript(() => localStorage.setItem('fourbeat-timing-setup-v1', '1')); // past the first-song timing card
const phone = await mobile.newPage();
phone.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));
await phone.goto(base, { waitUntil: 'domcontentloaded' });
await phone.waitForSelector('#sm-play');
await phone.click('#sm-play');
await phone.waitForFunction(() => window.__fourbeat.status === 'playing' && window.__fourbeat.songTime > 0.1);
await phone.waitForTimeout(700);
const layout = await phone.evaluate(() => {
  const pads = document.getElementById('pads').getBoundingClientRect();
  const canvas = document.getElementById('game').getBoundingClientRect();
  const body = getComputedStyle(document.body);
  return {
    padBottom: pads.bottom,
    padTop: pads.top,
    canvasTop: canvas.top,
    canvasHeight: canvas.height,
    innerHeight: window.innerHeight,
    scrollY: window.scrollY,
    overflow: body.overflow,
    touchAction: getComputedStyle(document.documentElement).touchAction,
  };
});
if (layout.scrollY !== 0) throw new Error(`Page scrolled: ${layout.scrollY}`);
if (layout.overflow !== 'hidden') throw new Error(`Body overflow is ${layout.overflow}`);
if (layout.canvasHeight < 180) throw new Error(`Canvas too short: ${layout.canvasHeight}`);
if (layout.padBottom > layout.innerHeight + 2) throw new Error(`Pads clipped: ${JSON.stringify(layout)}`);
if (layout.padTop < layout.canvasTop + 40) throw new Error(`Pads overlap the highway: ${JSON.stringify(layout)}`);

const pad = phone.locator('.pad').nth(1);
const box = await pad.boundingBox();
if (!box) throw new Error('Missing touch pad');
await phone.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
await phone.screenshot({ path: `${shots}/instant-play-phone.png` });

const badPages = pageErrors.filter((error) => !allow(error));
const badConsole = consoleErrors.filter((error) => !allow(error));
if (badPages.length || badConsole.length) {
  throw new Error(`Console failures\n${[...badPages, ...badConsole].join('\n')}`);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      hit,
      misses: afterMisses.miss,
      youtube: yt,
      tapped,
      layout,
    },
    null,
    2,
  ),
);

await browser.close();
