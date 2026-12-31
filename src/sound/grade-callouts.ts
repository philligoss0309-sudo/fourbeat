/**
 * Post-song grade callouts: one spoken line after a song, picked by the selected dancer and the
 * run's letter grade. Three takes per dancer and grade, dealt from a shuffle bag so all three play
 * before any repeats, and a new round never opens with the take that just played.
 */
import type { CharacterId } from '../dancers/characters';
import { TAKES, TakeBags, type BagStore, type Take } from './shuffle-bag';
import type { GradeLetter } from '../rules/types';
import { drifaGradeCalloutsReady } from './vocal-set';

export type GradeTake = Take;
export type GradeBark = `${CharacterId}-grade-${GradeLetter}-${GradeTake}`;

export const GRADE_CALLOUT_CHARACTERS: readonly CharacterId[] = ['neon', 'ginger', 'cherry', 'sage', 'cadence'];
export const GRADE_CALLOUT_GRADES: readonly GradeLetter[] = ['S', 'A', 'B', 'C', 'D'];
export const GRADE_CALLOUT_TAKES: readonly GradeTake[] = TAKES;
export const GRADE_CALLOUT_STORAGE_KEY = 'fourbeat-grade-callouts-v1';

const GRADE_BARK = /^([a-z]+)-grade-([SABCD])-([123])$/;

/** File for a grade callout bark name, or null for any other bark. */
export function gradeCalloutSrc(name: string): string | null {
  const match = GRADE_BARK.exec(name);
  return match ? `./audio/grades/${match[1]}-${match[2]}-${match[3]}.mp3` : null;
}

/** One bag per dancer and grade. State lives in memory and is mirrored to localStorage. */
export class GradeCalloutShuffle {
  private readonly bags: TakeBags;

  constructor(store: BagStore | null = null, random: () => number = Math.random) {
    this.bags = new TakeBags(GRADE_CALLOUT_STORAGE_KEY, store, random);
  }

  next(id: CharacterId, grade: GradeLetter): GradeBark | null {
    if (!GRADE_CALLOUT_CHARACTERS.includes(id) && !(id === 'drifa' && drifaGradeCalloutsReady())) return null;
    return `${id}-grade-${grade}-${this.bags.next(`${id}-${grade}`)}`;
  }
}
