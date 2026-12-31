import { describe, expect, it } from 'vitest';
import { lookForGroove, stepEnergy, visualTier } from './visual';

describe('visual tiers', () => {
  it('names dismal, neutral, high, and peak across the groove', () => {
    expect(visualTier(0)).toBe('dismal');
    expect(visualTier(39)).toBe('dismal');
    expect(visualTier(40)).toBe('neutral');
    expect(visualTier(60)).toBe('neutral');
    expect(visualTier(71)).toBe('neutral');
    expect(visualTier(72)).toBe('high');
    expect(visualTier(91)).toBe('high');
    expect(visualTier(92)).toBe('peak');
    expect(visualTier(100)).toBe('peak');
  });

  it('drains color at a dismal groove and holds a bright neutral at 60', () => {
    const dismal = lookForGroove(0);
    const low = lookForGroove(20);
    const neutral = lookForGroove(60);
    const high = lookForGroove(80);
    const peak = lookForGroove(100);

    expect(dismal.color).toBeLessThan(low.color);
    expect(low.color).toBeLessThan(neutral.color);
    expect(neutral.color).toBeGreaterThan(0.95);
    expect(neutral.tier).toBe('neutral');
    expect(dismal.vignette).toBeGreaterThan(neutral.vignette);
    expect(neutral.vignette).toBeGreaterThan(peak.vignette);
    expect(dismal.lane).toBeLessThan(neutral.lane);
    expect(dismal.pulse).toBeLessThan(neutral.pulse);
    expect(neutral.pulse).toBeLessThan(peak.pulse);
    expect(dismal.fireworks).toBe(0);
    expect(neutral.fireworks).toBe(0);
    expect(high.fireworks).toBe(0);
    expect(high.tier).toBe('high');
    expect(peak.fireworks).toBeGreaterThan(0.95);
    expect(peak.tier).toBe('peak');
    expect(neutral.trails).toBeLessThan(0.05);
    expect(high.trails).toBeGreaterThan(neutral.trails);
    expect(peak.trails).toBeGreaterThan(high.trails);
  });

  it('keeps notes fully readable from dismal through fireworks', () => {
    for (const groove of [0, 20, 40, 60, 80, 92, 100]) {
      expect(lookForGroove(groove).note).toBe(1);
    }
  });

  it('eases between dismal and peak without a one-frame jump', () => {
    let rising = 0;
    let previous = 0;
    for (let frame = 0; frame < 120; frame++) {
      rising = stepEnergy(rising, 100, 1 / 60);
      expect(rising).toBeGreaterThanOrEqual(previous);
      expect(rising - previous).toBeLessThan(8);
      previous = rising;
    }
    expect(rising).toBeGreaterThan(95);
    expect(lookForGroove(rising).tier).toBe('peak');

    let falling = 100;
    previous = 100;
    for (let frame = 0; frame < 120; frame++) {
      falling = stepEnergy(falling, 0, 1 / 60);
      expect(falling).toBeLessThanOrEqual(previous);
      expect(previous - falling).toBeLessThan(8);
      previous = falling;
    }
    expect(falling).toBeLessThan(5);
    expect(lookForGroove(falling).tier).toBe('dismal');
    expect(stepEnergy(60, 60, 1 / 60)).toBe(60);
  });
});
