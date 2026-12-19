import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  IOS_INSTALL_TIP,
  SHARE_TEXT,
  SHARE_TITLE,
  cleanAppUrl,
  createInstallSession,
  installOffer,
  isAppleTouchDevice,
  isStandaloneMode,
  shareFourbeat,
  type InstallPromptLike,
} from './pwa';

function text(path: string): string {
  return readFileSync(path).toString('utf8');
}

function u32(bytes: { [index: number]: number }, offset: number): number {
  return ((bytes[offset] ?? 0) << 24) | ((bytes[offset + 1] ?? 0) << 16) | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
}

function hex(bytes: { [index: number]: number }, start: number, end: number): string {
  let out = '';
  for (let index = start; index < end; index++) out += (bytes[index] ?? 0).toString(16).padStart(2, '0');
  return out;
}

describe('installable app shell', () => {
  it('ships a Pages-safe manifest and a versioned service worker', () => {
    const manifest = JSON.parse(text('public/manifest.webmanifest')) as {
      id: string;
      name: string;
      short_name: string;
      display: string;
      display_override: string[];
      orientation: string;
      theme_color: string;
      background_color: string;
      start_url: string;
      scope: string;
      icons: Array<{ src: string; sizes: string; purpose: string }>;
    };
    expect(manifest.id).toBe('./');
    expect(manifest.name).toBe('Fourbeat');
    expect(manifest.short_name).toBe('Fourbeat');
    expect(manifest.display).toBe('standalone');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
    expect(manifest.orientation).toBe('portrait');
    expect(manifest.theme_color).toBe('#07060f');
    expect(manifest.background_color).toBe('#07060f');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.src === './icon-192.png' && icon.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.purpose === 'maskable')).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.src === './icon-512.png' && icon.purpose === 'any')).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable')).toBe(true);

    const worker = text('public/sw.js');
    expect(worker).toContain('skipWaiting');
    expect(worker).toContain('clients.claim');
    expect(worker).toContain('url.origin !== self.location.origin');
    expect(worker).toContain('fourbeat-shell-v14');
    expect(worker).toContain('./dancers/ginger-neutral-1.png?v=3');
    expect(worker).toContain('./dancers/cherry-neutral-1.png?v=2');
    expect(worker).toContain('./audio/barks/menu-open.mp3');
    expect(worker).toContain('./audio/barks/start.mp3');
    expect(worker).toContain('./dancers/sage-neutral-1.png?v=1');
    expect(worker).toContain('./audio/barks/char-sage.mp3');
    expect(worker).toContain('./dancers/dancer-dismal-sheet.webp?v=1');
    expect(worker).toContain('./dancers/dancer-neutral-sheet.webp?v=1');
    expect(worker).toContain('./dancers/dancer-high-sheet.webp?v=1');
    expect(worker).toContain('./dancers/dancer-peak-sheet.webp?v=1');
    expect(worker).toContain('./manifest.webmanifest');
  });

  it('includes crisp home-screen icons', () => {
    for (const [file, size] of [
      ['public/icon-180.png', 180],
      ['public/icon-192.png', 192],
      ['public/icon-512.png', 512],
    ] as const) {
      const bytes = readFileSync(file);
      expect(hex(bytes, 0, 8)).toBe('89504e470d0a1a0a');
      expect(u32(bytes, 16)).toBe(size);
      expect(u32(bytes, 20)).toBe(size);
    }
  });
});

describe('friend install and share', () => {
  it('treats standalone display mode and iOS navigator.standalone as installed', () => {
    expect(
      isStandaloneMode({
        matchMedia: (query) => ({ matches: query === '(display-mode: standalone)' }),
        navigator: { standalone: false },
      }),
    ).toBe(true);
    expect(
      isStandaloneMode({
        matchMedia: () => ({ matches: false }),
        navigator: { standalone: true },
      }),
    ).toBe(true);
    expect(
      isStandaloneMode({
        matchMedia: () => ({ matches: false }),
        navigator: { standalone: false },
      }),
    ).toBe(false);
    expect(installOffer({ standalone: true, installed: false, hasPrompt: true, appleTouch: false })).toBe('hidden');
    expect(installOffer({ standalone: false, installed: true, hasPrompt: true, appleTouch: true })).toBe('hidden');
  });

  it('captures beforeinstallprompt, prompts on tap, and hides after accept', async () => {
    const session = createInstallSession();
    let prevented = false;
    let prompted = false;
    const event: InstallPromptLike = {
      preventDefault() {
        prevented = true;
      },
      prompt: async () => {
        prompted = true;
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    };
    const browser = { standalone: false, appleTouch: false };
    expect(session.offer(browser)).toBe('hidden');
    session.capture(event);
    expect(prevented).toBe(true);
    expect(session.offer(browser)).toBe('prompt');
    expect(await session.activate(browser)).toBe('accepted');
    expect(prompted).toBe(true);
    expect(session.offer(browser)).toBe('hidden');
  });

  it('shows the iPhone Safari add-to-home tip when install prompts are unavailable', async () => {
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)' })).toBe(true);
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7)', platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(
      false,
    );
    expect(isAppleTouchDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(
      true,
    );
    const session = createInstallSession();
    const safari = { standalone: false, appleTouch: true };
    expect(session.offer(safari)).toBe('ios-tip');
    expect(await session.activate(safari)).toBe('ios-tip');
    expect(IOS_INSTALL_TIP).toBe('Tap Share → Add to Home Screen to install Fourbeat');
    expect(text('index.html')).toContain(IOS_INSTALL_TIP);
    session.markInstalled();
    expect(session.offer(safari)).toBe('hidden');
  });

  it('shares the clean app URL and falls back to the clipboard', async () => {
    const url = cleanAppUrl({ origin: 'https://example.test', pathname: '/fourbeat/' });
    expect(url).toBe('https://example.test/fourbeat/');

    const shared: Array<{ title: string; text: string; url: string }> = [];
    expect(
      await shareFourbeat(url, {
        share: async (data) => {
          shared.push(data);
        },
      }),
    ).toBe('shared');
    expect(shared).toEqual([{ title: SHARE_TITLE, text: SHARE_TEXT, url }]);

    const cancelled = Object.assign(new Error('dismissed'), { name: 'AbortError' });
    expect(
      await shareFourbeat(url, {
        share: async () => {
          throw cancelled;
        },
        writeText: async () => {
          throw new Error('clipboard should stay unused after cancel');
        },
      }),
    ).toBe('cancelled');

    const copied: string[] = [];
    expect(
      await shareFourbeat(url, {
        writeText: async (value) => {
          copied.push(value);
        },
      }),
    ).toBe('copied');
    expect(copied).toEqual([url]);

    expect(
      await shareFourbeat(url, {
        share: async () => {
          throw new Error('share unavailable');
        },
        writeText: async () => {
          throw new Error('clipboard blocked');
        },
        legacyCopy: (value) => value === url,
      }),
    ).toBe('copied');
  });
});
