import { chromium, webkit } from 'playwright';

const base = process.env.APP_URL ?? 'http://127.0.0.1:4173';
const shots = process.env.SHOT_DIR ?? '/tmp/fourbeat-shots';
const iosUserAgent =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

function allow(text) {
  return /youtube|youtu\.be|ytimg|googlevideo|doubleclick|googleads|fonts\.googleapis|fonts\.gstatic|favicon|net::ERR|Failed to load resource|web-share|No available adapters/i.test(
    text,
  );
}

async function launchAll() {
  const browsers = [];
  try {
    browsers.push({ engine: 'webkit', browser: await webkit.launch({ headless: true }) });
  } catch (error) {
    browsers.push({ engine: 'webkit', error: String(error?.message || error).split('\n')[0] });
  }
  browsers.push({
    engine: 'chromium-iphone-safari',
    browser: await chromium.launch({ channel: 'chrome', headless: true }),
  });
  return browsers;
}

async function run(engine, browser) {
  const consoleErrors = [];
  const pageErrors = [];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: iosUserAgent,
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#play-btn');

  const chrome = await page.evaluate(async () => {
    const app = document.getElementById('app');
    const pad = document.querySelector('.pad');
    const href = [...document.styleSheets].map((sheet) => sheet.href).find((value) => value && value.includes('.css'));
    const css = href ? await (await fetch(href)).text() : '';
    return {
      appHeight: app.getBoundingClientRect().height,
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      overflow: getComputedStyle(document.body).overflow,
      touchAction: getComputedStyle(document.documentElement).touchAction,
      padTouch: getComputedStyle(pad).touchAction,
      hasDvh: css.includes('100dvh'),
      hasSafeTop: css.includes('safe-area-inset-top'),
      hasSafeBottom: css.includes('safe-area-inset-bottom'),
      hasCallout: css.includes('-webkit-touch-callout'),
    };
  });
  if (Math.abs(chrome.appHeight - chrome.innerHeight) > 2) throw new Error(`${engine}: app is not 100dvh`);
  if (chrome.scrollY !== 0 || chrome.overflow !== 'hidden') throw new Error(`${engine}: page can scroll`);
  if (chrome.touchAction !== 'none' || chrome.padTouch !== 'none') throw new Error(`${engine}: touch-action is not none`);
  if (!chrome.hasDvh || !chrome.hasSafeTop || !chrome.hasSafeBottom || !chrome.hasCallout) {
    throw new Error(`${engine}: missing iPhone layout CSS`);
  }

  const play = await page.locator('#play-btn').boundingBox();
  if (!play) throw new Error(`${engine}: play button missing`);
  await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
  await page.waitForFunction(() => window.__fourbeat.status === 'playing' && window.__fourbeat.noteCount > 20);
  const started = await page.evaluate(() => ({ time: window.__fourbeat.songTime, audio: window.__fourbeat.audio }));
  await page.waitForTimeout(900);
  const moved = await page.evaluate(() => ({ time: window.__fourbeat.songTime, audio: window.__fourbeat.audio }));
  if (started.audio === 'none' || moved.audio === 'none') {
    throw new Error(`${engine}: first tap did not create AudioContext`);
  }

  const requireAudio = engine !== 'webkit';
  let hit = null;
  if (requireAudio) {
    if (moved.audio !== 'running') throw new Error(`${engine}: AudioContext stayed ${moved.audio}`);
    if (moved.time < started.time + 0.35) {
      throw new Error(`${engine}: synth clock did not advance (${started.time} -> ${moved.time})`);
    }
  }

  const multi = await page.evaluate(() => {
    const pads = [...document.querySelectorAll('.pad')];
    const point = (pad, type, id) => {
      const rect = pad.getBoundingClientRect();
      pad.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: id,
          pointerType: 'touch',
          isPrimary: id === 21,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          buttons: type === 'pointerdown' ? 1 : 0,
        }),
      );
    };
    point(pads[0], 'pointerdown', 21);
    point(pads[3], 'pointerdown', 22);
    const both = window.__fourbeat.pressed.slice();
    point(pads[0], 'pointerup', 21);
    const one = window.__fourbeat.pressed.slice();
    point(pads[3], 'pointerup', 22);
    const none = window.__fourbeat.pressed.slice();
    return { both, one, none };
  });
  if (!multi.both[0] || !multi.both[3] || multi.both[1] || multi.both[2]) {
    throw new Error(`${engine}: multi-touch did not hold lanes 0 and 3`);
  }
  if (multi.one[0] || !multi.one[3]) throw new Error(`${engine}: releasing one finger cleared the other`);
  if (multi.none.some(Boolean)) throw new Error(`${engine}: pads stayed down`);

  if (requireAudio) {
    hit = await page.evaluate(async () => {
      const fb = window.__fourbeat;
      const note = fb.nextNote();
      if (!note) return { ok: false, reason: 'no-note', score: fb.score };
      const delay = Math.max(0, (note.time - fb.chartTime) * 1000 - 25);
      await new Promise((resolve) => setTimeout(resolve, delay));
      const pad = document.querySelectorAll('.pad')[note.lane];
      const rect = pad.getBoundingClientRect();
      const event = (type) =>
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 30,
          pointerType: 'touch',
          isPrimary: true,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
          buttons: type === 'pointerdown' ? 1 : 0,
        });
      pad.dispatchEvent(event('pointerdown'));
      pad.dispatchEvent(event('pointerup'));
      await new Promise((resolve) => setTimeout(resolve, 40));
      const score = fb.score;
      return { ok: true, lane: note.lane, score: score.score, hits: score.perfect + score.great + score.good };
    });
    if (!hit.ok || hit.hits < 1 || hit.score < 1) throw new Error(`${engine}: touch hit did not score ${JSON.stringify(hit)}`);
    await page.screenshot({ path: `${shots}/iphone-instant.png` });
  }

  const quit = await page.locator('#quit-btn').boundingBox();
  await page.touchscreen.tap(quit.x + quit.width / 2, quit.y + quit.height / 2);
  await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'menu');
  const mode = await page.locator('#mode-yt').boundingBox();
  await page.touchscreen.tap(mode.x + mode.width / 2, mode.y + mode.height / 2);
  await page.waitForFunction(() => document.getElementById('app').dataset.mode === 'youtube');
  const yt = await page.waitForFunction(
    () => {
      const frame = document.querySelector('#yt-card iframe');
      if (!frame?.src?.includes('youtube.com')) return null;
      const src = frame.src;
      return {
        playsinline: /(?:\?|&)playsinline=1(?:&|$)/.test(src),
        enablejsapi: /(?:\?|&)enablejsapi=1(?:&|$)/.test(src),
        origin: src.includes('origin='),
        playlist: src.includes('PLHr-R-505ZIs'),
      };
    },
    { timeout: 20000 },
  );
  const youtube = await yt.jsonValue();
  if (!youtube.playsinline || !youtube.enablejsapi || !youtube.origin || !youtube.playlist) {
    throw new Error(`${engine}: YouTube iframe missing inline params ${JSON.stringify(youtube)}`);
  }
  if (engine !== 'webkit') await page.screenshot({ path: `${shots}/iphone-youtube.png` });

  const badPages = pageErrors.filter((error) => !allow(error));
  const badConsole = consoleErrors.filter((error) => !allow(error));
  if (badPages.length || badConsole.length) {
    throw new Error(`${engine}: console failures\n${[...badPages, ...badConsole].join('\n')}`);
  }

  await context.close();
  return {
    engine,
    audio: moved.audio,
    songAdvanced: moved.time > started.time + 0.35,
    songTime: Math.round(moved.time * 1000) / 1000,
    multi: { both: multi.both, one: multi.one },
    hit,
    youtube,
    layout: chrome,
    consoleErrors: consoleErrors.length,
    pageErrors: pageErrors.length,
  };
}

const launched = await launchAll();
const results = [];
const failures = [];
for (const item of launched) {
  if (!item.browser) {
    failures.push(`${item.engine}: ${item.error}`);
    continue;
  }
  try {
    results.push(await run(item.engine, item.browser));
  } catch (error) {
    failures.push(String(error?.message || error));
  } finally {
    await item.browser.close();
  }
}

console.log(JSON.stringify({ ok: failures.length === 0, results, failures }, null, 2));
if (failures.length) process.exit(1);
