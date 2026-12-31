import type { GradeLetter, ScoreState } from './types';

/** Weighted hit quality. Misses are zero. An empty run stays at 100 until the first judgement. */
/** Slips forgiven before stray presses count: 5, or 2% of judged notes if that is more. */
export const STRAY_ALLOWANCE_MIN = 5;
export const STRAY_ALLOWANCE_RATE = 0.02;

type Judged = Pick<ScoreState, 'perfect' | 'great' | 'good' | 'miss' | 'stray' | 'dropped'>;
/** A hold let go early costs accuracy half as much as a missed note. */
export const DROP_WEIGHT = 0.5;

export function excessStrays(score: Judged): number {
  const judged = score.perfect + score.great + score.good + score.miss;
  const allowed = Math.max(STRAY_ALLOWANCE_MIN, Math.floor(judged * STRAY_ALLOWANCE_RATE));
  return Math.max(0, (score.stray ?? 0) - allowed);
}

export function accuracyOf(score: Judged): number {
  const total = score.perfect + score.great + score.good + score.miss + excessStrays(score) + (score.dropped ?? 0) * DROP_WEIGHT;
  if (total === 0) return 100;
  const weighted = score.perfect * 100 + score.great * 80 + score.good * 50;
  return (weighted / (total * 100)) * 100;
}

export function judgedCount(score: Pick<ScoreState, 'perfect' | 'great' | 'good' | 'miss'>): number {
  return score.perfect + score.great + score.good + score.miss;
}

export function letterGrade(accuracy: number): GradeLetter {
  if (accuracy >= 97) return 'S';
  if (accuracy >= 90) return 'A';
  if (accuracy >= 80) return 'B';
  if (accuracy >= 68) return 'C';
  return 'D';
}

export function gradeLabel(letter: GradeLetter): string {
  switch (letter) {
    case 'S':
      return 'Flawless pulse';
    case 'A':
      return 'Locked in';
    case 'B':
      return 'Solid groove';
    case 'C':
      return 'Warming up';
    default:
      return 'Keep the beat';
  }
}

export function describeOffset(ms: number): string {
  const rounded = Math.round(ms);
  if (rounded === 0) return '0 ms · centered (on beat)';
  if (rounded > 0) return `+${rounded} ms · notes feel late (shifted earlier)`;
  return `${rounded} ms · notes feel early (shifted later)`;
}

export type ClearStatus = 'ap' | 'fc' | null;

/**
 * Live AP / FC status badge:
 * - 'ap' while 0 misses and 0 great/good (every judged note is Perfect, or before first miss)
 * - 'fc' when 0 misses and at least one great or good
 * - null once any miss occurs, or a hold is let go early
 */
export function liveClearStatus(
  score: Pick<ScoreState, 'perfect' | 'great' | 'good' | 'miss' | 'stray' | 'dropped'>,
): ClearStatus {
  if (score.miss > 0 || (score.dropped ?? 0) > 0 || excessStrays(score) > 0) return null;
  if (score.great > 0 || score.good > 0) return 'fc';
  return 'ap';
}
