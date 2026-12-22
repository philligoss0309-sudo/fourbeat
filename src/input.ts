import { DEFAULT_KEYBINDS, laneForStageX, normalizeKeyToken } from './v11';

const ARROW_FALLBACK: Record<string, number> = {
  arrowleft: 0,
  arrowdown: 1,
  arrowup: 2,
  arrowright: 3,
};

export const SCROLLABLE_OVERLAY_SELECTOR = '#pause-layer, .pause-layer, .pause-overlay, .pause-card, #visuals-modal, #cosmetics-modal, #results, .results-card';
const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [role="switch"], .overlay, .topbar, .yt-card, .pads, ' +
  SCROLLABLE_OVERLAY_SELECTOR;

export function isScrollableOverlayTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(SCROLLABLE_OVERLAY_SELECTOR));
}

export class Input {
  pressed = [false, false, false, false];
  onDown: (lane: number) => void = () => {};
  canAcceptStageTouch: () => boolean = () => true;
  private keys = [false, false, false, false];
  private pointers = new Map<number, number>();
  private touchCounts = [0, 0, 0, 0];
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
    if (lane === undefined) return;
    event.preventDefault();
    if (event.repeat || this.keys[lane]) return;
    this.keys[lane] = true;
    const wasDown = this.pressed[lane];
    this.sync();
    if (!wasDown) this.onDown(lane);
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
    this.registerPointerLane(event.pointerId, lane);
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
    this.registerPointerLane(event.pointerId, lane);
  };

  private registerPointerLane(pointerId: number, lane: number): void {
    if (this.pointers.has(pointerId)) return;
    this.pointers.set(pointerId, lane);
    this.touchCounts[lane] += 1;
    const wasDown = this.pressed[lane];
    this.sync();
    if (!wasDown) this.onDown(lane);
  }

  private onPointerUp = (event: PointerEvent): void => {
    const lane = this.pointers.get(event.pointerId);
    if (lane === undefined) return;
    this.pointers.delete(event.pointerId);
    this.touchCounts[lane] = Math.max(0, this.touchCounts[lane] - 1);
    this.sync();
  };

  private releaseAll = (): void => {
    this.keys = [false, false, false, false];
    this.touchCounts = [0, 0, 0, 0];
    this.pointers.clear();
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
