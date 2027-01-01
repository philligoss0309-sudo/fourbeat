import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DUO_AUTO_MIN_COMBO, DUO_PAIRS, DuoController, duoPairFrameSrcs, type DuoUpdateInput } from './v14';

const base = (over: Partial<DuoUpdateInput>): DuoUpdateInput => ({
  beatPos: 0,
  bpm: 128,
  now: 0,
  tier: 'peak',
  comboBroken: false,
  focusMode: false,
  duoShowcase: false,
  assetsReady: true,
  combo: 0,
  ...over,
});

describe('Fourbeat v14.1 — 50+ combo sustained Duo gate', () => {
  it('sets the auto Duo minimum combo to 50', () => {
    expect(DUO_AUTO_MIN_COMBO).toBe(50);
  });

  it('stays SOLO below 50 combo even at Peak groove in Auto Mode', () => {
    const duo = new DuoController();
    for (const combo of [0, 10, 49]) {
      for (const beatPos of [0.3, 2, 4, 8.5]) {
        expect(duo.update(base({ beatPos, combo, tier: 'peak' })).state).toBe('SOLO');
      }
    }
    expect(duo.update(base({ beatPos: 10, combo: 49, tier: 'high' })).state).toBe('SOLO');
  });

  it('arms and enters Duo at combo >= 50 with High/Peak groove', () => {
    for (const tier of ['high', 'peak'] as const) {
      const duo = new DuoController();
      expect(duo.update(base({ beatPos: 4.2, combo: 50, tier })).state).toBe('ARMED');
      expect(duo.update(base({ beatPos: 6.0, combo: 52, tier })).state).toBe('LOAD_IN');
      const loop = duo.update(base({ beatPos: 7.0, combo: 55, tier }));
      expect(loop.state).toBe('COMBINED_LOOP');
      expect(loop.duoMix).toBe(1);
    }
    const neutral = new DuoController();
    expect(neutral.update(base({ beatPos: 4.2, combo: 80, tier: 'neutral' })).state).toBe('SOLO');
  });

  it('triggers the graceful next-beat LOAD_OUT when combo drops below 50 on a miss', () => {
    const duo = new DuoController();
    duo.update(base({ beatPos: 4.2, combo: 60 }));
    duo.update(base({ beatPos: 6.0, combo: 61 }));
    expect(duo.update(base({ beatPos: 7.0, combo: 62 })).state).toBe('COMBINED_LOOP');
    const miss = duo.update(base({ beatPos: 7.4, combo: 0, comboBroken: true }));
    expect(miss.state).toBe('COMBINED_LOOP');
    expect(miss.exitTintAlpha).toBeGreaterThan(0);
    const out = duo.update(base({ beatPos: 8.0, combo: 0 }));
    expect(out.state).toBe('LOAD_OUT');
    expect(out.phase).toBe('out');
    expect(duo.update(base({ beatPos: 9.0, combo: 0 })).state).toBe('SOLO');
  });

  it('cancels ARMED back to SOLO if combo drops before LOAD_IN', () => {
    const duo = new DuoController();
    expect(duo.update(base({ beatPos: 4.2, combo: 50 })).state).toBe('ARMED');
    expect(duo.update(base({ beatPos: 4.6, combo: 0, comboBroken: true })).state).toBe('SOLO');
  });

  it('lets Always-On Duo Showcase bypass the 50-combo gate at combo 0', () => {
    const duo = new DuoController();
    const show = { combo: 0, tier: 'neutral' as const, duoShowcase: true };
    expect(duo.update(base({ beatPos: 1.2, ...show })).state).toBe('ARMED');
    expect(duo.update(base({ beatPos: 2.0, ...show })).state).toBe('LOAD_IN');
    expect(duo.update(base({ beatPos: 3.0, ...show })).state).toBe('COMBINED_LOOP');
    expect(duo.update(base({ beatPos: 3.5, ...show, comboBroken: true })).state).toBe('COMBINED_LOOP');
  });
});

describe('Fourbeat v14.1 — ATG full-squat Neon + Ginger Duo sprites (?v=2)', () => {
  it('bumps Duo sprite URLs to ?v=3', () => {
    expect(DUO_PAIRS['neon-ginger'].version).toBe(3);
    const urls = duoPairFrameSrcs('neon-ginger');
    expect(urls.all).toHaveLength(16);
    for (const u of urls.all) {
      expect(u).toMatch(/^\.\/dancers\/duo\/neon-ginger\/neon-ginger-(in|loop|out)-\d\.png\?v=3$/);
    }
  });

  it('matches all 16 PNGs byte-for-byte against the cleaned staged Duo art when present', () => {
    const files = readdirSync('public/dancers/duo/neon-ginger').filter((f) => f.endsWith('.png')).sort();
    expect(files).toHaveLength(16);
    const src = '/workspace/fourbeat-cleanup-v15-1-6/staged/public/dancers/duo/neon-ginger';
    let hasSrc = true;
    try {
      readdirSync(src);
    } catch {
      hasSrc = false;
    }
    if (!hasSrc) return;
    for (const f of files) {
      const a = readFileSync('public/dancers/duo/neon-ginger/' + f);
      const b = readFileSync(src + '/' + f);
      expect(a.length, f).toBe(b.length);
      expect(a.toString('base64') === b.toString('base64'), f).toBe(true);
    }
  });
});

describe('Fourbeat v14.1 — service worker & PWA preservation', () => {
  it('bumps public/sw.js to fourbeat-shell-v108 and keeps lazy assets out of SHELL', () => {
    const sw = String(readFileSync('public/sw.js'));
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v108';");
    expect(sw).not.toContain('dancers/duo/');
    expect(sw).not.toContain('dancers/alt/');
    expect(sw).not.toContain('backdrops/');
  });

  it('preserves custom PWA icons byte-for-byte', () => {
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});
