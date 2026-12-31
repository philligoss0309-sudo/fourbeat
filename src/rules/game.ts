import type { Difficulty, Flick, GlidePart, JudgementName, Mode, Note, ScoreState, Windows } from './types';
import type { HitSample } from '../versions/v12';
import { WINDOWS, emptyScore } from './types';
import { BASE_SCORE, GROOVE_DELTA, scoreMultiplier } from './scoring';
import { ROOMY_SECONDS } from '../stage/feel';
import { HOLD_BASE, HOLD_GROOVE, DROP_GROOVE, HOLD_SLIP, HOLD_TAIL, noteEnd } from './holds';
import { flickTakes, flickWindows, GLIDE_EARLY, GLIDE_LATE, type SwipeDir } from './swipes';

export { BASE_SCORE, scoreMultiplier };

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
  /** Set when this was a Swipe or Slam note. */
  flick?: Flick;
  /** Set when this was a bead of a Glide. */
  glide?: GlidePart;
}

/**
 * Optional scoring rules for one run (tour mode). They change points, groove and what a miss costs.
 * They never see or change the timing windows. Without rules a run scores exactly as before.
 */
export interface RunRules {
  startGroove: number;
  startCombo: number;
  begin(notes: readonly Note[]): void;
  /** Points and groove gained for a hit. `combo` already includes this hit. */
  hit(note: Note, name: Exclude<JudgementName, 'miss'>, combo: number, groove: number): { points: number; groove: number };
  /** Groove lost (0 or more) and the streak that survives. */
  miss(note: Note, combo: number, groove: number): { loss: number; combo: number };
  /** Groove lost to a press that hit nothing, and the streak that survives. */
  stray(combo: number, broke: boolean): { loss: number; combo: number };
  /** A hold kept to its end. */
  holdDone(note: Note, combo: number, groove: number): { points: number; groove: number };
  /** A hold let go early: groove lost (0 or more) and the streak that survives. */
  holdDrop(note: Note, combo: number): { loss: number; combo: number };
  /** Groove lost to time passing. */
  drain(chartTime: number): number;
  /** Groove just reached 0. Return a groove above 0 to keep playing. */
  rescue(): number;
}

/** A hold that just ended. `at` is the wall clock, so each one can be shown once. */
export interface HoldEvent {
  lane: number;
  done: boolean;
  at: number;
  /** The streak that ended with it, or 0. */
  broken: number;
  groove: number;
}

function milestoneOf(combo: number): number {
  if (combo === 10 || combo === 25 || combo === 50 || combo === 100) return combo;
  return 0;
}

/** The song keeps playing this long after the last note, and the results follow 0.75 s later. */
export const TAIL_SECONDS = 3.25;

/** Where a run ends: with the song, or soon after its last note when the song goes on without any. */
export function runEnd(notes: readonly Note[], duration: number): number {
  const last = notes.length ? lastEnd(notes) : undefined;
  return last === undefined ? duration : Math.min(duration, last + TAIL_SECONDS);
}

/** When the last note is over, counting holds to their ends. */
function lastEnd(notes: readonly Note[]): number {
  let end = 0;
  for (const note of notes) end = Math.max(end, noteEnd(note));
  return end;
}

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

function clearNote(note: Note): void {
  note.judgement = undefined;
  note.judgedAt = undefined;
  note.held = undefined;
}

/** One judged note in the run's log: its judgement, what it pays when that is more than one note, and `t` for a hold's tail. */
export const noteToken = (note: Note, name: JudgementName): string => `${LOG_LETTER[name]}${note.worth ?? ''}${note.tail ? 't' : ''}`;
const LOG_LETTER: Record<JudgementName, string> = { perfect: 'p', great: 'g', good: 'o', miss: 'm' };

export class Run {
  notes: Note[] = [];
  score: ScoreState = emptyScore();
  status: 'idle' | 'playing' | 'paused' | 'results' = 'idle';
  bpm = 120;
  /** Where this run ends, which can be before the end of the music file. */
  duration = 0;
  private songLength = 0;
  difficulty: Difficulty = 'normal';
  mode: Mode = 'synth';
  lastJudge: JudgeEvent | null = null;
  onFinish: (() => void) | null = null;
  noFail = false;
  /** Trial of wider windows. Never applies under `rules`, so Tour keeps its balance. */
  roomy = false;
  hitSamples: HitSample[] = [];
  /** Everything that moved the score, in order. `src/scores/log.ts` works the score out again from it. */
  log: string[] = [];
  /** How early or late each note in `log` was hit, in ms, for the leaderboard server. */
  get times(): string {
    return this.hitSamples.map((hit) => Math.round(hit.deltaMs)).join(',');
  }
  /** Tour mode only. Null everywhere else. */
  rules: RunRules | null = null;
  /** The groove ran out under `rules`, which ends the run early. */
  failed = false;
  /** The last hold to end, kept apart from `lastJudge` so neither hides the other. */
  lastHold: HoldEvent | null = null;
  /** The hold under way in each lane, and the song time the lane was last known to be pressed. */
  private holds: Array<{ note: Note; seen: number; auto: boolean } | null> = [null, null, null, null];
  private end = 0;
  private cursor = 0;

  load(notes: Note[], opts: { bpm: number; duration: number; difficulty: Difficulty; mode: Mode }): void {
    this.notes = notes;
    this.end = lastEnd(notes);
    this.clearHolds();
    this.score = emptyScore();
    this.cursor = 0;
    this.bpm = opts.bpm;
    this.songLength = opts.duration;
    this.duration = runEnd(notes, opts.duration);
    this.difficulty = opts.difficulty;
    this.mode = opts.mode;
    this.lastJudge = null;
    this.hitSamples = [];
    this.log = [];
    this.applyRulesStart();
    this.status = 'playing';
  }

  private clearHolds(): void {
    this.reached.clear();
    this.holds = [null, null, null, null];
    this.lastHold = null;
  }

  private applyRulesStart(): void {
    this.failed = false;
    if (!this.rules) return;
    this.rules.begin(this.notes);
    this.score.groove = this.rules.startGroove;
    this.score.combo = this.rules.startCombo;
    this.score.maxCombo = this.rules.startCombo;
  }

  /** Under rules, an empty groove ends the run unless something rescues it. */
  private settleGroove(): void {
    if (!this.rules || this.failed || this.score.groove > 0) return;
    const saved = this.rules.rescue();
    if (saved > 0) this.score.groove = Math.min(100, saved);
    else {
      this.score.groove = 0;
      this.failed = true;
    }
  }

  private endIfFailed(): boolean {
    if (!this.failed) return false;
    if (this.status === 'playing') {
      this.status = 'results';
      this.onFinish?.();
    }
    return true;
  }

  /** Swap in the next set of notes mid-run, keeping score, combo and groove. Used by the tutorial. */
  replaceNotes(notes: Note[]): void {
    this.notes = notes;
    this.end = lastEnd(notes);
    this.clearHolds();
    this.duration = this.songLength; // lessons come and go, and the song loops under them
    this.cursor = 0;
    this.hitSamples = [];
    this.log = [];
  }

  /** Reset the current chart to 0:00 in place without regenerating notes or reloading source media. */
  reset(): void {
    this.clearHolds();
    this.score = emptyScore();
    this.cursor = 0;
    this.lastJudge = null;
    this.hitSamples = [];
    this.log = [];
    for (const note of this.notes) {
      note.judged = false;
      note.skipped = false;
      clearNote(note);
    }
    this.applyRulesStart();
    this.status = 'playing';
  }

  windows(): Windows {
    const w = windowsFor(this.mode, this.difficulty);
    if (!this.roomy || this.rules) return w;
    return { perfect: w.perfect + ROOMY_SECONDS, great: w.great + ROOMY_SECONDS, good: w.good + ROOMY_SECONDS };
  }

  private windowsOf(note: Note): Windows {
    if (note.glide) return { ...this.windows(), good: Math.max(this.windows().good, GLIDE_LATE) };
    return note.flick ? flickWindows(note.flick, this.windows()) : this.windows();
  }

  /** `pressed` is which lanes are down now. Holds need it; leave it out and they are let go. */
  update(chartTime: number, pressed: readonly boolean[] = []): void {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return;
    this.settleGlides(chartTime);
    while (this.cursor < this.notes.length) {
      const note = this.notes[this.cursor];
      if (!note || note.time >= chartTime - this.windowsOf(note).good) break;
      if (!note.judged && !note.skipped && !this.reached.has(note)) this.apply(note, 'miss', 0);
      this.cursor += 1;
      if (this.failed) break;
    }
    if (!this.failed) this.updateHolds(chartTime, pressed);
    if (this.rules && !this.failed) {
      const drained = this.rules.drain(chartTime);
      if (drained > 0) {
        this.score.groove = Math.max(0, this.score.groove - drained);
        this.settleGroove();
      }
    }
    if (this.endIfFailed()) return;
    if (!this.notes.length) return;
    if (chartTime > Math.max(this.end, this.duration) + 0.75) this.finish(chartTime);
  }

  private updateHolds(chartTime: number, pressed: readonly boolean[]): void {
    for (let lane = 0; lane < 4; lane += 1) {
      const hold = this.holds[lane];
      if (!hold) continue;
      if (pressed[lane] || hold.auto) hold.seen = Math.max(hold.seen, chartTime);
      const end = noteEnd(hold.note);
      if (hold.seen >= end - HOLD_TAIL) {
        // Safe already, but it stays on the board until its end reaches the target.
        if (chartTime >= end) this.settleHold(lane, true);
      } else if (chartTime - hold.seen > HOLD_SLIP) this.settleHold(lane, false);
      if (this.failed) return;
    }
  }

  /** After a pause the fingers are off the lanes, so give them time to come back. */
  easeHolds(chartTime: number, seconds = 1): void {
    for (const hold of this.holds) if (hold) hold.seen = Math.max(hold.seen, chartTime + seconds - HOLD_SLIP);
  }

  private settleHold(lane: number, done: boolean): void {
    const hold = this.holds[lane];
    if (!hold) return;
    this.holds[lane] = null;
    hold.note.held = done ? 'done' : 'dropped';
    const s = this.score;
    let broken = 0;
    this.log.push(done ? 'H' : 'D');
    if (done) {
      s.held = (s.held ?? 0) + 1;
      this.payHold(hold.note);
    } else {
      s.dropped = (s.dropped ?? 0) + 1;
      const previous = s.combo;
      const cost = this.rules ? this.rules.holdDrop(hold.note, previous) : { loss: this.noFail ? DROP_GROOVE / 2 : DROP_GROOVE, combo: 0 };
      s.combo = cost.combo;
      s.groove = Math.max(!this.rules && this.noFail ? 20 : 0, s.groove - cost.loss);
      broken = previous >= 8 && s.combo === 0 ? previous : 0;
      this.settleGroove();
    }
    this.lastHold = { lane, done, at: clock(), broken, groove: s.groove };
  }

  private payHold(note: Note): void {
    const s = this.score;
    const gain = this.rules
      ? this.rules.holdDone(note, s.combo, s.groove)
      : { points: HOLD_BASE * scoreMultiplier(s.combo, s.groove), groove: HOLD_GROOVE };
    s.groove = Math.max(0, Math.min(100, s.groove + gain.groove));
    s.score += Math.round(gain.points);
  }

  tryHit(lane: number, chartTime: number): JudgementName | null {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return null;
    this.touchGlide(lane, chartTime);
    const windows = this.windows();
    let best: Note | null = null;
    let bestDelta = Infinity;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const note = this.notes[i];
      if (note.time > chartTime + windows.good) break;
      if (note.judged || note.skipped || note.flick || note.glide || note.lane !== lane) continue;
      const delta = Math.abs(note.time - chartTime);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = note;
      }
    }
    if (!best || bestDelta > windows.good) return null;
    const name = classify(bestDelta, windows);
    if (!name) return null;
    // A press that starts the next note in this lane ends the hold before it.
    if (this.holds[lane]) this.settleHold(lane, this.holds[lane]!.seen >= noteEnd(this.holds[lane]!.note) - HOLD_TAIL);
    this.apply(best, name, chartTime - best.time);
    if (best.hold) this.startHold(best, chartTime, false);
    this.endIfFailed();
    return name;
  }

  /** Beads already reached by a finger, waiting for their moment so the run sounds in time. */
  private reached = new Set<Note>();

  /** A finger, key or button is in this lane now. It reaches the bead there, once the one before it was reached. */
  touchGlide(lane: number, chartTime: number): void {
    if (this.status !== 'playing') return;
    for (let i = this.cursor; i < this.notes.length; i += 1) {
      const note = this.notes[i]!;
      if (note.time > chartTime + 1.5) return;
      const glide = note.glide;
      if (!glide || note.lane !== lane || note.judged || note.skipped || this.reached.has(note)) continue;
      if (chartTime < glide.from - GLIDE_EARLY || chartTime > note.time + GLIDE_LATE) continue;
      const before = glide.i ? this.notes[i - 1] : null;
      // A bead that was missed doesn't lock the rest of the run.
      if (before?.glide && !before.judged && !this.reached.has(before)) continue;
      this.reached.add(note);
      return;
    }
  }

  /** A swipe key or a stick plays the whole run at once, when pushed as it starts. */
  private carryGlide(dir: SwipeDir, chartTime: number): void {
    const way = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
    const first = this.notes.find((note) => note.glide?.i === 0 && note.glide.dir === way && Math.abs(note.time - chartTime) <= GLIDE_EARLY);
    if (first) for (const note of this.notes) if (!note.judged && !note.skipped && note.glide?.from === first.time) this.reached.add(note);
  }

  /** Plays each reached bead when its time comes, one per frame so every one is seen and heard. */
  private settleGlides(chartTime: number): void {
    if (!this.reached.size) return;
    for (const note of this.reached) {
      if (note.judged || note.skipped || !note.glide) this.reached.delete(note);
      else if (note.time <= chartTime) {
        this.reached.delete(note);
        this.apply(note, 'perfect', 0);
        return;
      }
    }
  }

  /** True when this song has Swipe or Slam notes. */
  get hasFlicks(): boolean {
    return this.notes.some((note) => note.flick || note.glide);
  }

  /** Plays the nearest Swipe or Slam that takes this direction. A swipe that fits nothing costs nothing. */
  swipe(dir: SwipeDir, chartTime: number, carry = false): JudgementName | null {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return null;
    if (carry) this.carryGlide(dir, chartTime);
    let best: Note | null = null;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const note = this.notes[i]!;
      if (note.time > chartTime + 0.5) break;
      if (!note.flick || note.judged || note.skipped || !flickTakes(note.flick, dir)) continue;
      if (!best || Math.abs(note.time - chartTime) < Math.abs(best.time - chartTime)) best = note;
    }
    if (!best) return null;
    const name = classify(Math.abs(best.time - chartTime), this.windowsOf(best));
    if (!name) return null;
    this.apply(best, name, chartTime - best.time);
    this.endIfFailed();
    return name;
  }

  /** Around a Swipe, Slam or Glide a finger lands and crosses lanes to make the move, so those presses are not stray. */
  nearFlick(chartTime: number): boolean {
    return this.notes.some((note) => note.flick && !note.skipped && note.time > chartTime - 0.3 && note.time < chartTime + 0.35) || this.nearGlide(chartTime);
  }

  nearGlide(chartTime: number): boolean {
    return this.notes.some((note) => note.glide?.i === 0 && !(note.skipped && note.glide.to < chartTime) && chartTime > note.glide.from - 0.3 && chartTime < note.glide.to + 0.22);
  }

  private startHold(note: Note, chartTime: number, auto: boolean): void {
    note.held = 'on';
    this.holds[note.lane] = { note, seen: chartTime, auto };
  }

  /** True while a hold runs down this lane, or the rest of one that was let go. */
  private onHold(lane: number, chartTime: number): boolean {
    if (this.holds[lane]) return true;
    return this.notes.some((n) => n.lane === lane && n.held === 'dropped' && chartTime < noteEnd(n) + 0.1);
  }

  /**
   * A finger slid into this lane. It can hit a note like a press, but never costs groove or the streak.
   * An empty slide still counts as a stray press, so rubbing across the lanes can't play a song.
   */
  slideInto(lane: number, chartTime: number): JudgementName | null {
    const hit = this.tryHit(lane, chartTime);
    if (!hit && this.nearFlick(chartTime)) return null;
    const first = this.notes.find((note) => !note.skipped);
    if (!hit && this.status === 'playing' && first && chartTime >= first.time - 0.15) {
      this.score.stray = (this.score.stray ?? 0) + 1;
      this.log.push('S');
    }
    return hit;
  }

  /**
   * Empty-lane mash. Drops groove and shatters a real streak, without counting
   * as a chart miss. A tap aimed at a nearby note in this lane is left alone,
   * so one early or late attempt is not punished twice.
   */
  whiff(lane: number, chartTime: number): void {
    if (this.status !== 'playing' || !Number.isFinite(chartTime)) return;
    if (this.onHold(lane, chartTime)) return; // catching a hold again after a slip
    if (this.nearFlick(chartTime)) return;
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
    this.log.push(aimed ? 'S' : 'W');
    if (aimed) return;
    let broken = this.score.combo >= 8 ? this.score.combo : 0;
    if (this.rules) {
      const cost = this.rules.stray(this.score.combo, broken > 0);
      if (cost.combo > 0) broken = 0;
      if (broken > 0 || cost.combo > 0) this.score.combo = cost.combo;
      this.score.groove = Math.max(0, this.score.groove - cost.loss);
      this.settleGroove();
    } else if (broken > 0) {
      this.score.combo = 0;
      this.score.score = Math.max(0, this.score.score - Math.min(400, broken * 20));
    }
    const minGroove = this.noFail ? 20 : 0;
    if (!this.rules) this.score.groove = Math.max(minGroove, Math.min(100, this.score.groove - (broken > 0 ? 14 : 6)));
    this.lastJudge = {
      name: 'miss',
      at: clock(),
      combo: this.score.combo,
      lane,
      broken,
      milestone: 0,
      groove: this.score.groove,
      empty: true,
      timingDelta: 0,
    };
    this.endIfFailed();
  }

  /** Auto-Play Showcase exact hit: applies a clean Perfect without altering chart timing. */
  hitExact(note: Note): void {
    if (this.status !== 'playing' || note.judged || note.skipped) return;
    this.apply(note, 'perfect', 0);
    if (note.hold) this.startHold(note, note.time, true);
  }

  /** A note judged somewhere else, by the game of the player who played it. */
  settle(note: Note, name: JudgementName): void {
    if (this.status === 'playing' && !note.judged && !note.skipped) this.apply(note, name, 0);
  }

  /** Practice A-B section loop seek: resets notes from chartTime onward without wiping groove. */
  seekLoop(chartTime: number): void {
    this.clearHolds();
    this.lastJudge = null;
    const cutoff = Math.max(0, chartTime - 0.02);
    for (const note of this.notes) {
      clearNote(note);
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
    this.clearHolds();
    this.score = emptyScore();
    this.lastJudge = null;
    this.hitSamples = [];
    this.log = [];
    const cutoff = chartTime - this.windows().good;
    for (const note of this.notes) {
      clearNote(note);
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
    for (let lane = 0; lane < 4; lane += 1) this.settleHold(lane, true); // the song ended under it
    this.onFinish?.();
  }

  private apply(note: Note, name: JudgementName, timingDelta: number): void {
    note.judged = true;
    note.skipped = false;
    note.judgement = name;
    note.judgedAt = clock();
    this.hitSamples.push({
      time: note.time,
      deltaMs: Math.round(timingDelta * 1000 * 10) / 10,
      judgement: name,
      lane: note.lane,
    });
    this.log.push(noteToken(note, name));
    const previous = this.score.combo;
    if (this.rules) {
      if (name === 'miss') {
        const cost = this.rules.miss(note, previous, this.score.groove);
        this.score.miss += 1;
        this.score.combo = cost.combo;
        this.score.groove = Math.max(0, this.score.groove - cost.loss);
      } else {
        this.score[name] += 1;
        this.score.combo += 1;
        this.score.maxCombo = Math.max(this.score.maxCombo, this.score.combo);
        const gain = this.rules.hit(note, name, this.score.combo, this.score.groove);
        this.score.groove = Math.max(0, Math.min(100, this.score.groove + gain.groove));
        this.score.score += Math.round(gain.points);
      }
      this.settleGroove();
    } else if (name === 'miss') {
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
      this.score.score += Math.round(BASE_SCORE[name] * (note.worth ?? 1) * scoreMultiplier(this.score.combo, this.score.groove));
    }
    if (note.tail && name !== 'miss') this.payHold(note);
    this.lastJudge = {
      name,
      at: note.judgedAt,
      combo: this.score.combo,
      lane: note.lane,
      broken: name === 'miss' && previous >= 8 && this.score.combo === 0 ? previous : 0,
      milestone: name === 'miss' ? 0 : milestoneOf(this.score.combo),
      groove: this.score.groove,
      empty: false,
      timingDelta,
      ...(note.glide ? { glide: note.glide } : {}),
      ...(note.flick ? { flick: note.flick } : {}),
    };
  }
}
