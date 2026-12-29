export type Difficulty = 'chill' | 'normal' | 'hard';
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

export interface Note {
  time: number;
  lane: number;
  judged: boolean;
  skipped: boolean;
  judgement?: JudgementName;
  judgedAt?: number;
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
  /** Presses that hit no note. Absent until the first one. */
  stray?: number;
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
