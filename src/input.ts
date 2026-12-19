const KEY_LANES: Record<string, number> = {
  d: 0,
  f: 1,
  j: 2,
  k: 3,
  arrowleft: 0,
  arrowdown: 1,
  arrowup: 2,
  arrowright: 3,
};

export class Input {
  pressed = [false, false, false, false];
  onDown: (lane: number) => void = () => {};
  onUp: (lane: number) => void = () => {};
  private keys = [false, false, false, false];
  private pointers = new Map<number, number>();
  private touchCounts = [0, 0, 0, 0];
  private pads: HTMLElement[] = [];

  attach(pads: HTMLElement[]): void {
    this.pads = pads;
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
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
  }

  private sync(): void {
    for (let lane = 0; lane < 4; lane++) this.pressed[lane] = this.keys[lane] || this.touchCounts[lane] > 0;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const lane = KEY_LANES[event.key.toLowerCase()];
    if (lane === undefined) return;
    event.preventDefault();
    if (event.repeat || this.keys[lane]) return;
    this.keys[lane] = true;
    const wasDown = this.pressed[lane];
    this.sync();
    if (!wasDown) this.onDown(lane);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    const lane = KEY_LANES[event.key.toLowerCase()];
    if (lane === undefined) return;
    event.preventDefault();
    this.keys[lane] = false;
    const wasDown = this.pressed[lane];
    this.sync();
    if (wasDown && !this.pressed[lane]) this.onUp(lane);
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
    if (this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, lane);
    this.touchCounts[lane] += 1;
    const wasDown = this.pressed[lane];
    this.sync();
    if (!wasDown) this.onDown(lane);
  };

  private onPointerUp = (event: PointerEvent): void => {
    const lane = this.pointers.get(event.pointerId);
    if (lane === undefined) return;
    this.pointers.delete(event.pointerId);
    this.touchCounts[lane] = Math.max(0, this.touchCounts[lane] - 1);
    const wasDown = this.pressed[lane];
    this.sync();
    if (wasDown && !this.pressed[lane]) this.onUp(lane);
  };

  private releaseAll = (): void => {
    const was = this.pressed.slice();
    this.keys = [false, false, false, false];
    this.touchCounts = [0, 0, 0, 0];
    this.pointers.clear();
    this.sync();
    for (let lane = 0; lane < 4; lane++) if (was[lane]) this.onUp(lane);
  };
}
