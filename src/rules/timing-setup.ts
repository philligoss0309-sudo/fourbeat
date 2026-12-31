import { computeOffsetCalibration } from '../versions/v11';

const BEAT_MS = 500;
const TAPS = 8;
const SEEN_KEY = 'fourbeat-timing-setup-v1';

/** Tiny errors are the player's hand, not the speakers. */
export const TIMING_DEADBAND_MS = 12;

export function setupOffset(tapDeltasSec: readonly number[]): number {
  const { offsetMs } = computeOffsetCalibration(tapDeltasSec);
  return Math.abs(offsetMs) <= TIMING_DEADBAND_MS ? 0 : offsetMs;
}

/** Seconds from the nearest beat, or null for a tap that is between beats. */
export function tapDelta(sinceFirstBeatMs: number, beatMs = BEAT_MS): number | null {
  const beat = Math.round(sinceFirstBeatMs / beatMs);
  const delta = sinceFirstBeatMs - beat * beatMs;
  return beat < 0 || Math.abs(delta) > beatMs * 0.48 ? null : delta / 1000;
}

export function timingSetupSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // nothing can be remembered here, so never ask on every Play
  }
}

export interface TimingSetupDeps {
  beat(downbeat: boolean): void;
  unlock(): void;
  apply(offsetMs: number): void;
  gamepads(): readonly (Gamepad | null)[];
}

/** Ten seconds of tapping before the first song, so Bluetooth and TV delay never spoil a first run. */
export class TimingSetup {
  open = false;
  private root = document.getElementById('timing-setup') as HTMLElement;
  private title = document.getElementById('timing-title') as HTMLElement;
  private text = document.getElementById('timing-text') as HTMLElement;
  private go = document.getElementById('timing-go') as HTMLButtonElement;
  private skip = document.getElementById('timing-skip') as HTMLButtonElement;
  private dots = document.getElementById('timing-dots') as HTMLElement;
  private phase: 'ask' | 'tap' | 'done' = 'ask';
  private deltas: number[] = [];
  private firstBeat = 0;
  private timer = 0;
  private padHeld = true;
  private then: () => void = () => {};

  constructor(private deps: TimingSetupDeps) {
    this.go.addEventListener('click', () => (this.phase === 'done' ? this.finish(true) : this.begin()));
    this.skip.addEventListener('click', () => (this.phase === 'done' ? this.begin() : this.finish(false)));
    this.root.addEventListener('pointerdown', (event) => {
      if (this.phase !== 'tap' || (event.target as HTMLElement).closest('button')) return;
      event.preventDefault();
      this.tap();
    });
    window.addEventListener(
      'keydown',
      (event) => {
        if (!this.open) return;
        event.stopImmediatePropagation();
        if (event.key === 'Tab') return;
        if (event.key === 'Escape') {
          this.finish(false);
          return;
        }
        if (this.phase !== 'tap') return; // Enter and Space press the focused button
        event.preventDefault();
        if (!event.repeat) this.tap();
      },
      true,
    );
  }

  /** Shows the question, then runs `then` whatever the player picks. */
  ask(then: () => void): void {
    this.then = then;
    this.open = true;
    this.padHeld = true;
    this.phase = 'ask';
    this.title.textContent = 'Match the game to your speakers';
    this.text.textContent = 'Bluetooth and TVs can play sound late. Tap along to eight beats and Fourbeat makes up for it.';
    this.go.textContent = 'Set timing';
    this.skip.textContent = 'Skip';
    this.go.hidden = false;
    this.dots.hidden = true;
    this.root.hidden = false;
    this.go.focus({ preventScroll: true });
    requestAnimationFrame(this.pollPad);
  }

  private begin(): void {
    this.deps.unlock();
    this.phase = 'tap';
    this.deltas = [];
    this.title.textContent = 'Tap on the beat';
    this.text.textContent = 'Tap anywhere, or press any key or button, each time you hear it.';
    this.go.hidden = true;
    this.skip.textContent = 'Skip';
    this.dots.hidden = false;
    this.paint();
    (document.activeElement as HTMLElement | null)?.blur();
    window.clearInterval(this.timer);
    this.firstBeat = performance.now() + 600;
    let next = 0;
    // Checked often, and measured from the beat that really played, so a late timer can't skew the result.
    this.timer = window.setInterval(() => {
      const now = performance.now();
      if (now < this.firstBeat + next * BEAT_MS) return;
      if (next === 0) this.firstBeat = now;
      this.deps.beat(next % 4 === 0);
      this.dots.animate?.([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 180 });
      next += 1;
      if (next > 40) this.finish(false);
    }, 4);
  }

  private tap(): void {
    const delta = tapDelta(performance.now() - this.firstBeat);
    if (delta === null) return;
    this.deltas.push(delta);
    this.paint();
    if (this.deltas.length < TAPS) return;
    window.clearInterval(this.timer);
    this.phase = 'done';
    const ms = setupOffset(this.deltas);
    this.title.textContent = 'You are set';
    this.text.textContent =
      ms === 0 ? 'Your sound is right on time, so nothing changes.' : `Notes shift by ${Math.abs(ms)} ms to match your sound. You can change this in Options.`;
    this.go.textContent = 'Play';
    this.go.hidden = false;
    this.skip.textContent = 'Try again';
    this.padHeld = true;
    // A last tap aimed at the beat must not press Play as it appears.
    this.go.disabled = true;
    window.setTimeout(() => {
      this.go.disabled = false;
      if (this.open) this.go.focus({ preventScroll: true });
    }, 450);
  }

  private paint(): void {
    [...this.dots.children].forEach((dot, i) => dot.toggleAttribute('data-on', i < this.deltas.length));
  }

  private finish(keep: boolean): void {
    if (!this.open) return;
    window.clearInterval(this.timer);
    this.open = false;
    this.root.hidden = true;
    if (keep) this.deps.apply(setupOffset(this.deltas));
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode */
    }
    this.then();
  }

  /** Controller: any button taps. On the cards, B skips or retries and any other button goes on. */
  private pollPad = (): void => {
    if (!this.open) return;
    requestAnimationFrame(this.pollPad);
    const pads = this.deps.gamepads();
    const down = pads.some((pad) => pad?.connected && pad.buttons.some((button) => button.pressed));
    const back = pads.some((pad) => pad?.connected && pad.buttons[1]?.pressed);
    if (down && !this.padHeld) {
      if (this.phase === 'tap') this.tap();
      else (back ? this.skip : this.go).click();
    }
    this.padHeld = down;
  };
}
