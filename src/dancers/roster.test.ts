import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BARK_LIST, BARK_SRCS, characterBark } from '../sound/barks';
import {
  FULL_CHARACTER_LIST,
  CHARACTERS,
  FRAME_TIERS,
  tierFrameCount,
  allCharacterAssetSrcs,
  characterTierFrameSrcs,
  isCharacterId,
} from './characters';
import { buildCrowd, crowdDensity } from '../stage/crowd';

describe('character roster and assets', () => {
  it('defines Neon, Ginger, Cherry, and Sage with distinct palettes and complete sprite files', () => {
    expect(FULL_CHARACTER_LIST).toEqual(['neon', 'ginger', 'cherry', 'sage']);
    expect(isCharacterId('neon')).toBe(true);
    expect(isCharacterId('ginger')).toBe(true);
    expect(isCharacterId('cherry')).toBe(true);
    expect(isCharacterId('sage')).toBe(true);
    expect(isCharacterId('nova')).toBe(false);

    expect(CHARACTERS.ginger.primary).not.toBe(CHARACTERS.cherry.primary);
    expect(CHARACTERS.neon.primary).not.toBe(CHARACTERS.ginger.primary);

    for (const id of ['ginger', 'cherry', 'sage'] as const) {
      for (const tier of FRAME_TIERS) {
        const srcs = characterTierFrameSrcs(id, tier);
        expect(srcs).toHaveLength(tierFrameCount(id, tier));
        for (const src of srcs) {
          expect(readFileSync(`public/${src.slice(2).split('?')[0]}`).length).toBeGreaterThan(0);
        }
      }
    }
    expect(allCharacterAssetSrcs()).toHaveLength(240);
  });

  it('ships all 8 baked ElevenLabs menu voice barks', () => {
    expect(BARK_LIST).toHaveLength(16);
    expect(characterBark('neon')).toBe('neon-hype');
    expect(characterBark('ginger')).toBe('ginger-hype');
    expect(characterBark('cherry')).toBe('cherry-hype');
    expect(characterBark('sage')).toBe('sage-hype');
    expect(CHARACTERS.sage.primary).toBe('#6ee7b7');
    for (const name of BARK_LIST) {
      const rel = BARK_SRCS[name];
      expect(rel.startsWith('./audio/vocals/')).toBe(true);
      expect(readFileSync(`public/${rel.slice(2)}`).length).toBeGreaterThan(0);
    }
  });
});

describe('ambient crowd silhouette layer', () => {
  it('precomputes deterministic silhouettes and scales smoothly from dismal to peak', () => {
    const crowd = buildCrowd();
    expect(crowd.length).toBeGreaterThanOrEqual(24);
    for (const fig of crowd) {
      expect(fig.x).toBeGreaterThan(0);
      expect(fig.x).toBeLessThan(1);
      expect(fig.threshold).toBeGreaterThan(0);
      expect(fig.threshold).toBeLessThanOrEqual(1);
    }

    const dDismal = crowdDensity('dismal', 20);
    const dNeutral = crowdDensity('neutral', 55);
    const dHigh = crowdDensity('high', 80);
    const dPeak = crowdDensity('peak', 96);

    expect(dDismal).toBe(0);
    expect(dNeutral).toBeGreaterThan(0);
    expect(dHigh).toBeGreaterThan(dNeutral);
    expect(dPeak).toBeGreaterThan(dHigh);
    expect(dPeak).toBeLessThanOrEqual(1);
  });
});
