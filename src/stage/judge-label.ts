import type { CharacterId } from '../dancers/characters';

/**
 * In-play hit judgment word shown in #judge.
 * Sage's perfect reads "Purrfect" (CSS uppercases #judge, so it renders PURRFECT).
 * Only the displayed text changes: the CSS class stays the judgement name, so gold `.perfect` styling is kept,
 * and scoring / results counts are untouched. Every other character and judgement is unchanged.
 */
export function judgeDisplayText(callout: string, character: CharacterId): string {
  if (character === 'sage' && callout === 'perfect') return 'Purrfect';
  return callout;
}
