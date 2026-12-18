import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
      name: string;
      short_name: string;
      display: string;
      display_override: string[];
      theme_color: string;
      background_color: string;
      start_url: string;
      scope: string;
      icons: Array<{ src: string; sizes: string; purpose: string }>;
    };
    expect(manifest.name).toBe('Fourbeat');
    expect(manifest.short_name).toBe('Fourbeat');
    expect(manifest.display).toBe('standalone');
    expect(manifest.display_override).toEqual(['fullscreen', 'standalone']);
    expect(manifest.theme_color).toBe('#07060f');
    expect(manifest.background_color).toBe('#07060f');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.src.startsWith('./'))).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose.includes('maskable'))).toBe(true);

    const worker = text('public/sw.js');
    expect(worker).toContain('skipWaiting');
    expect(worker).toContain('clients.claim');
    expect(worker).toContain('url.origin !== self.location.origin');
    expect(worker).toMatch(/fourbeat-shell-v/);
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
