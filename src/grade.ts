import type { GradeLetter, ScoreState } from './types';

/** Weighted hit quality. Misses are zero. An empty run stays at 100 until the first judgement. */
export function accuracyOf(score: Pick<ScoreState, 'perfect' | 'great' | 'good' | 'miss'>): number {
  const total = score.perfect + score.great + score.good + score.miss;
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
