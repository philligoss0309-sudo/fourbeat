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
  await context.addInitScript(() => localStorage.setItem('fourbeat-timing-setup-v1', '1')); // past the first-song timing card
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#sm-play');

  const chrome = await page.evaluate(async () => {
    const app = document.getElementById('app');
    const pad = document.querySelector('.pad');
    const stage = document.getElementById('stage');
    const canvas = document.getElementById('game');
    const href = [...document.styleSheets].map((sheet) => sheet.href).find((value) => value && value.includes('.css'));
    const css = href ? await (await fetch(href)).text() : '';
    return {
      appHeight: app.getBoundingClientRect().height,
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      overflow: getComputedStyle(document.body).overflow,
      touchAction: getComputedStyle(document.documentElement).touchAction,
      padTouch: getComputedStyle(pad).touchAction,
      stageTouch: getComputedStyle(stage).touchAction,
      canvasTouch: getComputedStyle(canvas).touchAction,
      hasDvh: css.includes('100dvh'),
      hasSafeTop: css.includes('safe-area-inset-top'),
      hasSafeBottom: css.includes('safe-area-inset-bottom'),
      hasCallout: css.includes('-webkit-touch-callout'),
      hasManipulation: /touch-action:\s*manipulation/.test(css),
    };
  });
  if (Math.abs(chrome.appHeight - chrome.innerHeight) > 2) throw new Error(`${engine}: app is not 100dvh`);
  if (chrome.scrollY !== 0 || chrome.overflow !== 'hidden') throw new Error(`${engine}: page can scroll`);
  if (chrome.touchAction !== 'manipulation') throw new Error(`${engine}: document touch-action is ${chrome.touchAction}`);
  if (chrome.padTouch !== 'none' || chrome.stageTouch !== 'none' || chrome.canvasTouch !== 'none') {
    throw new Error(`${engine}: play surface touch-action ${chrome.padTouch}/${chrome.stageTouch}/${chrome.canvasTouch}`);
  }
  if (!chrome.hasDvh || !chrome.hasSafeTop || !chrome.hasSafeBottom || !chrome.hasCallout || !chrome.hasManipulation) {
    throw new Error(`${engine}: missing iPhone layout CSS`);
  }

  const shell = await page.evaluate(async () => {
    const manifestLink = document.querySelector('link[rel="manifest"]');
    const icon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!manifestLink || !icon) return { ok: false, reason: 'missing link' };
    const manifestRes = await fetch(manifestLink.href);
    const manifest = await manifestRes.json();
    const iconRes = await fetch(icon.href);
    const icon192 = (manifest.icons || []).find((item) => item.sizes === '192x192');
    const icon512 = (manifest.icons || []).find((item) => String(item.purpose || '').includes('maskable'));
    const mid = icon192 ? await fetch(new URL(icon192.src, manifestLink.href)) : null;
    const big = icon512 ? await fetch(new URL(icon512.src, manifestLink.href)) : null;
    const swRes = await fetch(new URL('sw.js', document.baseURI));
    const poses = ['dismal', 'neutral', 'high', 'peak'];
    const dancers = [];
    for (const pose of poses) {
      const res = await fetch(new URL(`./dancers/dancer-${pose}-1.png`, document.baseURI));
      dancers.push({ status: res.status, type: res.headers.get('content-type') || '' });
    }
    return {
      ok: true,
      manifestStatus: manifestRes.status,
      name: manifest.name,
      short: manifest.short_name,
      display: manifest.display,
      override: manifest.display_override,
      start: manifest.start_url,
      scope: manifest.scope,
      theme: manifest.theme_color,
      background: manifest.background_color,
      iconStatus: iconRes.status,
      mid: mid ? mid.status : 0,
      big: big ? big.status : 0,
      swStatus: swRes.status,
      dancers,
      capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content,
      title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content,
    };
  });
  if (!shell.ok || shell.manifestStatus !== 200 || shell.name !== 'Fourbeat' || shell.short !== 'Fourbeat') {
    throw new Error(`${engine}: manifest ${JSON.stringify(shell)}`);
  }
  if (shell.display !== 'standalone' || shell.start !== './' || shell.scope !== './' || shell.theme !== '#07060f') {
    throw new Error(`${engine}: manifest display ${JSON.stringify(shell)}`);
  }
  if (!Array.isArray(shell.override) || shell.override[0] !== 'fullscreen') {
    throw new Error(`${engine}: display_override ${JSON.stringify(shell.override)}`);
  }
  if (shell.iconStatus !== 200 || shell.mid !== 200 || shell.big !== 200 || shell.swStatus !== 200) {
    throw new Error(`${engine}: pwa assets ${JSON.stringify(shell)}`);
  }
  if (
    !Array.isArray(shell.dancers) ||
    shell.dancers.length !== 4 ||
    shell.dancers.some((item) => item.status !== 200 || !String(item.type).includes('png'))
  ) {
    throw new Error(`${engine}: dancer sprites ${JSON.stringify(shell.dancers)}`);
  }
  if (shell.capable !== 'yes' || shell.title !== 'Fourbeat') {
    throw new Error(`${engine}: apple web app meta ${JSON.stringify(shell)}`);
  }

  const play = await page.locator('#sm-play').boundingBox();
  if (!play) throw new Error(`${engine}: play button missing`);
  await page.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
  await page.waitForFunction(() => window.__fourbeat.status === 'playing' && window.__fourbeat.noteCount > 20);
  await page.waitForFunction(() => window.__fourbeat.songTime > 0.1); // the countdown runs first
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

  const zoom = await page.evaluate(() => {
    const pad = document.querySelector('.pad');
    const field = document.querySelector('#yt-url');
    const fire = (type, target) => {
      let event;
      try {
        const rect = target.getBoundingClientRect();
        const x = rect.left + Math.max(4, rect.width / 2);
        const y = rect.top + Math.max(4, rect.height / 2);
        const touch = new Touch({
          identifier: 7,
          target,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
          radiusX: 1,
          radiusY: 1,
          rotationAngle: 0,
          force: 1,
        });
        event = new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [touch],
          targetTouches: type === 'touchend' ? [] : [touch],
          changedTouches: [touch],
        });
      } catch {
        event = new Event(type, { bubbles: true, cancelable: true });
      }
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const firstEnd = fire('touchend', pad);
    const secondEnd = fire('touchend', pad);
    fire('touchend', field);
    const fieldSecond = fire('touchend', field);
    const padDbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
    pad.dispatchEvent(padDbl);
    const fieldDbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
    field.dispatchEvent(fieldDbl);
    const gesture = new Event('gesturestart', { bubbles: true, cancelable: true });
    document.dispatchEvent(gesture);
    return {
      firstEnd,
      secondEnd,
      fieldSecond,
      padDbl: padDbl.defaultPrevented,
      fieldDbl: fieldDbl.defaultPrevented,
      gesture: gesture.defaultPrevented,
    };
  });
  if (zoom.firstEnd || !zoom.secondEnd || zoom.fieldSecond || !zoom.padDbl || zoom.fieldDbl || !zoom.gesture) {
    throw new Error(`${engine}: double-tap guard ${JSON.stringify(zoom)}`);
  }
  const stageBox = await page.locator('#stage').boundingBox();
  if (!stageBox) throw new Error(`${engine}: stage missing`);
  await page.touchscreen.tap(stageBox.x + stageBox.width * 0.3, stageBox.y + 36);
  await page.touchscreen.tap(stageBox.x + stageBox.width * 0.32, stageBox.y + 40);
  const view = await page.evaluate(() => ({
    scale: window.visualViewport ? window.visualViewport.scale : 1,
    scrollY: window.scrollY,
    status: window.__fourbeat.status,
    stuck: window.__fourbeat.pressed.some(Boolean),
  }));
  if (Math.abs(view.scale - 1) > 0.01 || view.scrollY !== 0) {
    throw new Error(`${engine}: double-tap zoomed the page ${JSON.stringify(view)}`);
  }
  if (view.status !== 'playing' || view.stuck) throw new Error(`${engine}: taps stuck after double-tap ${JSON.stringify(view)}`);

  if (requireAudio) {
    hit = await page.evaluate(async () => {
      const fb = window.__fourbeat;
      // Swipes, slams and glides aren't played by a press, so a few notes may pass before one counts.
      for (let i = 0; i < 12; i++) {
        const note = fb.nextNote();
        if (!note) return { ok: false, reason: 'no-note', score: fb.score };
        while (fb.chartTime < note.time - 0.005 && fb.status === 'playing') await new Promise((resolve) => setTimeout(resolve, 4));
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
        const hits = score.perfect + score.great + score.good;
        if (hits > 0) return { ok: true, tries: i + 1, lane: note.lane, score: score.score, hits };
      }
      return { ok: false, reason: 'no-hit' };
    });
    if (!hit.ok || hit.hits < 1 || hit.score < 1) throw new Error(`${engine}: touch hit did not score ${JSON.stringify(hit)}`);
    await page.screenshot({ path: `${shots}/iphone-instant.png` });
  }

  await page.locator('#pause-btn').tap();
  await page.locator('#pause-quit').tap();
  await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'menu');
  await page.getByRole('button', { name: 'YouTube' }).filter({ visible: true }).first().tap();
  await page.waitForFunction(() => document.getElementById('app').dataset.mode === 'youtube');
  const yt = await page.waitForFunction(
    () => {
      const frame = document.querySelector('#yt-card iframe');
      const error = document.getElementById('yt-error');
      if (!frame && error && !error.hidden) return { blocked: error.textContent.trim() }; // no way to YouTube from here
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
  if (youtube.blocked) console.warn(`${engine}: YouTube player NOT checked: ${youtube.blocked}`);
  else if (!youtube.playsinline || !youtube.enablejsapi || !youtube.origin || !youtube.playlist) {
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
    zoom,
    shell: { manifest: shell.manifestStatus, sw: shell.swStatus, icon: shell.iconStatus },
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
