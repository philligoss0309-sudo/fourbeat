import type { Difficulty, JudgementName, Mode, Note, ScoreState, Windows } from './types';
import type { HitSample } from './v12';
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
  /** Combo that just shattered. Zero when the streak was already short. */
  broken: number;
  /** 10, 25, 50, or 100 when this hit lands on that streak. */
  milestone: number;
  groove: number;
  /** Empty-lane mash. It stings, and it is not an accuracy miss. */
  empty: boolean;
  /** Signed hit timing delta in seconds (chartTime - note.time). Negative = early/FAST, positive = late/SLOW. */
  timingDelta: number;
}

const GROOVE_DELTA: Record<JudgementName, number> = {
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

function milestoneOf(combo: number): number {
  if (combo === 10 || combo === 25 || combo === 50 || combo === 100) return combo;
  return 0;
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
  noFail = false;
  hitSamples: HitSample[] = [];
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
    this.hitSamples = [];
    this.status = 'playing';
  }

  /** Swap in the next set of notes mid-run, keeping score, combo and groove. Used by the tutorial. */
  replaceNotes(notes: Note[]): void {
    this.notes = notes;
    this.cursor = 0;
    this.hitSamples = [];
  }

  /** Reset the current chart to 0:00 in place without regenerating notes or reloading source media. */
  reset(): void {
    this.score = emptyScore();
    this.cursor = 0;
    this.lastJudge = null;
    this.hitSamples = [];
    for (const note of this.notes) {
      note.judged = false;
      note.skipped = false;
      note.judgement = undefined;
      note.judgedAt = undefined;
    }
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
      if (!note || note.time >= chartTime - windows.good) break;
      if (!note.judged && !note.skipped) this.apply(note, 'miss', 0);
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
    this.apply(best, name, chartTime - best.time);
    return name;
  }

  /**
   * Empty-lane mash. Drops groove and shatters a real streak, without counting
   * as a chart miss. A tap aimed at a nearby note in this lane is left alone,
   * so one early or late attempt is not punished twice.
   */
  whiff(lane: number, chartTime: number): void {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return;
    const first = this.notes.find((note) => !note.skipped);
    if (!first || chartTime < first.time - 0.15) return;
    this.score.stray = (this.score.stray ?? 0) + 1; // counted even near a note; see grade.ts
    const windows = this.windows();
    const aimed = this.notes.some(
      (note) =>
        !note.judged &&
        !note.skipped &&
        note.lane === lane &&
        note.time > chartTime - windows.good - 0.05 &&
        note.time < chartTime + 0.3,
    );
    if (aimed) return;
    const broken = this.score.combo >= 8 ? this.score.combo : 0;
    if (broken > 0) {
      this.score.combo = 0;
      this.score.score = Math.max(0, this.score.score - Math.min(400, broken * 20));
    }
    const minGroove = this.noFail ? 20 : 0;
    this.score.groove = Math.max(minGroove, Math.min(100, this.score.groove - (broken > 0 ? 14 : 6)));
    this.lastJudge = {
      name: 'miss',
      at: typeof performance !== 'undefined' ? performance.now() : 0,
      combo: this.score.combo,
      lane,
      broken,
      milestone: 0,
      groove: this.score.groove,
      empty: true,
      timingDelta: 0,
    };
  }

  /** Auto-Play Showcase exact hit: applies a clean Perfect without altering chart timing. */
  hitExact(note: Note): void {
    if (this.status !== 'playing' || note.judged || note.skipped) return;
    this.apply(note, 'perfect', 0);
  }

  /** Practice A-B section loop seek: resets notes from chartTime onward without wiping groove. */
  seekLoop(chartTime: number): void {
    this.lastJudge = null;
    const cutoff = Math.max(0, chartTime - 0.02);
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

  /** Drop the current score and skip notes that are already behind the playhead. */
  seek(chartTime: number): void {
    this.score = emptyScore();
    this.lastJudge = null;
    this.hitSamples = [];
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
      if (note.time <= chartTime + windows.good) this.apply(note, 'miss', 0);
      else {
        note.judged = true;
        note.skipped = true;
      }
    }
    this.onFinish?.();
  }

  private apply(note: Note, name: JudgementName, timingDelta: number): void {
    note.judged = true;
    note.skipped = false;
    note.judgement = name;
    note.judgedAt = typeof performance !== 'undefined' ? performance.now() : 0;
    this.hitSamples.push({
      time: note.time,
      deltaMs: Math.round(timingDelta * 1000 * 10) / 10,
      judgement: name,
      lane: note.lane,
    });
    const previous = this.score.combo;
    if (name === 'miss') {
      this.score.miss += 1;
      this.score.combo = 0;
      const minGroove = this.noFail ? 20 : 0;
      const drop = this.noFail ? Math.round(GROOVE_DELTA.miss * 0.5) : GROOVE_DELTA.miss;
      this.score.groove = Math.max(minGroove, this.score.groove + drop);
      if (!this.noFail && previous >= 8) this.score.score = Math.max(0, this.score.score - Math.min(800, previous * 40));
    } else {
      this.score[name] += 1;
      this.score.combo += 1;
      this.score.maxCombo = Math.max(this.score.maxCombo, this.score.combo);
      this.score.groove = Math.min(100, this.score.groove + GROOVE_DELTA[name]);
      this.score.score += Math.round(BASE_SCORE[name] * scoreMultiplier(this.score.combo, this.score.groove));
    }
    this.lastJudge = {
      name,
      at: note.judgedAt,
      combo: this.score.combo,
      lane: note.lane,
      broken: name === 'miss' && previous >= 8 ? previous : 0,
      milestone: name === 'miss' ? 0 : milestoneOf(this.score.combo),
      groove: this.score.groove,
      empty: false,
      timingDelta,
    };
  }
}
