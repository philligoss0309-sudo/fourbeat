import { describe, expect, it } from 'vitest';
import { BREAK_CAP_PX, CabinetKick, KICK_CAP_PX, ROOMY_SECONDS, isCenter, popShape, targetDip } from './feel';
import { Run } from '../rules/game';
import { normalizeVisualSettings } from '../rules/settings';
import { canSaveLegitProgress } from '../versions/v12';

const pop = { at: 0, judgement: 'perfect', center: true } as const;

describe('hit feel', () => {
  it('starts as Heavy, and Classic adds nothing', () => {
    expect(normalizeVisualSettings({ feel: 'nope' }).feel).toBe('heavy');
    expect(normalizeVisualSettings({ feel: 'classic' }).feel).toBe('classic');
    expect(normalizeVisualSettings({}).shake).toBe('full');
    expect(popShape('classic', pop, 1, false)).toBeNull();
    expect(targetDip('classic', pop, 1)).toBe(0);
    const kick = new CabinetKick();
    for (const feel of ['classic', 'snappy'] as const) {
      kick.onJudge(feel, { name: 'perfect', broken: 0 }, true, 10);
      kick.onJudge(feel, { name: 'miss', broken: 30 }, false, 10);
    }
    expect(kick.offset(11)).toEqual({ x: 0, y: 0 });
  });
  it('kicks within its limits and comes to rest', () => {
    const kick = new CabinetKick();
    kick.onJudge('heavy', { name: 'perfect', broken: 0 }, true, 0);
    kick.onJudge('heavy', { name: 'miss', broken: 30 }, false, 0);
    for (let t = 0; t < 400; t += 4) {
      const { x, y } = kick.offset(t);
      expect(Math.abs(x)).toBeLessThanOrEqual(BREAK_CAP_PX);
      expect(Math.abs(y)).toBeLessThanOrEqual(KICK_CAP_PX);
    }
    expect(kick.offset(400)).toEqual({ x: 0, y: 0 });
  });
  it('does not grow or move notes when motion is off', () => {
    expect(popShape('snappy', pop, 60, true)?.scale).toBe(1);
    expect(popShape('snappy', pop, 60, false)!.scale).toBeGreaterThan(1);
  });
  it('rings only for a dead-center Perfect', () => {
    expect(isCenter('perfect', -0.01)).toBe(true);
    expect(isCenter('perfect', 0.03)).toBe(false);
    expect(isCenter('great', 0)).toBe(false);
  });
});

describe('roomier timing', () => {
  const run = () => {
    const game = new Run();
    game.load([{ time: 1, lane: 0, judged: false, skipped: false }], { bpm: 120, duration: 9, difficulty: 'normal', mode: 'synth' });
    return game;
  };
  it('widens every window, saves no records, and stays out of Tour', () => {
    const game = run();
    const usual = game.windows();
    game.roomy = true;
    expect(game.windows().perfect).toBeCloseTo(usual.perfect + ROOMY_SECONDS);
    expect(game.windows().good).toBeCloseTo(usual.good + ROOMY_SECONDS);
    expect(canSaveLegitProgress({ rate: 1, loop: { a: null, b: null } as never, autoPlay: false, roomy: true })).toBe(false);
    game.rules = {} as never;
    expect(game.windows()).toEqual(usual);
  });
});
