/** What a hit is worth. Kept apart from `game.ts` because the online server uses it too. */
import type { JudgementName } from './types';

export const GROOVE_DELTA: Record<JudgementName, number> = {
  perfect: 9,
  great: 5,
  good: 2,
  miss: -24,
};

export function scoreMultiplier(combo: number, groove: number): number {
  const comboMult = 1 + Math.min(Math.max(0, combo), 200) / 200;
  const fever = 0.82 + Math.max(0, Math.min(100, groove)) / 100 * 0.58;
  return comboMult * fever;
}

export const BASE_SCORE: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 1000,
  great: 700,
  good: 400,
};
