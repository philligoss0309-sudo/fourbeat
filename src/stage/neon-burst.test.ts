import { describe, expect, it } from 'vitest';
import { NEON_BURSTS, neonBurstActive, neonBurstFrame } from './neon-burst';

describe('Neon firework bursts', () => {
  it('keeps the original in place and adds two, offset by 0.5s and 1.0s', () => {
    expect(NEON_BURSTS.map((b) => [b.dx, b.dy, b.timeOffset])).toEqual([[0, 0, 0], [842, -58, 0.5], [854, 272, 1]]);
  });

  it('matches the approved review moment: rise, flash, spread', () => {
    expect(NEON_BURSTS.map((b) => neonBurstFrame(0.03 + b.timeOffset))).toEqual([0, 1, 3]);
    expect(neonBurstActive('neon')).toBe(true);
    expect(neonBurstActive('drifa')).toBe(false);
  });
});
