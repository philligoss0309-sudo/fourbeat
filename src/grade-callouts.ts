/**
 * Post-song grade callouts: one spoken line after a song, picked by the selected dancer and the
 * run's letter grade. Three takes per dancer and grade, dealt from a shuffle bag so all three play
 * before any repeats, and a new round never opens with the take that just played.
 */
import type { CharacterId } from './characters';
import type { GradeLetter } from './types';

export type GradeTake = 1 | 2 | 3;
export type GradeBark = `${CharacterId}-grade-${GradeLetter}-${GradeTake}`;

export const GRADE_CALLOUT_CHARACTERS: readonly CharacterId[] = ['neon', 'ginger', 'cherry', 'sage', 'cadence'];
export const GRADE_CALLOUT_GRADES: readonly GradeLetter[] = ['S', 'A', 'B', 'C', 'D'];
export const GRADE_CALLOUT_TAKES: readonly GradeTake[] = [1, 2, 3];
export const GRADE_CALLOUT_STORAGE_KEY = 'fourbeat-grade-callouts-v1';

const GRADE_BARK = /^([a-z]+)-grade-([SABCD])-([123])$/;

/** File for a grade callout bark name, or null for any other bark. */
export function gradeCalloutSrc(name: string): string | null {
  const match = GRADE_BARK.exec(name);
  return match ? `./audio/grades/${match[1]}-${match[2]}-${match[3]}.mp3` : null;
}

interface BagState {
  /** Takes still to play in this round, next one first. */
  left: GradeTake[];
  /** Take that played most recently. */
  last: GradeTake | null;
}

type BagStore = Pick<Storage, 'getItem' | 'setItem'>;

const isTake = (value: unknown): value is GradeTake => value === 1 || value === 2 || value === 3;

function shuffled(random: () => number): GradeTake[] {
  const takes = [...GRADE_CALLOUT_TAKES];
  for (let i = takes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [takes[i], takes[j]] = [takes[j]!, takes[i]!];
  }
  return takes;
}

/** One bag per dancer and grade. State lives in memory and is mirrored to localStorage. */
export class GradeCalloutShuffle {
  private bags: Record<string, BagState> = {};
  private readonly store: BagStore | null;
  private readonly random: () => number;

  constructor(store: BagStore | null = null, random: () => number = Math.random) {
    this.store = store;
    this.random = random;
    try {
      const saved: unknown = JSON.parse(store?.getItem(GRADE_CALLOUT_STORAGE_KEY) ?? '{}');
      if (!saved || typeof saved !== 'object') return;
      for (const [key, raw] of Object.entries(saved as Record<string, Partial<BagState> | null>)) {
        const left = Array.isArray(raw?.left) ? [...new Set(raw.left.filter(isTake))] : [];
        this.bags[key] = { left, last: isTake(raw?.last) ? raw.last : null };
      }
    } catch {
      this.bags = {};
    }
  }

  next(id: CharacterId, grade: GradeLetter): GradeBark | null {
    if (!GRADE_CALLOUT_CHARACTERS.includes(id)) return null;
    const bag = (this.bags[`${id}-${grade}`] ??= { left: [], last: null });
    if (bag.left.length === 0) {
      bag.left = shuffled(this.random);
      if (bag.left[0] === bag.last) bag.left.push(bag.left.shift()!);
    }
    const take = bag.left.shift()!;
    bag.last = take;
    try {
      this.store?.setItem(GRADE_CALLOUT_STORAGE_KEY, JSON.stringify(this.bags));
    } catch {
      /* private mode or full storage: the in-memory bag still works for this session */
    }
    return `${id}-grade-${grade}-${take}`;
  }
}
