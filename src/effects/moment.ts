/** Full-screen moments before and after a match: one canvas over a screen, played to its end or skipped. */
import { easeOut } from './paint';

export interface MomentPlan {
  /** Seconds until it ends. Read every frame, so it may change while it plays. */
  length(): number;
  draw(g: CanvasRenderingContext2D, w: number, h: number, t: number): void;
  /** Things that happen once, in order of time. */
  cues?: readonly (readonly [number, () => void])[];
  /** Seconds it takes to fade away at the end. */
  fade?: number;
  /** A tap or key goes here instead of through to the screen behind. */
  skip?: () => void;
  /** Sits behind the mount's own content instead of over it. */
  under?: boolean;
}

export class Moment {
  readonly canvas = document.createElement('canvas');
  readonly done: Promise<void>;
  private finish!: () => void;
  private start = performance.now();
  private raf = 0;
  private cue = 0;
  private over = false;

  constructor(private mount: HTMLElement, private readonly plan: MomentPlan) {
    this.done = new Promise((resolve) => (this.finish = resolve));
    this.canvas.className = `fx-moment${plan.under ? ' under' : ''}`;
    this.canvas.setAttribute('aria-hidden', 'true');
    if (plan.skip) {
      this.canvas.dataset.skip = '1';
      this.canvas.addEventListener('click', this.onTap);
      window.addEventListener('keydown', this.onKey, true);
    }
    if (plan.under) mount.prepend(this.canvas);
    else mount.append(this.canvas);
    this.raf = requestAnimationFrame(this.frame);
  }

  get time(): number {
    return (performance.now() - this.start) / 1000;
  }

  /** Go to a later point. Cues that were passed are dropped, not played at once. */
  jump(to: number): void {
    if (this.over || to <= this.time) return;
    this.start = performance.now() - to * 1000;
    const { cues = [] } = this.plan;
    while (this.cue < cues.length && cues[this.cue]![0] < to) this.cue += 1;
  }

  /** Carry on over another screen. */
  moveTo(mount: HTMLElement): void {
    if (this.over) return;
    this.mount = mount;
    this.canvas.classList.remove('under');
    mount.append(this.canvas);
  }

  stop(): void {
    if (this.over) return;
    this.over = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey, true);
    this.canvas.remove();
    this.canvas.width = this.canvas.height = 0;
    this.finish();
  }

  private onTap = (event: Event): void => {
    event.stopPropagation();
    this.plan.skip?.();
  };

  private onKey = (event: KeyboardEvent): void => {
    if (event.code !== 'Enter' && event.code !== 'Space' && event.code !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) this.plan.skip?.();
  };

  private frame = (): void => {
    if (this.over) return;
    const t = this.time;
    const length = this.plan.length();
    if (t >= length || !this.canvas.isConnected || this.mount.hidden) return this.stop();
    this.raf = requestAnimationFrame(this.frame);
    const { cues = [], fade = 0 } = this.plan;
    while (this.cue < cues.length && t >= cues[this.cue]![0]) cues[this.cue++]![1]();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(w > 960 ? 1.5 : 2, window.devicePixelRatio || 1);
    const { canvas } = this;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const g = canvas.getContext('2d');
    if (!g) return this.stop();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    this.plan.draw(g, w, h, t);
    canvas.style.opacity = fade && t > length - fade ? String(1 - easeOut((t - length + fade) / fade)) : '';
  };
}
