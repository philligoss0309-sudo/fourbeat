import { chromium } from 'playwright';

const base = process.env.APP_URL ?? 'http://127.0.0.1:4173';
const shot = process.env.ANDROID_SHOT ?? '/opt/cursor/artifacts/screenshot_android-pwa.png';
const androidUserAgent =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.135 Mobile Safari/537.36';

const consoleErrors = [];
const pageErrors = [];

function allow(text) {
  return /youtube|youtu\.be|ytimg|googlevideo|doubleclick|googleads|fonts\.googleapis|fonts\.gstatic|favicon|net::ERR|Failed to load resource|web-share|No available adapters/i.test(
    text,
  );
}

function overlaps(a, b) {
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});

const context = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2.625,
  isMobile: true,
  hasTouch: true,
  userAgent: androidUserAgent,
  permissions: ['clipboard-read', 'clipboard-write'],
});

await context.addInitScript(() => localStorage.setItem('fourbeat-timing-setup-v1', '1')); // past the first-song timing card
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));

await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#sm-play');

const chrome = await page.evaluate(async () => {
  const html = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  const app = getComputedStyle(document.getElementById('app'));
  const field = document.getElementById('yt-url');
  const manifestRes = await fetch(new URL('./manifest.webmanifest', document.baseURI));
  const manifestText = await manifestRes.text();
  let manifest = null;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    manifest = null;
  }
  const sheets = [];
  for (const pose of ['dismal', 'neutral', 'high', 'peak']) {
    const res = await fetch(new URL(`./dancers/dancer-${pose}-1.png`, document.baseURI));
    sheets.push({ pose, status: res.status, type: res.headers.get('content-type') || '' });
  }
  return {
    overscroll: [html.overscrollBehavior, body.overscrollBehavior, app.overscrollBehavior],
    touchHtml: html.touchAction,
    touchBody: body.touchAction,
    fieldSelect: field ? getComputedStyle(field).userSelect : '',
    manifestStatus: manifestRes.status,
    manifestType: manifestRes.headers.get('content-type') || '',
    manifest,
    sheets,
    scale: window.visualViewport ? window.visualViewport.scale : 1,
  };
});

if (chrome.overscroll.some((value) => value !== 'none')) {
  throw new Error(`overscroll-behavior ${JSON.stringify(chrome.overscroll)}`);
}
if (chrome.touchHtml !== 'manipulation' || chrome.touchBody !== 'manipulation') {
  throw new Error(`touch-action ${chrome.touchHtml}/${chrome.touchBody}`);
}
if (chrome.fieldSelect !== 'text') throw new Error(`YouTube field user-select is ${chrome.fieldSelect}`);
if (chrome.manifestStatus !== 200 || !chrome.manifest) {
  throw new Error(`manifest ${chrome.manifestStatus} ${chrome.manifestType}`);
}
if (chrome.manifest.id !== './' || chrome.manifest.start_url !== './' || chrome.manifest.scope !== './') {
  throw new Error(`manifest paths ${JSON.stringify(chrome.manifest)}`);
}
if (chrome.manifest.display !== 'standalone' || chrome.manifest.orientation !== 'portrait') {
  throw new Error(`manifest display ${JSON.stringify(chrome.manifest)}`);
}
if (chrome.manifest.theme_color !== '#07060f' || chrome.manifest.background_color !== '#07060f') {
  throw new Error(`manifest colors ${JSON.stringify(chrome.manifest)}`);
}
if (chrome.sheets.some((sheet) => sheet.status !== 200 || !String(sheet.type).includes('png'))) {
  throw new Error(`dancer sheets ${JSON.stringify(chrome.sheets)}`);
}
if (Math.abs(chrome.scale - 1) > 0.01) throw new Error(`visualViewport.scale ${chrome.scale}`);

const installHidden = await page.locator('#install-btn').isHidden();
if (installHidden) {
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt');
    event.prompt = async () => {};
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(event);
  });
}
await page.locator('#sm-menu').tap(); // Install and Share are tiles in the menu
await page.waitForSelector('.sm-tile[data-act="install"]', { state: 'visible' });
await page.waitForSelector('.sm-tile[data-act="share"]', { state: 'visible' });

async function screenLayout(label) {
  const layout = await page.evaluate(() => {
    const box = (selector) => {
      const node = document.querySelector(selector);
      if (!node || node.hidden || getComputedStyle(node).display === 'none') return null;
      const rect = node.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
    };
    return {
      install: box('.sm-tile[data-act="install"]'),
      share: box('.sm-tile[data-act="share"]'),
      stage: box('#stage'),
      pads: box('#pads'),
      play: box('#sm-play'),
      pause: box('#pause-btn'),
      quit: box('#quit-btn'),
      hud: box('#hud'),
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      screen: document.getElementById('app').dataset.screen,
    };
  });
  if (layout.screen === 'menu') {
    if (!layout.install || !layout.share) throw new Error(`${label}: Install/Share missing ${JSON.stringify(layout)}`);
    if (layout.install.width < 28 || layout.share.width < 28 || layout.install.height < 24 || layout.share.height < 24) {
      throw new Error(`${label}: Install/Share too small ${JSON.stringify(layout)}`);
    }
    if (overlaps(layout.install, layout.share)) throw new Error(`${label}: Install overlaps Share`);
    if (layout.install.right > layout.innerWidth + 1 || layout.share.right > layout.innerWidth + 1) {
      throw new Error(`${label}: Install/Share clipped ${JSON.stringify(layout)}`);
    }
  }
  if (layout.screen === 'play') {
    if (!layout.pause || !layout.pads || !layout.stage) throw new Error(`${label}: play controls missing ${JSON.stringify(layout)}`);
    if (overlaps(layout.pause, layout.pads)) throw new Error(`${label}: Pause overlaps the pads`);
    const spill = await page.evaluate(() => {
      const hud = document.getElementById('hud').getBoundingClientRect();
      return [...document.querySelectorAll('#hud b, #hud span')].some((node) => {
        const rect = node.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return false;
        return rect.right > hud.right + 1 || rect.left < hud.left - 1 || node.scrollWidth > node.clientWidth + 1;
      });
    });
    if (spill) throw new Error(`${label}: HUD text spills out of the HUD`);
  }
  return layout;
}

const menuLayout = await screenLayout('menu');

await page.evaluate(() => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});
await page.locator('.sm-tile[data-act="share"]').tap();
await page.waitForFunction(() => {
  const toast = document.getElementById('toast');
  return toast && !toast.hidden && /link copied/i.test(toast.textContent || '');
});
const copied = await page.evaluate(async () => {
  try {
    return await navigator.clipboard.readText();
  } catch (error) {
    return String(error?.message || error);
  }
});
const expectedUrl = await page.evaluate(() => `${location.origin}${location.pathname}`);
if (copied !== expectedUrl) throw new Error(`Share clipboard ${copied} !== ${expectedUrl}`);

if (await page.locator('#sm-sheet-close').isVisible()) await page.locator('#sm-sheet-close').tap();
await page.waitForTimeout(400);
const play = await page.locator('#sm-play').boundingBox();
if (!play) throw new Error('Play button missing');
await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
await page.waitForFunction(() => window.__fourbeat.status === 'playing' && window.__fourbeat.noteCount > 20);
await page.waitForFunction(() => window.__fourbeat.songTime > 0.1); // the countdown runs first

const started = await page.evaluate(() => ({ time: window.__fourbeat.songTime, audio: window.__fourbeat.audio }));
await page.waitForTimeout(900);
const moved = await page.evaluate(() => ({ time: window.__fourbeat.songTime, audio: window.__fourbeat.audio }));
if (started.audio === 'none' || moved.audio !== 'running') {
  throw new Error(`Web Audio did not start (${started.audio} -> ${moved.audio})`);
}
if (moved.time < started.time + 0.35) {
  throw new Error(`song clock did not advance (${started.time} -> ${moved.time})`);
}

const playLayout = await screenLayout('play');
if (playLayout.stage && playLayout.stage.height < 180) {
  throw new Error(`stage too short ${JSON.stringify(playLayout)}`);
}

await page.waitForFunction(() => document.getElementById('toast')?.hidden !== false);
await page.waitForTimeout(400);
await page.screenshot({ path: shot });

const chord = await page.evaluate(async () => {
  const fb = window.__fourbeat;
  const pads = [...document.querySelectorAll('.pad')];
  const point = (lane, type, id) => {
    const rect = pads[lane].getBoundingClientRect();
    pads[lane].dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: id,
        pointerType: 'touch',
        isPrimary: id === 41,
        clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2,
        buttons: type === 'pointerdown' ? 1 : 0,
      }),
    );
  };
  const deadline = performance.now() + 16000;
  while (performance.now() < deadline) {
    const upcoming = [0, 1, 2, 3].map((lane) => fb.nextNote(lane)).filter(Boolean);
    let pair = null;
    for (let i = 0; i < upcoming.length; i++) {
      for (let j = i + 1; j < upcoming.length; j++) {
        if (Math.abs(upcoming[i].time - upcoming[j].time) < 0.02) pair = [upcoming[i], upcoming[j]];
      }
    }
    if (pair) {
      const target = Math.min(pair[0].time, pair[1].time);
      if (fb.chartTime >= target - 0.015 && fb.chartTime <= target + 0.07) {
        const before = fb.score;
        point(pair[0].lane, 'pointerdown', 41);
        point(pair[1].lane, 'pointerdown', 42);
        const held = fb.pressed.slice();
        point(pair[0].lane, 'pointerup', 41);
        point(pair[1].lane, 'pointerup', 42);
        await new Promise((resolve) => setTimeout(resolve, 40));
        const after = fb.score;
        const hits = after.perfect + after.great + after.good - (before.perfect + before.great + before.good);
        return { ok: hits >= 2 && after.score > before.score, hits, held, lanes: pair.map((note) => note.lane), score: after.score };
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
  return { ok: false, reason: 'no-chord' };
});
if (!chord.ok || !chord.held?.[chord.lanes[0]] || !chord.held?.[chord.lanes[1]]) {
  throw new Error(`two-lane chord did not score ${JSON.stringify(chord)}`);
}

const scale = await page.evaluate(() => (window.visualViewport ? window.visualViewport.scale : 1));
if (Math.abs(scale - 1) > 0.01) throw new Error(`visualViewport.scale ${scale}`);

const badPages = pageErrors.filter((error) => !allow(error));
const badConsole = consoleErrors.filter((error) => !allow(error));
if (badPages.length || badConsole.length) {
  throw new Error(`Console failures\n${[...badPages, ...badConsole].join('\n')}`);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      menuLayout,
      playLayout,
      audio: moved.audio,
      songTime: Math.round(moved.time * 1000) / 1000,
      chord,
      copied,
      scale,
    },
    null,
    2,
  ),
);

await browser.close();
