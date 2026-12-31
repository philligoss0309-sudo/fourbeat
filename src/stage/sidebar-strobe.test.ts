import { describe, expect, it } from 'vitest';
import { STROBE_STYLE, hasStrobePattern, strobeLevel, strobeScatter } from './sidebar-strobe';

describe('sidebar strobe (staged v4 look)', () => {
  it('has a pattern for all six live characters and none for anyone else', () => {
    for (const c of ['neon', 'ginger', 'cherry', 'sage', 'cadence', 'drifa']) expect(hasStrobePattern(c)).toBe(true);
    expect(hasStrobePattern('nobody')).toBe(false);
    expect(Object.keys(STROBE_STYLE).sort()).toEqual(['cadence', 'cherry', 'drifa', 'ginger', 'neon', 'sage']);
  });

  it('scatters a midscreen cluster plus a few emblems above and below, differently on each side', () => {
    const s = strobeScatter('neon');
    for (const side of ['left', 'right'] as const) {
      const mine = s.filter((e) => e.side === side);
      expect(mine.filter((e) => e.band === 'cluster').length).toBe(7);
      expect(mine.filter((e) => e.band === 'above').length).toBe(3);
      expect(mine.filter((e) => e.band === 'below').length).toBe(2);
      expect(new Set(mine.map((e) => e.scale.toFixed(3))).size).toBeGreaterThan(4);
      expect(new Set(mine.map((e) => e.period.toFixed(3))).size).toBeGreaterThan(4);
    }
    const l = s.filter((e) => e.side === 'left').map((e) => e.u.toFixed(3));
    const r = s.filter((e) => e.side === 'right').map((e) => e.u.toFixed(3));
    expect(l).not.toEqual(r);
  });

  it('keeps each emblem slower than 3 flashes per second', () => {
    for (const c of ['neon', 'ginger', 'cherry', 'sage', 'cadence', 'drifa']) {
      for (const e of strobeScatter(c)) expect(e.period).toBeGreaterThan(1 / 3);
    }
    const e = { period: 1, offset: 0, duty: 0.5 };
    expect(strobeLevel(e, 0.1)).toBeGreaterThan(0);
    expect(strobeLevel(e, 0.8)).toBe(0);
  });
});
