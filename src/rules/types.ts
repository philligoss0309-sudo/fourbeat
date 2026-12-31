export type Difficulty = 'chill' | 'normal' | 'hard' | 'expert';
export const DIFFICULTIES: readonly Difficulty[] = ['chill', 'normal', 'hard', 'expert'];
export const DIFFICULTY_NAME: Record<Difficulty, string> = { chill: 'Chill', normal: 'Normal', hard: 'Hard', expert: 'Expert' };
export const isDifficulty = (value: unknown): value is Difficulty => (DIFFICULTIES as readonly unknown[]).includes(value);
export type VocalChartDifficulty = 'easy' | 'normal' | 'hard' | 'expert';
export type Mode = 'synth' | 'youtube' | 'soundcloud';
export type JudgementName = 'perfect' | 'great' | 'good' | 'miss';
export type GradeLetter = 'S' | 'A' | 'B' | 'C' | 'D';
export type TrackId =
  | 'neon-01'
  | 'neon-02'
  | 'neon-03'
  | 'ginger-01'
  | 'ginger-02'
  | 'ginger-03'
  | 'cherry-01'
  | 'cherry-02'
  | 'cherry-03'
  | 'sage-01'
  | 'sage-02'
  | 'sage-03'
  | 'cadence-01'
  | 'cadence-02'
  | 'cadence-03'
  | 'drifa-01'
  | 'drifa-02'
  | 'drifa-03';

/** The move a Swipe or Slam note asks for. A slam is a swipe up across the whole board. */
export type Flick = 'left' | 'right' | 'up' | 'slam';

/** One bead of a Glide: a quick run across neighbouring lanes, played by sliding over them. */
export interface GlidePart {
  /** Time of the first and last bead. */
  from: number;
  to: number;
  dir: 1 | -1;
  /** Place in the run, from 0, and how many beads it has. */
  i: number;
  n: number;
}

export interface Note {
  time: number;
  lane: number;
  judged: boolean;
  skipped: boolean;
  judgement?: JudgementName;
  judgedAt?: number;
  /** Seconds to keep the lane pressed after `time`. Absent on a plain note. */
  hold?: number;
  /** A hold turned into a tap for thumbs. The hit pays what finishing the hold would have paid. */
  tail?: boolean;
  /** Where a hold stands once its start was hit. */
  held?: 'on' | 'done' | 'dropped';
  /** Only a move this way plays the note. Absent on notes played by a press. */
  flick?: Flick;
  /** Set on every bead of a Glide. Touching the lane plays it, with loose timing. */
  glide?: GlidePart;
  /** How many notes' points this one pays, when it took the place of its neighbours. Absent means one. */
  worth?: number;
}

export interface Windows {
  perfect: number;
  great: number;
  good: number;
}

export const WINDOWS: Record<Difficulty, Windows> = {
  chill: { perfect: 0.055, great: 0.11, good: 0.16 },
  normal: { perfect: 0.04, great: 0.085, good: 0.13 },
  hard: { perfect: 0.03, great: 0.065, good: 0.1 },
  // Expert is harder because of its notes, not because it is stricter.
  expert: { perfect: 0.03, great: 0.065, good: 0.1 },
};

export const APPROACH: Record<Difficulty, number> = {
  chill: 1.5,
  normal: 1.16,
  hard: 0.9,
  expert: 0.9,
};

export interface ScoreState {
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  /** Presses that hit no note. Absent until the first one. */
  stray?: number;
  /** Hold notes kept to the end, and let go early. Absent until the first one. */
  held?: number;
  dropped?: number;
  /** 0–100. Hits raise it, misses and empty mashes drop it. */
  groove: number;
}

export const GROOVE_START = 60;

export function emptyScore(): ScoreState {
  return { score: 0, combo: 0, maxCombo: 0, perfect: 0, great: 0, good: 0, miss: 0, groove: GROOVE_START };
}

export interface Accent {
  time: number;
  kind: 'kick' | 'snare' | 'hat' | 'bass' | 'lead';
  strong: boolean;
}

export interface MusicEvent {
  time: number;
  kind: 'kick' | 'snare' | 'hat' | 'openhat' | 'bass' | 'lead' | 'click';
  midi?: number;
  dur?: number;
  strong?: boolean;
  bright?: boolean;
}

