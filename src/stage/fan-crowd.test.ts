import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAN_CROWD_CHARACTERS, FAN_CROWD_LAYOUT, FAN_CROWD_TIERS, fanCrowdAsset, fanCrowdFrame, fanCrowdSize, fanCrowdDuoAsset, fanCrowdWantsMix, FAN_CROWD_DUO_TIERS } from './fan-crowd';
import { DUO_PAIRS, type DuoPairId } from '../versions/v14';

describe('fan-item crowd', () => {
  it('steps 48 frames over four beats, including negative lead-in beats', () => {
    expect(fanCrowdFrame(0)).toBe(0);
    expect(fanCrowdFrame(1)).toBe(12);
    expect(fanCrowdFrame(3.99)).toBe(47);
    expect(fanCrowdFrame(4)).toBe(0);
    expect(fanCrowdFrame(-1)).toBe(36);
    expect(fanCrowdFrame(Number.NaN)).toBe(0);
  });
  it('picks the phone render for tall stages only', () => {
    expect(fanCrowdSize(748, 1282)).toBe('phone');
    expect(fanCrowdSize(664, 583)).toBe('desktop');
  });
  it('ships an atlas for every character, stage shape and tier', () => {
    for (const c of FAN_CROWD_CHARACTERS) {
      for (const size of ['desktop', 'phone'] as const) {
        for (const tier of FAN_CROWD_TIERS) {
          expect(readFileSync(`public/${fanCrowdAsset(c, size, tier)}`).toString('latin1').slice(8, 12)).toBe('WEBP');
        }
      }
    }
  });
  it('keeps the crop rects in step with the atlas builder', () => {
    const py = readFileSync('scripts/build-crowd-atlases.py').toString('utf8');
    for (const layout of Object.values(FAN_CROWD_LAYOUT)) {
      for (const c of Object.values(layout.crop)) expect(py).toContain(`(${c.x}, ${c.y}, ${c.x + c.w}, ${c.y + c.h})`);
    }
  });
  it('plays the pair mix only for a duo in play on a 50 streak at high or peak', () => {
    expect(fanCrowdWantsMix(49, true, 'peak')).toBe(false);
    expect(fanCrowdWantsMix(50, true, 'high')).toBe(true);
    expect(fanCrowdWantsMix(51, true, 'peak')).toBe(true);
    expect(fanCrowdWantsMix(0, true, 'peak')).toBe(false);
    expect(fanCrowdWantsMix(80, false, 'peak')).toBe(false);
    expect(fanCrowdWantsMix(50, true, 'neutral')).toBe(false);
    expect(fanCrowdWantsMix(50, true, null)).toBe(false);
  });
  it('ships a high and peak mix atlas for every pair and stage shape', () => {
    for (const pair of Object.keys(DUO_PAIRS) as DuoPairId[]) {
      for (const size of ['desktop', 'phone'] as const) {
        for (const tier of FAN_CROWD_DUO_TIERS) {
          expect(readFileSync(`public/${fanCrowdDuoAsset(pair, size, tier)}`).toString('latin1').slice(8, 12)).toBe('WEBP');
        }
      }
    }
  });
  it('uses the fan crowd for solo and duo and draws nothing for calm or focus', () => {
    const render = readFileSync('src/stage/render.ts').toString('utf8');
    expect(render).toContain('const fanCrowdOn = !calm && this.fanCrowd.prepare(this.character, fanSize);');
    expect(render).toContain('fanCrowdOn ? [] : this.crowd');
  });
});

describe('session preload of crowd and duo mix', () => {
  it('keeps the duo mix resident while a duo can appear, and still releases it otherwise', () => {
    const render = readFileSync('src/stage/render.ts').toString('utf8');
    expect(render).toContain('if (this.duoCanAppear()) this.fanCrowd.prepareDuo(this.duoPairFor(this.character), fanSize);');
    expect(render).toContain('else if (!duoNow) this.fanCrowd.prepareDuo(null, fanSize);');
    expect(render).toContain('void this.preloadSessionAssets();');
  });
  it('preloads only the selected lead and its duo pair, warms offscreen, and never blocks the start', () => {
    const render = readFileSync('src/stage/render.ts').toString('utf8');
    expect(render).toContain('this.fanCrowd.preload(this.character, size, duoPair);');
    expect(render).toContain('this.fanCrowd.warm(size);');
    const main = readFileSync('src/main.ts').toString('utf8');
    expect(main).toContain('void renderer.preloadSessionAssets();');
    expect(main).not.toContain('await renderer.preloadSessionAssets()');
  });
});
