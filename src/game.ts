import type { Difficulty, JudgementName, Mode, Note, ScoreState, Windows } from './types';
import { HOLD_GRACE, WINDOWS, emptyScore, holdLength } from './types';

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
}

export interface HoldEvent {
  kind: 'complete' | 'break';
  at: number;
  lane: number;
  combo: number;
  broken: number;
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
  lastHold: HoldEvent | null = null;
  onFinish: (() => void) | null = null;
  private cursor = 0;
  private held = [false, false, false, false];

  load(notes: Note[], opts: { bpm: number; duration: number; difficulty: Difficulty; mode: Mode }): void {
    this.notes = notes;
    this.score = emptyScore();
    this.cursor = 0;
    this.bpm = opts.bpm;
    this.duration = opts.duration;
    this.difficulty = opts.difficulty;
    this.mode = opts.mode;
    this.lastJudge = null;
    this.lastHold = null;
    this.held = [false, false, false, false];
    this.status = 'playing';
  }

  holdingLane(lane: number): boolean {
    return this.notes.some((note) => note.holding && note.lane === lane);
  }

  windows(): Windows {
    return windowsFor(this.mode, this.difficulty);
  }

  update(chartTime: number, pressed?: boolean[]): void {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return;
    if (pressed) {
      for (let lane = 0; lane < 4; lane++) this.held[lane] = Boolean(pressed[lane]);
    }
    const windows = this.windows();
    while (this.cursor < this.notes.length) {
      const note = this.notes[this.cursor];
      if (!note || note.time >= chartTime - windows.good) break;
      if (!note.judged && !note.skipped) this.apply(note, 'miss');
      this.cursor += 1;
    }
    this.advanceHolds(chartTime);
    if (!this.notes.length) return;
    let last = this.duration;
    for (const note of this.notes) last = Math.max(last, note.time + holdLength(note));
    if (chartTime > last + 0.75) this.finish(chartTime);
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
    if (holdLength(best) > 0) {
      best.holding = true;
      best.holdBroken = false;
      best.holdDone = false;
      best.holdTick = 0;
      this.held[best.lane] = true;
    }
    return name;
  }

  /** Finger or key lifted. A release inside the grace window still finishes the hold. */
  release(lane: number, chartTime: number): void {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return;
    this.held[lane] = false;
    const note = this.notes.find((item) => item.holding && item.lane === lane);
    if (!note) return;
    const tail = note.time + holdLength(note);
    if (chartTime >= tail - HOLD_GRACE) this.completeHold(note);
    else this.breakHold(note);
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
    this.score.groove = Math.max(0, Math.min(100, this.score.groove - (broken > 0 ? 14 : 6)));
    this.lastJudge = {
      name: 'miss',
      at: typeof performance !== 'undefined' ? performance.now() : 0,
      combo: this.score.combo,
      lane,
      broken,
      milestone: 0,
      groove: this.score.groove,
      empty: true,
    };
  }

  /** Drop the current score and skip notes that are already behind the playhead. */
  seek(chartTime: number): void {
    this.score = emptyScore();
    this.lastJudge = null;
    this.lastHold = null;
    this.held = [false, false, false, false];
    const cutoff = chartTime - this.windows().good;
    for (const note of this.notes) {
      note.judgement = undefined;
      note.judgedAt = undefined;
      note.holding = false;
      note.holdBroken = false;
      note.holdDone = false;
      note.holdTick = 0;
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
      if (note.holding) {
        if (this.held[note.lane] || chartTime >= note.time + holdLength(note) - HOLD_GRACE) this.completeHold(note);
        else this.breakHold(note);
      }
      if (note.judged || note.skipped) continue;
      if (note.time <= chartTime + windows.good) this.apply(note, 'miss');
      else {
        note.judged = true;
        note.skipped = true;
      }
    }
    this.onFinish?.();
  }

  private advanceHolds(chartTime: number): void {
    for (const note of this.notes) {
      if (!note.holding) continue;
      const tail = note.time + holdLength(note);
      const held = this.held[note.lane] === true;
      if (!held && chartTime < tail - HOLD_GRACE) {
        this.breakHold(note);
        continue;
      }
      if (chartTime >= tail || (!held && chartTime >= tail - HOLD_GRACE)) {
        this.completeHold(note);
        continue;
      }
      this.tickHold(note, chartTime);
    }
  }

  private tickHold(note: Note, chartTime: number): void {
    const step = 30 / Math.max(1, this.bpm);
    const tail = note.time + holdLength(note);
    let tick = note.holdTick ?? 0;
    while (note.time + (tick + 1) * step <= chartTime + 1e-4 && note.time + (tick + 1) * step < tail - 1e-4) {
      tick += 1;
      this.score.score += Math.round(40 * scoreMultiplier(this.score.combo, this.score.groove));
      this.score.groove = Math.min(100, this.score.groove + 0.8);
    }
    note.holdTick = tick;
  }

  private completeHold(note: Note): void {
    if (!note.holding) return;
    note.holding = false;
    note.holdDone = true;
    note.holdBroken = false;
    this.score.score += Math.round(280 * scoreMultiplier(this.score.combo, this.score.groove));
    this.score.groove = Math.min(100, this.score.groove + 3);
    this.lastHold = {
      kind: 'complete',
      at: typeof performance !== 'undefined' ? performance.now() : 0,
      lane: note.lane,
      combo: this.score.combo,
      broken: 0,
    };
  }

  private breakHold(note: Note): void {
    if (!note.holding) return;
    const previous = this.score.combo;
    note.holding = false;
    note.holdBroken = true;
    note.holdDone = false;
    this.score.combo = 0;
    this.score.groove = Math.max(0, this.score.groove - 8);
    this.lastHold = {
      kind: 'break',
      at: typeof performance !== 'undefined' ? performance.now() : 0,
      lane: note.lane,
      combo: 0,
      broken: previous >= 8 ? previous : 0,
    };
  }

  private apply(note: Note, name: JudgementName): void {
    note.judged = true;
    note.skipped = false;
    note.judgement = name;
    note.judgedAt = typeof performance !== 'undefined' ? performance.now() : 0;
    const previous = this.score.combo;
    if (name === 'miss') {
      this.score.miss += 1;
      this.score.combo = 0;
      this.score.groove = Math.max(0, this.score.groove + GROOVE_DELTA.miss);
      if (previous >= 8) this.score.score = Math.max(0, this.score.score - Math.min(800, previous * 40));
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
    };
  }
}
