import { describe, expect, it } from 'vitest';
import { Run } from './game';
import { SLIDE_MARGIN, slideLane } from './input';
import { BREAK_PULSE, HIT_PULSE, padButtonNames, pulseFor } from './haptics';
import { normalizeVisualSettings } from './settings';
import { setupOffset, tapDelta, TIMING_DEADBAND_MS } from './timing-setup';

describe('sliding a finger between lanes', () => {
  it('switches only past the edge margin, both ways', () => {
    expect(slideLane(1, 2 + SLIDE_MARGIN - 0.01)).toBe(1);
    expect(slideLane(1, 2 + SLIDE_MARGIN + 0.01)).toBe(2);
    expect(slideLane(1, 1 - SLIDE_MARGIN + 0.01)).toBe(1);
    expect(slideLane(1, 1 - SLIDE_MARGIN - 0.01)).toBe(0);
  });
  it('stays on the outer lanes past the board and ignores bad numbers', () => {
    expect(slideLane(2, 9)).toBe(3);
    expect(slideLane(2, -9)).toBe(0);
    expect(slideLane(2, NaN)).toBe(2);
  });
});

describe('a slide into a lane', () => {
  const run = () => {
    const game = new Run();
    game.load([{ time: 1, lane: 2 }, { time: 2, lane: 0 }] as never, { bpm: 120, difficulty: 'normal', mode: 'synth', duration: 10 } as never);
    return game;
  };
  it('hits a note like a press', () => {
    const game = run();
    expect(game.slideInto(2, 1)).toBe('perfect');
    expect(game.score.stray ?? 0).toBe(0);
  });
  it('costs no groove when empty, but counts as a stray press', () => {
    const game = run();
    const groove = game.score.groove;
    expect(game.slideInto(3, 1)).toBeNull();
    expect(game.score.groove).toBe(groove);
    expect(game.score.stray).toBe(1);
  });
});

describe('vibration', () => {
  it('is stronger for better hits, and shakes on a miss only when a streak broke', () => {
    expect(HIT_PULSE.perfect).toBeGreaterThan(HIT_PULSE.great);
    expect(HIT_PULSE.great).toBeGreaterThan(HIT_PULSE.good);
    expect(pulseFor('miss', 0)).toBeNull();
    expect(pulseFor('miss', 12)).toBe(BREAK_PULSE);
  });
  it('names the lane buttons as printed on each controller', () => {
    expect(padButtonNames('Xbox Wireless Controller (Vendor: 045e)')).toEqual(['X', 'A', 'Y', 'B']);
    expect(padButtonNames('DualSense Wireless Controller (Vendor: 054c Product: 0ce6)')).toEqual(['□', '✕', '△', '○']);
    expect(padButtonNames('Pro Controller (Vendor: 057e Product: 2009)')).toEqual(['Y', 'B', 'X', 'A']);
  });
});

describe('control settings', () => {
  it('default on, at the usual size, for saves from before they existed', () => {
    expect(normalizeVisualSettings({})).toMatchObject({ haptics: true, laneSlide: true, padSize: 100, padRaise: 0 });
  });
  it('clamp bad values and keep good ones', () => {
    expect(normalizeVisualSettings({ padSize: 900, padRaise: -5, haptics: false })).toMatchObject({ haptics: false, padSize: 180, padRaise: 0 });
    expect(normalizeVisualSettings({ padSize: 'x', padRaise: 40 })).toMatchObject({ padSize: 100, padRaise: 40 });
  });
});

describe('first-launch timing setup', () => {
  it('reads each tap against its nearest beat', () => {
    expect(tapDelta(1080)).toBeCloseTo(0.08);
    expect(tapDelta(980)).toBeCloseTo(-0.02);
    expect(tapDelta(-400)).toBeNull();
  });
  it('makes up for late sound and leaves tiny errors alone', () => {
    expect(setupOffset(Array(8).fill(0.15))).toBe(-150);
    expect(setupOffset(Array(8).fill(TIMING_DEADBAND_MS / 1000))).toBe(0);
  });
});
