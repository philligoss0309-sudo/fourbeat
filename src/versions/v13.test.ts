import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dancerPresence } from '../dancers/dancer';
import type { VisualTier } from '../rules/visual';
import {
  DANCER_OPACITY_BOOST,
  SHARD_POOL_CAP,
  computeDancerOpacity,
  legacyDancerOpacity,
  shardAlpha,
  shardTailLength,
  shardTuning,
  stepShard,
  type ShardState,
} from './v13';

const TIERS: VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];

describe('Fourbeat v13 — +150% dancer opacity', () => {
  it('boosts active gameplay dancer opacity by 1.5x, clamped to <= 1.0', () => {
    expect(DANCER_OPACITY_BOOST).toBe(1.5);
    for (const tier of TIERS) {
      const before = legacyDancerOpacity(tier, false);
      const after = computeDancerOpacity(tier, false);
      expect(before).toBe(dancerPresence(tier));
      expect(after).toBeCloseTo(Math.min(1, before * 1.5), 6);
      expect(after).toBeLessThanOrEqual(1);
      expect(after).toBeGreaterThan(before);
    }
    // 0.70 / 0.76 / 0.80 / 0.84 -> 1.0 (clamped) / 1.0 (clamped) / 1.0 (clamped) / 1.0 (clamped)
    expect(computeDancerOpacity('dismal', false)).toBe(1);
  });

  it('keeps Focus / Public-Play Mode dancer subdued (no boost)', () => {
    for (const tier of TIERS) {
      const focus = computeDancerOpacity(tier, true);
      expect(focus).toBeCloseTo(legacyDancerOpacity(tier, true), 6);
      expect(focus).toBeLessThan(0.25);
      expect(focus).toBeLessThan(computeDancerOpacity(tier, false) * 0.25);
    }
  });
});

describe('Fourbeat v13 — Geometry Wars 2 streak-shard hit bursts', () => {
  it('spawns denser Perfect than Great bursts and caps within the pool', () => {
    const perfect = shardTuning('perfect', false);
    const great = shardTuning('great', false);
    expect(perfect.count).toBeGreaterThan(great.count);
    expect(perfect.speedMax).toBeGreaterThan(great.speedMax);
    for (const j of ['perfect', 'great', 'good', 'miss'] as const) {
      expect(shardTuning(j, false).count).toBeLessThanOrEqual(SHARD_POOL_CAP);
    }
    expect(SHARD_POOL_CAP).toBe(168);
  });

  it('reduces shard count and bloom under Calm Background', () => {
    for (const j of ['perfect', 'great', 'good'] as const) {
      const normal = shardTuning(j, false);
      const calm = shardTuning(j, true);
      expect(calm.count).toBeLessThan(normal.count);
      expect(calm.count).toBeGreaterThanOrEqual(3);
      expect(calm.bloom).toBeLessThan(normal.bloom);
    }
  });

  it('moves shards radially with drag slowing them and fades out over lifetime', () => {
    const tune = shardTuning('perfect', false);
    const shard: ShardState = { x: 100, y: 100, vx: 300, vy: 0, life: tune.life };
    const speeds: number[] = [];
    let t = 0;
    while (shard.life > 0 && t < 2) {
      stepShard(shard, 1 / 60, tune.drag, tune.gravity);
      speeds.push(Math.abs(shard.vx));
      t += 1 / 60;
    }
    expect(shard.x).toBeGreaterThan(100);
    expect(speeds[speeds.length - 1]!).toBeLessThan(speeds[0]!);
    expect(shard.life).toBe(0);
    expect(t).toBeLessThan(tune.life + 0.05);
    expect(shardAlpha(tune.life, tune.life)).toBe(1);
    expect(shardAlpha(tune.life / 2, tune.life)).toBeCloseTo(0.5, 6);
    expect(shardAlpha(0, tune.life)).toBe(0);
  });

  it('shortens streak tails as shards slow down, bounded for performance', () => {
    expect(shardTailLength(300, 0, 0.06)).toBeGreaterThan(shardTailLength(60, 0, 0.06));
    expect(shardTailLength(5000, 0, 0.06)).toBeLessThanOrEqual(34);
    expect(shardTailLength(0, 0, 0.06)).toBeGreaterThanOrEqual(3);
  });

  it('renders streak shards with additive blending in the renderer', () => {
    const src = readFileSync('src/stage/render.ts').toString('utf8');
    expect(src).toContain("ctx.globalCompositeOperation = 'lighter'");
    expect(src).toContain('const presence = focusMode ? 0 : 1.0;');
  });
});

describe('Fourbeat v13 — service worker cache', () => {
  it('bumps public/sw.js to fourbeat-shell-v107', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v107'");
    expect(sw).not.toContain('fourbeat-shell-v19');
  });
});
