import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_LIST,
  FULL_CHARACTER_LIST,
  CHARACTERS,
  FRAME_TIERS,
  allCharacterAssetSrcs,
  jacketSrc,
  jacketThumbSrc,
  portraitSrc,
  tierFrameCount,
} from './characters';
import { NEON_DIALOGUE_BUST } from './story-dialogue';
import { DANCER_SRCS } from './dancer';

const worker = readFileSync('public/sw.js').toString('utf8');
const shell = [...worker.matchAll(/'(\.\/[^']+)'/g)].map((m) => m[1] as string);
const art = (src: string) => /^\.\/(dancers|portraits|jackets)\//.test(src);

describe('sprite cache-busting versions', () => {
  it('pins each character to its art version', () => {
    expect(CHARACTERS.neon.spriteVersion).toBe(7);
    expect(CHARACTERS.ginger.spriteVersion).toBe(7);
    expect(CHARACTERS.cherry.spriteVersion).toBe(4);
    expect(CHARACTERS.sage.spriteVersion).toBe(5);
  });

  it('versions every sprite, portrait, and jacket URL the app requests', () => {
    const urls = [
      ...allCharacterAssetSrcs(),
      ...DANCER_SRCS,
      ...FULL_CHARACTER_LIST.map((id) => CHARACTERS[id].previewSrc),
      ...FULL_CHARACTER_LIST.map((id) => portraitSrc(id)),
      ...FULL_CHARACTER_LIST.map((id) => jacketSrc(id)),
      portraitSrc('cadence'),
      portraitSrc('drifa'),
    ];
    expect(allCharacterAssetSrcs()).toHaveLength(240);
    for (const url of urls) {
      const id = CHARACTER_LIST.find((c) => url.includes('/' + (c === 'neon' ? 'dancer-' : c)) || url.includes(c));
      expect(id, url).toBeDefined();
      expect(url.endsWith('?v=' + CHARACTERS[id!].spriteVersion), url).toBe(true);
      expect(readdirSync('public/' + url.slice(2).split('/')[0])).toContain(url.slice(2).split('/')[1]!.split('?')[0]);
    }
    expect(allCharacterAssetSrcs().filter((u) => u.includes('ginger-')).every((u) => u.endsWith('?v=7'))).toBe(true);
    expect(FRAME_TIERS).toHaveLength(4);
  });

  it('precaches exactly the same versioned art URLs in public/sw.js', () => {
    const expected = new Set([
      ...allCharacterAssetSrcs(),
      ...DANCER_SRCS,
      ...FULL_CHARACTER_LIST.map((id) => portraitSrc(id)),
      ...FULL_CHARACTER_LIST.map((id) => jacketSrc(id)),
      portraitSrc('cadence'),
      jacketSrc('cadence'),
      NEON_DIALOGUE_BUST,
      portraitSrc('drifa'),
      jacketSrc('drifa'),
      ...CHARACTER_LIST.map((id) => jacketThumbSrc(id)),
    ]);
    const cached = new Set(shell.filter(art));
    expect([...cached].sort()).toEqual([...expected].sort());
    for (const src of cached) expect(src).toMatch(/\?v=\d+$/);
  });

  it('versions the static menu art in index.html the same way', () => {
    const html = readFileSync('index.html').toString('utf8');
    const srcs = [...html.matchAll(/src="(\.\/(?:dancers|portraits|jackets)\/[^"]+)"/g)].map((m) => m[1] as string);
    expect(srcs.length).toBeGreaterThanOrEqual(9);
    for (const src of srcs) {
      const id = src.includes('/dancer-') ? 'neon' : CHARACTER_LIST.find((c) => src.includes(c))!;
      expect(src.endsWith('?v=' + CHARACTERS[id].spriteVersion), src).toBe(true);
    }
  });

  it('ships cache v17, deletes older caches, and activates immediately', () => {
    expect(worker).toContain("const CACHE = 'fourbeat-shell-v101'");
    expect(worker).toContain('key !== CACHE');
    expect(worker).toContain('caches.delete(key)');
    expect(worker).toContain('self.skipWaiting()');
    expect(worker).toContain('self.clients.claim()');
    expect(worker).not.toContain('ignoreSearch');
  });

  it('keeps public/dancers free of leftover sprite files', () => {
    const expected = new Set<string>();
    for (const c of ['neon', 'ginger', 'cherry', 'sage', 'cadence'] as const) for (const t of FRAME_TIERS) for (let f = 1; f <= tierFrameCount(c, t); f++) expected.add((c === 'neon' ? 'dancer' : c) + '-' + t + '-' + f + '.png');
    // Staged Drífa partial art (dismal 6 + neutral 6), copied in but not referenced while she is hidden.
    for (const t of ['dismal', 'neutral']) for (let f = 1; f <= 6; f++) expected.add('drifa-' + t + '-' + f + '.png');
    // Staged Drífa high 12 + peak 16 (full 40-frame solo set), unreferenced while she is hidden.
    for (let f = 1; f <= 12; f++) expected.add('drifa-high-' + f + '.png');
    for (let f = 1; f <= 16; f++) expected.add('drifa-peak-' + f + '.png');
    expect(readdirSync('public/dancers').filter((f) => f.endsWith('.png')).sort()).toEqual([...expected].sort());
  });
});
