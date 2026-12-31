import { dancerPresence } from '../dancers/dancer';
import type { VisualTier } from '../rules/visual';

/**
 * Fourbeat v13 visual polish helpers (pure, unit-tested in src/versions/v13.test.ts).
 * - Active gameplay dancer/idol opacity boosted 1.5x (clamped <= 1.0)
 * - Focus / Public-Play Mode keeps its subdued dancer restraint
 * - Geometry Wars 2 style radial neon vector streak-shard burst tuning
 */

export const DANCER_OPACITY_BOOST = 1.5;
/** v11 Focus / Public-Play Mode dancer multiplier (applied after presence). */
export const FOCUS_DANCER_MULTIPLIER = 0.22;

/** Pre-v13 dancer opacity (for regression comparisons). */
export function legacyDancerOpacity(tier: VisualTier, focusMode: boolean): number {
  const presence = dancerPresence(tier);
  return focusMode ? presence * FOCUS_DANCER_MULTIPLIER : presence;
}

/**
 * v13 dancer opacity: 1.5x the v12 level, clamped to <= 1.0.
 * In Focus / Public-Play Mode the dancer stays subdued at the v11 focus level
 * (no boost), so public play keeps its visual restraint.
 */
export function computeDancerOpacity(tier: VisualTier, focusMode: boolean): number {
  const presence = dancerPresence(tier);
  if (focusMode) return Math.min(1, presence * FOCUS_DANCER_MULTIPLIER);
  return Math.min(1, Math.max(0, presence * DANCER_OPACITY_BOOST));
}

export type BurstJudgement = 'perfect' | 'great' | 'good' | 'miss';

export interface ShardTuning {
  count: number;
  speedMin: number;
  speedMax: number;
  life: number;
  drag: number;
  gravity: number;
  length: number;
  bloom: number;
}

export const SHARD_POOL_CAP = 168;

/** Radial neon streak-shard tuning per judgement; Calm Background / Focus trims count + bloom. */
export function shardTuning(judgement: BurstJudgement, calm: boolean): ShardTuning {
  const perfect = judgement === 'perfect';
  const great = judgement === 'great';
  const miss = judgement === 'miss';
  let count = miss ? 6 : perfect ? 14 : great ? 10 : 6;
  if (calm) count = Math.max(3, Math.round(count * 0.5));
  return {
    count: Math.min(count, SHARD_POOL_CAP),
    speedMin: miss ? 40 : perfect ? 150 : 110,
    speedMax: miss ? 90 : perfect ? 330 : 240,
    life: miss ? 0.3 : perfect ? 0.42 : great ? 0.34 : 0.28,
    drag: 3.4,
    gravity: miss ? 60 : 120,
    length: perfect ? 0.075 : 0.06,
    bloom: calm ? 0.55 : 1,
  };
}

export interface ShardState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** Integrate one shard: exponential drag on velocity, gravity, position, lifetime fade. */
export function stepShard(shard: ShardState, dt: number, drag: number, gravity: number): void {
  if (shard.life <= 0) return;
  shard.life = Math.max(0, shard.life - dt);
  if (shard.life <= 0) return;
  const damp = Math.exp(-drag * dt);
  shard.vx *= damp;
  shard.vy = shard.vy * damp + gravity * dt;
  shard.x += shard.vx * dt;
  shard.y += shard.vy * dt;
}

export function shardAlpha(life: number, max: number): number {
  if (!(max > 0)) return 0;
  return Math.max(0, Math.min(1, life / max));
}

/** Streak tail length scales with current speed so shards shorten as drag slows them. */
export function shardTailLength(vx: number, vy: number, lengthFactor: number): number {
  const speed = Math.hypot(vx, vy);
  return Math.max(3, Math.min(34, speed * lengthFactor * 4));
}
