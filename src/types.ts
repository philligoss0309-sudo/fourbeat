export type Difficulty = 'chill' | 'normal' | 'hard';
export type Mode = 'synth' | 'youtube';
export type JudgementName = 'perfect' | 'great' | 'good' | 'miss';
export type GradeLetter = 'S' | 'A' | 'B' | 'C' | 'D';
export type TrackId = 'atrial' | 'night' | 'overdrive';

export interface Note {
  time: number;
  lane: number;
  judged: boolean;
  skipped: boolean;
  judgement?: JudgementName;
  judgedAt?: number;
  /** Seconds. Missing or 0 is a tap note. */
  duration?: number;
  holding?: boolean;
  holdBroken?: boolean;
  holdDone?: boolean;
  holdTick?: number;
}

/** Lift a thumb this close to the tail and the hold still completes. */
export const HOLD_GRACE = 0.13;

export function holdLength(note: Pick<Note, 'duration'>): number {
  return note.duration && note.duration > 0 ? note.duration : 0;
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
};

export const APPROACH: Record<Difficulty, number> = {
  chill: 1.5,
  normal: 1.16,
  hard: 0.9,
};

export interface ScoreState {
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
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

export const LANE_COLORS = ['#ff3d8a', '#2ee9ff', '#d6ff4a', '#b07cff'] as const;
export const LANE_KEYS = ['D', 'F', 'J', 'K'] as const;
export const LANE_ARROWS = ['←', '↓', '↑', '→'] as const;
