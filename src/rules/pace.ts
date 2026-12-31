/** Slower than this on average and the next step is tried. */
export const SLOW_FRAME_MS = 20;
export const PACE_FRAMES = 60;

/**
 * Finds how much decoration a device can keep up with. Each step draws less than the one before.
 * A step that does not raise the frame rate is taken back, because something else sets the pace then,
 * such as a phone's 30 fps power saving. It is tried again after a wait that doubles each time, since
 * a song getting busier can hide the gain.
 */
export class Pacer {
  step = 0;
  private ms = 0;
  private frames = 0;
  /** Average before the step being tried, or 0 when none is. */
  private triedAt = 0;
  private wait = 0;
  private nextWait = 4;

  constructor(private readonly steps: number) {}

  /** Forget the running average, for example while nothing is being drawn. */
  rest(): void {
    this.ms = this.frames = 0;
  }

  /** Call once per frame with the time since the last one. True when the step changed. */
  add(dtMs: number): boolean {
    this.ms += dtMs;
    if (++this.frames < PACE_FRAMES) return false;
    const average = this.ms / this.frames;
    this.rest();
    if (this.triedAt > 0 && average > this.triedAt * 0.95) {
      this.step -= 1;
      this.triedAt = 0;
      this.wait = this.nextWait;
      this.nextWait = Math.min(64, this.nextWait * 2);
      return true;
    }
    this.triedAt = 0;
    if (this.wait > 0) {
      this.wait -= 1;
      return false;
    }
    if (average <= SLOW_FRAME_MS || this.step >= this.steps - 1) return false;
    this.triedAt = average;
    this.step += 1;
    return true;
  }
}
