import type { Difficulty, JudgementName, Mode, Note, ScoreState, Windows } from './types';
import { WINDOWS, emptyScore } from './types';

export function windowsFor(mode: Mode, difficulty: Difficulty): Windows {
  const base = WINDOWS[difficulty];
  if (mode !== 'youtube') return { ...base };
  return {
    perfect: base.perfect * 1.35,
    great: base.great * 1.5,
    good: base.good * 1.7,
  };
}

export function classify(deltaAbs: number, windows: Windows): JudgementName | null {
  if (deltaAbs <= windows.perfect) return 'perfect';
  if (deltaAbs <= windows.great) return 'great';
  if (deltaAbs <= windows.good) return 'good';
  return null;
}

export interface JudgeEvent {
  name: JudgementName;
  at: number;
  combo: number;
  lane: number;
}

const BASE_SCORE: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 1000,
  great: 700,
  good: 400,
};

export class Run {
  notes: Note[] = [];
  score: ScoreState = emptyScore();
  status: 'idle' | 'playing' | 'paused' | 'results' = 'idle';
  bpm = 120;
  duration = 0;
  difficulty: Difficulty = 'normal';
  mode: Mode = 'synth';
  lastJudge: JudgeEvent | null = null;
  onFinish: (() => void) | null = null;
  private cursor = 0;

  load(notes: Note[], opts: { bpm: number; duration: number; difficulty: Difficulty; mode: Mode }): void {
    this.notes = notes;
    this.score = emptyScore();
    this.cursor = 0;
    this.bpm = opts.bpm;
    this.duration = opts.duration;
    this.difficulty = opts.difficulty;
    this.mode = opts.mode;
    this.lastJudge = null;
    this.status = 'playing';
  }

  windows(): Windows {
    return windowsFor(this.mode, this.difficulty);
  }

  update(chartTime: number): void {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return;
    const windows = this.windows();
    while (this.cursor < this.notes.length) {
      const note = this.notes[this.cursor];
      if (note.time >= chartTime - windows.good) break;
      if (!note.judged && !note.skipped) this.apply(note, 'miss');
      this.cursor += 1;
    }
    if (!this.notes.length) return;
    const last = this.notes[this.notes.length - 1]?.time ?? 0;
    if (chartTime > Math.max(last, this.duration) + 0.75) this.finish(chartTime);
  }

  tryHit(lane: number, chartTime: number): JudgementName | null {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return null;
    const windows = this.windows();
    let best: Note | null = null;
    let bestDelta = Infinity;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const note = this.notes[i];
      if (note.time > chartTime + windows.good) break;
      if (note.judged || note.skipped || note.lane !== lane) continue;
      const delta = Math.abs(note.time - chartTime);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = note;
      }
    }
    if (!best || bestDelta > windows.good) return null;
    const name = classify(bestDelta, windows);
    if (!name) return null;
    this.apply(best, name);
    return name;
  }

  /** Drop the current score and skip notes that are already behind the playhead. */
  seek(chartTime: number): void {
    this.score = emptyScore();
    this.lastJudge = null;
    const cutoff = chartTime - this.windows().good;
    for (const note of this.notes) {
      note.judgement = undefined;
      note.judgedAt = undefined;
      if (note.time < cutoff) {
        note.judged = true;
        note.skipped = true;
      } else {
        note.judged = false;
        note.skipped = false;
      }
    }
    this.cursor = 0;
    while (this.cursor < this.notes.length && this.notes[this.cursor]?.skipped) this.cursor += 1;
  }

  finish(chartTime: number): void {
    if (this.status === 'results' || this.status === 'idle') return;
    this.status = 'results';
    const windows = this.windows();
    for (const note of this.notes) {
      if (note.judged || note.skipped) continue;
      if (note.time <= chartTime + windows.good) this.apply(note, 'miss');
      else {
        note.judged = true;
        note.skipped = true;
      }
    }
    this.onFinish?.();
  }

  private apply(note: Note, name: JudgementName): void {
    note.judged = true;
    note.skipped = false;
    note.judgement = name;
    note.judgedAt = typeof performance !== 'undefined' ? performance.now() : 0;
    if (name === 'miss') {
      this.score.miss += 1;
      this.score.combo = 0;
    } else {
      this.score[name] += 1;
      this.score.combo += 1;
      this.score.maxCombo = Math.max(this.score.maxCombo, this.score.combo);
      const mult = 1 + Math.min(this.score.combo, 200) / 200;
      this.score.score += Math.round(BASE_SCORE[name] * mult);
    }
    this.lastJudge = { name, at: note.judgedAt, combo: this.score.combo, lane: note.lane };
  }
}
