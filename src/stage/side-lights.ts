import { drawBeside } from '../looks/worlds';
import type { Pulse } from '../menu/menu-frames';

/**
 * The menu's wavy grid, level bars and ripples, shared by every screen that borrows the menu's look.
 * One instance holds the levels of one screen.
 */
type G = CanvasRenderingContext2D;

export const BARS = 24;
const SHOCK_MS = 1600;

export interface Side {
  x: number;
  w: number;
  H: number;
  /** The side right of the stage: its grid grows outward from its left edge. */
  right: boolean;
  c1: string;
  c2: string;
  fade: number;
  /** 0 to 1: Static tearing at the picture. */
  torn?: number;
}

const noise = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export const TEAR_STRIP = 46;

/** How far Static pulls a strip of the picture sideways. Strips jump together, a few times a beat. */
export function tear(y: number, beat: number, amount: number): number {
  if (amount <= 0) return 0;
  const moment = Math.floor(beat * 4);
  const strip = Math.floor(y / TEAR_STRIP);
  const hit = noise(strip * 3.7 + moment * 11.3);
  return hit > 1 - amount * 0.45 ? (noise(strip + moment) - 0.5) * 120 * amount : 0;
}

export class SideLights {
  readonly bars = new Float32Array(BARS);
  readonly levels = new Float32Array(BARS / 2);
  private readonly peaks = new Float32Array(BARS);
  private shocks: Array<{ x: number; y: number; at: number; force: number }> = [];

  /** Real levels from the song that is playing; a slow idle wave when nothing is. */
  step(dt: number, live: ArrayLike<number> | null, beat: number, still: boolean): void {
    for (let i = 0; i < BARS; i++) {
      const target = live ? live[i] : 0.1 + 0.09 * Math.abs(Math.sin(i * 1.7 + (still ? 0 : beat * 0.45)));
      const rate = target > this.bars[i] ? 26 : 7;
      this.bars[i] += (target - this.bars[i]) * Math.min(1, dt * rate);
      this.peaks[i] = Math.max(this.bars[i], this.peaks[i] - dt * 0.45);
    }
    for (let i = 0; i < this.levels.length; i++) this.levels[i] = Math.min(1, Math.max(this.bars[i * 2], this.bars[i * 2 + 1]));
  }

  shock(x: number, y: number, force: number, now: number): void {
    this.shocks = [...this.shocks.slice(-3), { x, y, force, at: now }];
  }

  settle(now: number): void {
    this.shocks = this.shocks.filter((q) => now - q.at < SHOCK_MS);
  }

  /** How far the ripples move a point of the grid. */
  private push(x: number, y: number, now: number): readonly [number, number] {
    let dx = 0;
    let dy = 0;
    for (const q of this.shocks) {
      const age = (now - q.at) / 1000;
      const px = x - q.x;
      const py = y - q.y;
      const d = Math.hypot(px, py) || 1;
      const off = d - age * 620;
      if (Math.abs(off) > 90) continue;
      const m = q.force * 26 * (1 - (age * 1000) / SHOCK_MS) * Math.cos((off / 90) * (Math.PI / 2));
      dx += (px / d) * m;
      dy += (py / d) * m;
    }
    return [dx, dy];
  }

  drawBars(g: G, x: number, w: number, bottom: number, height: number, c1: string, c2: string, alpha: number, flip: boolean): void {
    const n = Math.max(6, Math.min(BARS, Math.floor(w / 22)));
    const step = w / n;
    const odd = new Path2D();
    const even = new Path2D();
    const caps = new Path2D();
    for (let i = 0; i < n; i++) {
      const band = Math.floor(((flip ? n - 1 - i : i) / n) * BARS);
      const h = 8 + this.bars[band] * height;
      const lit = i % 2 ? odd : even;
      for (let y = 0; y < h; y += 11) lit.rect(x + i * step + 3, bottom - y - 8, step - 6, 8);
      caps.rect(x + i * step + 3, bottom - this.peaks[band] * height - 16, step - 6, 2.5);
    }
    // Segments never overlap, so each color is one fill instead of hundreds.
    g.globalAlpha = alpha;
    g.fillStyle = c1;
    g.fill(odd);
    g.fillStyle = c2;
    g.fill(even);
    g.fillStyle = '#ffffff';
    g.globalAlpha = Math.min(1, alpha * 1.4);
    g.fill(caps);
  }

  /** The wavy grid and level bars on one side of the stage. */
  drawSide(g: G, side: Side, pulse: Pulse, now: number): void {
    const { x: x0, w, H, right, c1, c2, fade, torn = 0 } = side;
    const bass = (this.bars[0] + this.bars[1] + this.bars[2]) / 3;
    const mids = (this.bars[9] + this.bars[11] + this.bars[13]) / 3;
    const b = pulse.still ? 0 : pulse.beat;
    const put = (x: number, y: number): void => {
      const [dx, dy] = this.push(x, y, now);
      g.lineTo(x + dx + tear(y, b, torn), y + dy);
    };
    g.save();
    g.beginPath();
    g.rect(x0, 0, w, H);
    g.clip();
    g.globalAlpha = fade;
    if (drawBeside(g, pulse.look, x0, w, c1, c2, pulse.beat, pulse.still)) {
      this.drawBars(g, x0, w, H, H * 0.3, c1, c2, 0.5 * fade, !right);
      g.restore();
      return;
    }
    const inner = right ? x0 : x0 + w;
    const glow = g.createRadialGradient(inner, H * 0.5, 0, inner, H * 0.5, Math.max(w, H * 0.6));
    glow.addColorStop(0, `${c1}55`);
    glow.addColorStop(1, `${c1}00`);
    g.globalAlpha = fade * (0.8 + bass * 0.5);
    g.fillStyle = glow;
    g.fillRect(x0, 0, w, H);
    g.globalCompositeOperation = 'lighter';
    const cell = 64;
    const columnX = (i: number, y: number): number => (right ? x0 + i * cell : x0 + w - i * cell) + Math.sin(y * 0.013 + b * 0.5 + i) * (5 + 13 * bass);
    const rowY = (i: number, x: number): number => i * cell + Math.sin((x - x0) * 0.02 + b * 0.4 + i) * (5 + 9 * mids);
    // A wide soft line under a thin bright one.
    for (const [width, alpha] of [[6, 0.1 + bass * 0.1], [1.6, 0.36 + bass * 0.3]] as const) {
      g.lineWidth = width;
      g.globalAlpha = fade * alpha;
      for (let i = 0; i * cell < w + cell; i++) {
        g.strokeStyle = i % 2 ? c1 : c2;
        g.beginPath();
        for (let y = 0; y <= H + 14; y += 14) put(columnX(i, y), y);
        g.stroke();
      }
      for (let i = 1; i * cell < H; i++) {
        g.strokeStyle = i % 2 ? c2 : c1;
        g.beginPath();
        for (let x = 0; x <= w + 14; x += 14) put(x0 + x, rowY(i, x0 + x));
        g.stroke();
      }
    }
    g.fillStyle = '#ffffff';
    const dots = Array.from(this.levels, () => new Path2D());
    for (let i = 0; i * cell < w + cell; i++) {
      for (let j = 1; j * cell < H; j++) {
        const at = (i * 3 + j) % this.levels.length;
        const v = this.levels[at];
        const x = columnX(i, j * cell);
        const y = rowY(j, x);
        const [dx, dy] = this.push(x, y, now);
        const r = 1.4 + v * 1.8;
        dots[at].moveTo(x + dx + r, y + dy);
        dots[at].arc(x + dx, y + dy, r, 0, Math.PI * 2);
      }
    }
    dots.forEach((dot, i) => {
      g.globalAlpha = fade * (0.25 + this.levels[i] * 0.75);
      g.fill(dot);
    });
    this.drawBars(g, x0, w, H, H * 0.36, c1, c2, 0.55 * fade, !right);
    g.restore();
  }
}
