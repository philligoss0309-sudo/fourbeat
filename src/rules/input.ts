import { KeyRoll, SWIPE_KEYS, SwipeTracker, type SwipeDir } from './swipes';
import { DEFAULT_KEYBINDS, laneForStageX, normalizeKeyToken } from '../versions/v11';

const ARROW_FALLBACK: Record<string, number> = {
  arrowleft: 0,
  arrowdown: 1,
  arrowup: 2,
  arrowright: 3,
};

export const SCROLLABLE_OVERLAY_SELECTOR = '#pause-layer, .pause-layer, .pause-overlay, .pause-card, #visuals-modal, #cosmetics-modal, #backup-modal, #results, .results-card';
const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [role="switch"], .overlay, .topbar, .yt-card, .pads, ' +
  SCROLLABLE_OVERLAY_SELECTOR;

/** How far past a lane's edge a finger must go to switch, as a share of the lane, so a thumb near an edge doesn't flicker. */
export const SLIDE_MARGIN = 0.22;

/** The lane a sliding finger is in now. `x` runs from 0 at the left edge of lane 1 to 4 at the right edge of lane 4. */
export function slideLane(current: number, x: number): number {
  if (!Number.isFinite(x) || (x > current - SLIDE_MARGIN && x < current + 1 + SLIDE_MARGIN)) return current;
  return Math.max(0, Math.min(3, Math.floor(x)));
}

export class Input {
  pressed = [false, false, false, false];
  onDown: (lane: number) => void = () => {};
  /** A finger already down slid into this lane. */
  onSlide: (lane: number) => void = () => {};
  /** A fast finger jumped over this lane between two readings. */
  onPass: (lane: number) => void = () => {};
  /** A quick move of a finger, a swipe key, or a roll across two lane keys. `whole` is true for a swipe key, which can play a Glide by itself. */
  onSwipe: (dir: SwipeDir, whole: boolean) => void = () => {};
  /** True while a swipe means something. Otherwise A, ; and Space keep their other uses. */
  canSwipe: () => boolean = () => false;
  /** False keeps a finger on its lane, for example while it holds a long note. */
  canSlide: (lane: number) => boolean = () => false;
  /** Called on every lane press with what made it. */
  onDevice: (device: 'keys' | 'touch') => void = () => {};
  canAcceptStageTouch: () => boolean = () => true;
  private keys = [false, false, false, false];
  private pointers = new Map<number, number>();
  private touchCounts = [0, 0, 0, 0];
  /** Left edge and width of the four lanes under each finger, measured when it lands. */
  private spans = new Map<number, { left: number; width: number }>();
  private trackers = new Map<number, SwipeTracker>();
  private roll = new KeyRoll();
  private pads: HTMLElement[] = [];
  private stageEl: HTMLElement | null = null;
  private keyMap = new Map<string, number>();
  private capturingKeybind = false;

  constructor() {
    this.setKeybinds(DEFAULT_KEYBINDS);
  }

  setKeybinds(binds: readonly [string, string, string, string]): void {
    this.keyMap.clear();
    for (let lane = 0; lane < 4; lane++) {
      const token = normalizeKeyToken(binds[lane] ?? DEFAULT_KEYBINDS[lane]);
      this.keyMap.set(token, lane);
    }
  }

  setCapturingKeybind(capturing: boolean): void {
    this.capturingKeybind = capturing;
    if (capturing) this.releaseAll();
  }

  attach(pads: HTMLElement[], stageEl?: HTMLElement): void {
    this.pads = pads;
    this.stageEl = stageEl ?? null;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseAll);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    pads.forEach((pad, lane) => {
      pad.addEventListener('pointerdown', (event) => this.onPointerDown(event, lane));
      pad.addEventListener('lostpointercapture', this.onPointerUp);
      pad.addEventListener('contextmenu', (event) => event.preventDefault());
    });
    if (this.stageEl) {
      this.stageEl.addEventListener('pointerdown', this.onStagePointerDown);
      this.stageEl.addEventListener('lostpointercapture', this.onPointerUp);
      this.stageEl.addEventListener('contextmenu', (event) => event.preventDefault());
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
  }

  private laneForKey(rawKey: string): number | undefined {
    const token = normalizeKeyToken(rawKey);
    const bound = this.keyMap.get(token);
    if (bound !== undefined) return bound;
    return ARROW_FALLBACK[token];
  }

  private sync(): void {
    for (let lane = 0; lane < 4; lane++) this.pressed[lane] = this.keys[lane] || this.touchCounts[lane] > 0;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (this.capturingKeybind) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const lane = this.laneForKey(event.key);
    if (lane === undefined) {
      const dir = SWIPE_KEYS[event.code];
      if (!dir || event.ctrlKey || event.metaKey || event.altKey || !this.canSwipe()) return;
      event.preventDefault();
      if (event.repeat) return;
      this.onDevice('keys');
      this.onSwipe(dir, true);
      return;
    }
    event.preventDefault();
    if (event.repeat || this.keys[lane]) return;
    this.keys[lane] = true;
    this.onDevice('keys');
    const wasDown = this.pressed[lane];
    this.sync();
    if (!wasDown) this.onDown(lane);
    const rolled = this.roll.press(lane, event.timeStamp);
    if (rolled && this.canSwipe()) this.onSwipe(rolled, false);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (this.capturingKeybind) return;
    const lane = this.laneForKey(event.key);
    if (lane === undefined) return;
    event.preventDefault();
    this.keys[lane] = false;
    this.sync();
  };

  private onStagePointerDown = (event: PointerEvent): void => {
    if (!this.stageEl || !this.canAcceptStageTouch()) return;
    const target = event.target as HTMLElement | null;
    if (target && target.closest(INTERACTIVE_SELECTOR)) return;
    const rect = this.stageEl.getBoundingClientRect();
    const lane = laneForStageX(event.clientX, rect.left, rect.width);
    if (lane === null) return;
    event.preventDefault();
    try {
      this.stageEl.setPointerCapture(event.pointerId);
    } catch {
      /* capture can fail on a detached pointer */
    }
    this.trackers.set(event.pointerId, new SwipeTracker(event.timeStamp, event.clientX, event.clientY));
    this.registerPointerLane(event.pointerId, lane, { left: rect.left, width: rect.width });
  };

  private onPointerDown = (event: PointerEvent, lane: number): void => {
    event.preventDefault();
    const pad = this.pads[lane];
    if (pad) {
      try {
        pad.setPointerCapture(event.pointerId);
      } catch {
        /* capture can fail on a detached pointer */
      }
    }
    const left = this.pads[0]?.getBoundingClientRect().left ?? 0;
    const right = this.pads[3]?.getBoundingClientRect().right ?? 0;
    this.trackers.set(event.pointerId, new SwipeTracker(event.timeStamp, event.clientX, event.clientY));
    this.registerPointerLane(event.pointerId, lane, { left, width: right - left });
  };

  private onPointerMove = (event: PointerEvent): void => {
    const tracker = this.trackers.get(event.pointerId);
    if (tracker) {
      const dir = tracker.move(event.timeStamp, event.clientX, event.clientY);
      if (dir && this.canSwipe()) this.onSwipe(dir, false);
    }
    const lane = this.pointers.get(event.pointerId);
    const span = this.spans.get(event.pointerId);
    if (lane === undefined || !span || span.width <= 0) return;
    const next = slideLane(lane, ((event.clientX - span.left) / span.width) * 4);
    if (next === lane || !this.canSlide(lane)) return;
    const step = Math.sign(next - lane);
    for (let over = lane + step; over !== next; over += step) this.onPass(over);
    this.pointers.set(event.pointerId, next);
    this.touchCounts[lane] = Math.max(0, this.touchCounts[lane] - 1);
    this.touchCounts[next] += 1;
    const wasDown = this.pressed[next];
    this.sync();
    if (!wasDown) this.onSlide(next);
  };

  private registerPointerLane(pointerId: number, lane: number, span: { left: number; width: number }): void {
    if (this.pointers.has(pointerId)) return;
    this.spans.set(pointerId, span);
    this.onDevice('touch');
    this.pointers.set(pointerId, lane);
    this.touchCounts[lane] += 1;
    const wasDown = this.pressed[lane];
    this.sync();
    if (!wasDown) this.onDown(lane);
  }

  private onPointerUp = (event: PointerEvent): void => {
    this.trackers.delete(event.pointerId);
    const lane = this.pointers.get(event.pointerId);
    if (lane === undefined) return;
    this.pointers.delete(event.pointerId);
    this.spans.delete(event.pointerId);
    this.touchCounts[lane] = Math.max(0, this.touchCounts[lane] - 1);
    this.sync();
  };

  private releaseAll = (): void => {
    this.keys = [false, false, false, false];
    this.touchCounts = [0, 0, 0, 0];
    this.pointers.clear();
    this.trackers.clear();
    this.spans.clear();
    this.sync();
  };
}

/** v15.1 Part 6 P2 selector for every pause overlay surface. */
export const PAUSE_OVERLAY_SELECTOR = '.pause-overlay, .pause-layer, .pause-card, #pause-layer';

/**
 * v15.1 P2: true when a stage touch belongs to the pause overlay (or the game is paused),
 * so the stage touchmove guard must NOT call preventDefault() and the card can scroll.
 */
export function isPauseOverlayTouch(target: EventTarget | null, paused = false): boolean {
  if (paused) return true;
  const el = target as { closest?: (selector: string) => unknown } | null;
  return Boolean(el && typeof el.closest === 'function' && el.closest(PAUSE_OVERLAY_SELECTOR));
}
