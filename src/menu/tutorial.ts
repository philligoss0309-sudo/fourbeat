/**
 * Tutorial mode: nine short lessons (eight on a touch screen, without holds) played over a real song.
 * TutorialCoach holds the lesson logic and knows nothing about the page, so it can be tested alone.
 * TutorialPanel draws the coach strip above the highway.
 */
import { linkGlide } from '../rules/swipes';
import type { Flick, JudgementName, Note, ScoreState, TrackId } from '../rules/types';

export const TUTORIAL_DONE_KEY = 'fourbeat-tutorial-v1';
/** Steady four-on-the-floor at 116 BPM, the easiest beat in the soundtrack to follow. */
export const TUTORIAL_TRACK: TrackId = 'cherry-02';
/** Groove at which the stage goes into FEVER (the "peak" tier in visual.ts). */
export const FEVER_GROOVE = 92;

const BEATS_PER_BAR = 4;
/** Seconds between a phrase being placed and its first note, so notes scroll in from the edge. */
const LEAD_SEC = 2.2;
/** Bar the song jumps back to when a phrase would not fit before the end. */
const LOOP_BAR = 4;
/** Ignore presses for a moment after new text appears, so the last hit does not dismiss it. */
const INTRO_GUARD_SEC = 0.6;
const PRAISE_SEC = 1.7;
const RETRY_SEC = 3;

export type StepId = 'lanes' | 'targets' | 'timing' | 'doubles' | 'holds' | 'swipes' | 'glides' | 'groove' | 'finale';
export type Phase = 'intro' | 'play' | 'praise' | 'retry' | 'done';

/** [beat, lane] pairs, counted from the start of the phrase. A third number is how many beats to hold, and a fourth entry makes it a swipe or a bead of a glide. */
type Phrase = ReadonlyArray<readonly [beat: number, lane: number, hold?: number, flick?: Flick | 'glide']>;

const pair = (beat: number, a: number, b: number): Phrase => [[beat, a], [beat, b]];

/** A run of beads, a quarter beat apart. */
const glide = (beat: number, lane: number, n: number, dir: 1 | -1): Phrase =>
  Array.from({ length: n }, (_, i) => [beat + i * 0.25, lane + i * dir, 0, 'glide'] as const);

export const PHRASES: Record<Exclude<StepId, 'lanes'>, Phrase> = {
  targets: [0, 1, 2, 3, 3, 2, 1, 0].map((lane, i) => [i * 2, lane] as const),
  timing: [0, 1, 2, 3, 0, 1, 2, 3, 3, 1, 2, 0].map((lane, i) => [i, lane] as const),
  doubles: [...pair(0, 0, 3), ...pair(2, 1, 2), ...pair(4, 0, 2), ...pair(6, 1, 3), ...pair(8, 0, 3), ...pair(10, 1, 2)],
  holds: [[0, 1, 2], [4, 2, 2], [8, 0, 3], [12, 3, 3], [13, 0], [14, 1]],
  swipes: [[0, 0, 0, 'right'], [2, 3, 0, 'left'], [4, 1, 0, 'right'], [6, 2, 0, 'left'], [8, 1, 0, 'up'], [10, 2, 0, 'up'], [14, 1, 0, 'slam']],
  glides: [...glide(0, 0, 4, 1), ...glide(4, 3, 4, -1), ...glide(8, 0, 3, 1), ...glide(11, 3, 3, -1), ...glide(14, 0, 4, 1)],
  groove: [0, 2, 1, 3, 0, 2, 1, 3, 1, 0, 2, 3, 1, 0, 2, 3].map((lane, i) => [i, lane] as const),
  finale: [
    [0, 0], [1, 1], [2, 2], [3, 3],
    [4, 2], [5, 0], ...pair(6, 1, 3),
    [8, 3], [9, 2], [9.5, 1], [10, 0], [11, 2],
    ...pair(12, 0, 3), [13, 1], [14, 2], [14.5, 1], [15, 3],
    [16, 0], [17, 2], ...pair(18, 1, 2),
    [20, 3], [21, 1], [22, 2], ...pair(23, 0, 3),
  ],
};

export const STEP_ORDER: readonly StepId[] = ['lanes', 'targets', 'timing', 'doubles', 'holds', 'swipes', 'glides', 'groove', 'finale'];

/** One hit or miss from the current phrase. */
export interface CoachSample {
  time: number;
  deltaMs: number;
  judgement: JudgementName;
}

export interface TutorialHost {
  /** Chart clock in seconds, with the player's sync offset applied. */
  time(): number;
  bpm: number;
  firstBeat: number;
  /** Song length in seconds. */
  duration: number;
  setNotes(notes: Note[]): void;
  samples(): readonly CoachSample[];
  score(): Readonly<ScoreState>;
  setGroove(value: number): void;
  seek(time: number): void;
  /** Hit burst and tick for the untimed first lesson. */
  tapFx(lane: number): void;
  /** Key names for each lane, or null when the player is on a touch screen. */
  keys(): readonly string[] | null;
  /** True while a controller is connected. */
  controller?(): boolean;
  /** False when this player gets taps in place of holds, so there is no lesson on them. */
  holds?: boolean;
  /** The words this dancer shows for each judgement. */
  judgeWord(name: JudgementName): string;
  onDone(): void;
}

export interface CoachView {
  step: number;
  steps: number;
  phase: Phase;
  title: string;
  body: string;
  /** Lanes still to be tapped in the first lesson. */
  wantLanes: readonly boolean[];
}

export interface PhraseResult {
  pass: boolean;
  message: string;
}

/** Marks a phrase and says the one most useful thing about it. */
export function gradePhrase(
  step: Exclude<StepId, 'lanes'>,
  samples: readonly CoachSample[],
  stray: number,
  feverReached: boolean,
  held = 0,
): PhraseResult {
  const total = PHRASES[step].length;
  const hits = samples.filter((s) => s.judgement !== 'miss');
  const share = hits.length / total;
  const mean = hits.length ? hits.reduce((sum, s) => sum + s.deltaMs, 0) / hits.length : 0;
  const lean = Math.abs(mean) < 35 ? '' : mean < 0 ? 'early' : 'late';
  const leanTip =
    lean === 'early'
      ? 'You’re a little early. Wait until the note sits on the target.'
      : lean === 'late'
        ? 'You’re a little late. Press just before the note sits on the target.'
        : '';
  const mashed = stray > Math.max(3, total / 3);

  switch (step) {
    case 'targets':
      if (share >= 0.6) return { pass: true, message: 'That’s it. You’ve got the basic hit.' };
      if (mashed) return { pass: false, message: 'One press per note. Watch it reach the target, then hit.' };
      return { pass: false, message: leanTip || 'Watch one note at a time and hit as it lands on its target.' };
    case 'timing': {
      const sharp = hits.filter((s) => s.judgement !== 'good').length;
      if (share >= 0.65 && sharp / total >= 0.5) {
        return { pass: true, message: lean ? `Nice. You lean a touch ${lean}, so keep listening for the beat.` : 'Right on the beat.' };
      }
      return { pass: false, message: leanTip || 'Tap your foot with the music. Every note here lands on a beat.' };
    }
    case 'doubles': {
      const byTime = new Map<number, number>();
      for (const s of hits) {
        const key = Math.round(s.time * 1000);
        byTime.set(key, (byTime.get(key) ?? 0) + 1);
      }
      const both = [...byTime.values()].filter((n) => n >= 2).length;
      if (both >= 4) return { pass: true, message: `${both} of ${total / 2} doubles. Two hands, one hit.` };
      return { pass: false, message: 'Press both at the same moment, using one finger or thumb for each.' };
    }
    case 'holds': {
      const holds = PHRASES.holds.filter(([, , beats]) => beats).length;
      if (held >= holds - 1) return { pass: true, message: `${held} of ${holds} holds. You can let go right at the end.` };
      return { pass: false, message: hits.length < holds ? 'Hit the start like any note, then keep it down.' : 'Don’t let go yet. Stay down until the white bar reaches the target.' };
    }
    case 'swipes':
      if (hits.length >= 5) return { pass: true, message: `${hits.length} of ${total} swipes. Make them sharp and they hit harder.` };
      return { pass: false, message: 'A tap won’t do it. Make one quick move the way the arrow points as it reaches the target.' };
    case 'glides':
      if (share >= 0.7) return { pass: true, message: 'Smooth. Glides forgive your timing, so just flow across.' };
      return { pass: false, message: 'Start on the first note and cross every lane in one move. No need to stop or hold.' };
    case 'groove':
      if (feverReached) return { pass: true, message: 'FEVER! That’s your groove at full power.' };
      if (mashed) return { pass: false, message: 'Extra presses drain your groove. Only hit when a note lands.' };
      return { pass: false, message: leanTip || 'So close. String clean hits together to fill the bar.' };
    case 'finale':
      if (share >= 0.5) return { pass: true, message: `You hit ${hits.length} of ${total}.` };
      return { pass: false, message: leanTip || 'That one’s busier. Take another run at it.' };
  }
}

export class TutorialCoach {
  private index = 0;
  private phase: Phase = 'intro';
  private timer = INTRO_GUARD_SEC;
  private message = '';
  private want = [true, true, true, true];
  private phraseEnd = 0;
  private strayAtStart = 0;
  private heldAtStart = 0;
  private fever = false;
  private readonly order: readonly StepId[];

  constructor(private readonly host: TutorialHost) {
    this.order = host.holds === false ? STEP_ORDER.filter((id) => id !== 'holds') : STEP_ORDER;
    host.setNotes([]);
  }

  get done(): boolean {
    return this.phase === 'done';
  }

  private get step(): StepId {
    return this.order[this.index];
  }

  /** Returns true when the press belonged to the lesson and must not be judged as a note. */
  press(lane: number): boolean {
    if (this.phase === 'play') return false;
    if (this.phase !== 'intro') return true;
    if (this.step === 'lanes') {
      this.host.tapFx(lane);
      this.want[lane] = false;
      if (!this.want.includes(true)) this.praise('All four. Now let’s add some notes.');
      return true;
    }
    if (this.timer <= 0) this.playPhrase();
    return true;
  }

  /** Call once per frame while the song is running. dt is seconds of play, so pausing holds the lesson. */
  update(dt: number): void {
    this.timer -= dt;
    const now = this.host.time();
    if (this.phase === 'play') {
      if (this.host.score().groove >= FEVER_GROOVE) this.fever = true;
      if (now > this.phraseEnd) this.finishPhrase();
      return;
    }
    if (now > this.host.duration - 2) this.host.seek(this.barTime(LOOP_BAR));
    if (this.timer > 0) return;
    if (this.phase === 'praise') this.advance();
    else if (this.phase === 'retry') this.playPhrase();
  }

  skip(): void {
    if (this.phase === 'done') return;
    this.advance();
  }

  view(): CoachView {
    const { title, body } = this.copy();
    return {
      step: this.index + 1,
      steps: this.order.length,
      phase: this.phase,
      title,
      body,
      wantLanes: this.step === 'lanes' && this.phase === 'intro' ? this.want : [false, false, false, false],
    };
  }

  private barTime(bar: number): number {
    return this.host.firstBeat + (bar * BEATS_PER_BAR * 60) / this.host.bpm;
  }

  private playPhrase(): void {
    if (this.step === 'lanes') return;
    const phrase = PHRASES[this.step];
    const beat = 60 / this.host.bpm;
    const length = Math.max(...phrase.map(([at, , hold = 0]) => at + hold)) * beat;
    const barFor = (time: number) => Math.max(0, Math.ceil((time + LEAD_SEC - this.host.firstBeat) / (beat * BEATS_PER_BAR)));
    let start = this.barTime(barFor(this.host.time()));
    if (start + length > this.host.duration - 3) {
      const back = this.barTime(LOOP_BAR);
      this.host.seek(back);
      start = this.barTime(barFor(back));
    }
    const notes: Note[] = phrase.map(([at, lane, hold, flick]) => ({ time: start + at * beat, lane, judged: false, skipped: false, ...(hold ? { hold: hold * beat } : {}), ...(flick && flick !== 'glide' ? { flick } : {}) }));
    for (let i = 0; i < notes.length; ) {
      let n = 0;
      while (phrase[i + n]?.[3] === 'glide' && (n === 0 || phrase[i + n]![0] - phrase[i + n - 1]![0] < 0.5)) n += 1;
      if (n) linkGlide(notes.slice(i, i + n));
      i += Math.max(1, n);
    }
    this.host.setNotes(notes);
    if (this.step === 'groove') this.host.setGroove(50);
    this.phraseEnd = start + length + 0.5;
    this.strayAtStart = this.host.score().stray ?? 0;
    this.heldAtStart = this.host.score().held ?? 0;
    this.fever = false;
    this.phase = 'play';
  }

  private finishPhrase(): void {
    if (this.step === 'lanes') return;
    const stray = (this.host.score().stray ?? 0) - this.strayAtStart;
    const result = gradePhrase(this.step, this.host.samples(), stray, this.fever, (this.host.score().held ?? 0) - this.heldAtStart);
    this.host.setNotes([]);
    if (result.pass) this.praise(result.message);
    else {
      this.message = result.message;
      this.phase = 'retry';
      this.timer = RETRY_SEC;
    }
  }

  private praise(message: string): void {
    this.message = message;
    this.phase = 'praise';
    this.timer = PRAISE_SEC;
  }

  private advance(): void {
    this.host.setNotes([]);
    if (this.index >= this.order.length - 1) {
      this.phase = 'done';
      this.host.onDone();
      return;
    }
    this.index += 1;
    this.phase = 'intro';
    this.timer = INTRO_GUARD_SEC;
  }

  private copy(): { title: string; body: string } {
    if (this.phase === 'done') {
      return { title: 'You’re ready!', body: 'Start with a Chill song, then move up to Normal, Hard and Expert.' };
    }
    if (this.phase === 'praise') return { title: 'Nice!', body: this.message };
    if (this.phase === 'retry') return { title: 'Once more', body: this.message };
    const keys = this.host.keys();
    const controller = this.host.controller?.() ?? false;
    const go = this.phase === 'intro' ? (controller ? ' Press any lane button to start.' : keys ? ' Press any lane key to start.' : ' Tap any pad to start.') : '';
    switch (this.step) {
      case 'lanes':
        return {
          title: 'Meet your lanes',
          body: controller
            ? 'Each lane has its own button. Press all four on the D-pad, or X, A, Y and B.'
            : keys
            ? `Each key plays one lane. Press ${keys.slice(0, 3).join(', ')} and ${keys[3]}.`
            : 'Each pad plays one lane. Tap all four.',
        };
      case 'targets':
        return { title: 'Hit the targets', body: `Notes move toward the targets. Hit a lane as its note lands on the target.${go}` };
      case 'timing': {
        const w = (name: JudgementName) => this.host.judgeWord(name);
        return {
          title: 'Feel the beat',
          body: `Closer hits score higher: ${w('good')}, ${w('great')}, ${w('perfect')}. Listen for the beat.${go}`,
        };
      }
      case 'doubles':
        return { title: 'Doubles', body: `When two notes arrive joined together, hit both lanes at once.${go}` };
      case 'holds':
        return { title: 'Hold on', body: `Some notes have a tail. Hit the start, then stay down until the white bar arrives.${go}` };
      case 'swipes':
        return {
          title: 'Swipe and slam',
          body: controller
            ? `A note with its arrow bursting out wants a stick. Push it that way. For four joined notes, push up.${go}`
            : keys
            ? `A note with its arrow bursting out wants a swipe: A for left, ; for right, Space for up. Four joined notes are a slam: Space.${go}`
            : `A note with its arrow bursting out wants a quick swipe that way. For four joined notes, swipe up.${go}`,
        };
      case 'glides':
        return {
          title: 'Glide',
          body: controller
            ? `Small notes on a band are one glide. Push a stick the way it runs, or roll across the buttons.${go}`
            : keys
            ? `Small notes on a band are one glide. Roll across the lane keys, or press A for left and ; for right.${go}`
            : `Small notes on a band are one glide. Land on the first and slide across to the last.${go}`,
        };
      case 'groove':
        return { title: 'Fill your groove', body: `Clean hits fill the top bar to reach FEVER. Misses and extra presses drain it.${go}` };
      case 'finale':
        return { title: 'Put it together', body: `One short run with everything you’ve learned.${go}` };
    }
  }
}

export function tutorialDone(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markTutorialDone(): void {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, '1');
  } catch {
    /* private mode */
  }
}

/** The coach strip. It has its own row above the highway, so it never covers a note. */
export class TutorialPanel {
  private readonly count = this.find('tutorial-count');
  private readonly title = this.find('tutorial-title');
  private readonly body = this.find('tutorial-body');
  private readonly skipBtn = this.find('tutorial-skip');
  private readonly actions = this.find('tutorial-actions');
  private last = '';

  constructor(
    readonly root: HTMLElement,
    private readonly pads: readonly HTMLElement[],
  ) {}

  private find(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing #${id}`);
    return el;
  }

  open(portrait: string): void {
    this.last = '';
    this.find('tutorial-portrait').setAttribute('src', portrait);
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
    for (const pad of this.pads) delete pad.dataset.coach;
  }

  paint(view: CoachView): void {
    const key = JSON.stringify(view);
    if (key === this.last) return;
    this.last = key;
    const done = view.phase === 'done';
    this.root.dataset.phase = view.phase;
    this.count.textContent = done ? 'Tutorial complete' : `Lesson ${view.step} of ${view.steps}`;
    this.title.textContent = view.title;
    this.body.textContent = view.body;
    this.skipBtn.hidden = done;
    this.actions.hidden = !done;
    this.pads.forEach((pad, lane) => {
      if (view.wantLanes[lane]) pad.dataset.coach = '1';
      else delete pad.dataset.coach;
    });
  }
}
