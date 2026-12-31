import PRECOMPUTED_HULLS from './duo-hulls.generated.json';
/**
 * Combo-50 duo flourish: twin rings drawn behind the pair as a wide halo that clears both dancers.
 * Rings are fitted to the opaque outline of the duo art on screen, so they suit any pairing.
 * All sizes are CSS px.
 */

export type Point = readonly [number, number];

export const DUO_FLOURISH_COMBO = 50;
export const DUO_FLOURISH_MS = 1400;
/** A duo that is still loading in when the streak reaches 50 may start the flourish this much later. */
export const DUO_FLOURISH_WAIT_MS = 4000;
/** Clear space between the dancers' outline and the ring centre line. */
export const DUO_HALO_PAD = 15;
const TILT = 0.11;

/** Progress 0.3..1: quick attack, a hold near the brightest point, then a fade. */
export function flourishProgress(elapsedMs: number): number {
  if (elapsedMs < 100) return 0.3 + (0.15 * Math.max(0, elapsedMs)) / 100;
  if (elapsedMs < 520) return 0.45 + (0.17 * (elapsedMs - 100)) / 420;
  return Math.min(1, 0.62 + (0.38 * (elapsedMs - 520)) / (DUO_FLOURISH_MS - 520));
}

/** Plays once per streak, when the combo reaches 50 with the duo on stage. */
export class DuoFlourishTrigger {
  private prevCombo = 0;
  private armedAt: number | null = null;
  private startedAt: number | null = null;

  /** True when this combo takes the streak to the milestone. Ask before update(). */
  reaches(combo: number): boolean {
    return this.prevCombo < DUO_FLOURISH_COMBO && combo >= DUO_FLOURISH_COMBO;
  }

  /** Returns the flourish progress, or null when there are no rings. */
  update(combo: number, now: number, duoOnStage: boolean): number | null {
    if (combo < DUO_FLOURISH_COMBO) {
      this.armedAt = null;
      this.startedAt = null;
      this.prevCombo = combo;
      return null;
    }
    if (this.prevCombo < DUO_FLOURISH_COMBO) this.armedAt = now;
    this.prevCombo = combo;
    if (this.armedAt !== null && duoOnStage) {
      if (now - this.armedAt <= DUO_FLOURISH_WAIT_MS) this.startedAt = now;
      this.armedAt = null;
    }
    if (this.startedAt === null) return null;
    const elapsed = now - this.startedAt;
    if (elapsed >= DUO_FLOURISH_MS) {
      this.startedAt = null;
      return null;
    }
    return duoOnStage ? flourishProgress(elapsed) : null;
  }
}

export function convexHull(points: readonly Point[]): Point[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (seq: readonly Point[]) => {
    const h: Point[] = [];
    for (const q of seq) {
      while (h.length >= 2 && cross(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

const hulls = new WeakMap<HTMLImageElement, Point[]>();

/** Outline of the opaque pixels as a hull in 0..1 image coordinates. Read once per frame image. */
const precomputedHulls = PRECOMPUTED_HULLS as unknown as Record<string, Point[]>;

export function imageHull(img: HTMLImageElement): Point[] {
  const cached = hulls.get(img);
  if (cached) return cached;
  const m = img.src && img.src.match(/dancers\/duo\/[^?#]+/);
  if (m && precomputedHulls[m[0]]) {
    const h = precomputedHulls[m[0]]!;
    hulls.set(img, h);
    return h;
  }
  const w = 192;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return [];
  g.drawImage(img, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  const points: Point[] = [];
  for (let y = 0; y < h; y++) {
    let lo = -1;
    let hi = -1;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! <= 24) continue;
      if (lo < 0) lo = x;
      hi = x;
    }
    if (lo < 0) continue;
    for (const px of [lo / w, (hi + 1) / w]) points.push([px, y / h], [px, (y + 1) / h]);
  }
  const hull = convexHull(points);
  hulls.set(img, hull);
  return hull;
}

export interface HaloRing {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
}

export interface Halo {
  rings: [HaloRing, HaloRing];
  /** Half the larger side of the pair's bounds, for the soft glow. */
  reach: number;
}

/**
 * Smallest twin ellipses (tilted opposite ways) that hold every point with DUO_HALO_PAD to spare,
 * kept inside minX..maxX when the pair leaves room for that. The top may run off the stage.
 */
export function fitHalo(points: readonly Point[], minX: number, maxX: number): Halo {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const bx = (x0 + x1) / 2;
  const by = (y0 + y1) / 2;
  const hw = Math.max(1, (x1 - x0) / 2);
  const hh = Math.max(1, (y1 - y0) / 2);
  const n = points.length;
  const u = new Float64Array(n);
  const v = new Float64Array(n);
  const ring = (rot: number): HaloRing => {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    let best: HaloRing | null = null;
    let bestCost = Infinity;
    let wide: HaloRing | null = null;
    let wideCost = Infinity;
    const evalCenter = (dx: number, dy: number) => {
      const cx = bx + dx;
      const cy = by + dy;
      let um = 0;
      for (let i = 0; i < n; i++) {
        const px = points[i]![0] - cx;
        const py = points[i]![1] - cy;
        u[i] = px * c + py * s;
        v[i] = py * c - px * s;
        um = Math.max(um, Math.abs(u[i]!));
      }
      const from = um + 2;
      const to = Math.max(from, hw * 1.75);
      const evalA = (a: number) => {
        let b = 0;
        for (let i = 0; i < n; i++) {
          const q = u[i]! / a;
          b = Math.max(b, Math.abs(v[i]!) / Math.sqrt(1 - q * q));
        }
        const rx = a + DUO_HALO_PAD;
        const ry = b + DUO_HALO_PAD;
        const cost = rx * ry * (1 + 0.15 * Math.abs(rx / ry - hw / hh));
        if (cost < wideCost) { wideCost = cost; wide = { cx, cy, rx, ry, rot }; }
        if (cost < bestCost) {
          const ex = Math.hypot(rx * c, ry * s);
          if (cx - ex >= minX && cx + ex <= maxX) {
            bestCost = cost;
            best = { cx, cy, rx, ry, rot };
          }
        }
        return cost;
      };
      let lo = from, hi = to;
      if (hi <= lo + 0.5) { evalA(lo); return; }
      const invPhi = 0.6180339887498949;
      let x1 = hi - (hi - lo) * invPhi, x2 = lo + (hi - lo) * invPhi;
      let f1 = evalA(x1), f2 = evalA(x2);
      for (let k = 0; k < 12; k++) {
        if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - (hi - lo) * invPhi; f1 = evalA(x1); }
        else { lo = x1; x1 = x2; f1 = f2; x2 = lo + (hi - lo) * invPhi; f2 = evalA(x2); }
      }
      evalA(from); evalA((lo + hi) * 0.5);
    };
    let bestDx = 0, bestDy = 0, coarseCost = Infinity;
    for (let dx = -20; dx <= 20; dx += 8) {
      for (let dy = -24; dy <= 24; dy += 8) {
        const prev = Math.min(bestCost, wideCost);
        evalCenter(dx, dy);
        const cur = Math.min(bestCost, wideCost);
        if (cur < coarseCost || cur < prev) { coarseCost = cur; bestDx = dx; bestDy = dy; }
      }
    }
    for (let dx = Math.max(-20, bestDx - 4); dx <= Math.min(20, bestDx + 4); dx += 4) {
      for (let dy = Math.max(-24, bestDy - 4); dy <= Math.min(24, bestDy + 4); dy += 4) {
        if ((dx + 20) % 8 === 0 && (dy + 24) % 8 === 0) continue;
        evalCenter(dx, dy);
      }
    }
    return (best ?? wide)!;
  };
  return { rings: [ring(TILT), ring(-TILT)], reach: Math.max(hw, hh) };
}

const RING_COLORS = ['46,233,255', '255,190,70'] as const;

/** Additive halo. Call before the dancers are drawn so they stay in front. */
export function drawDuoHalo(ctx: CanvasRenderingContext2D, halo: Halo, progress: number, spin: boolean): void {
  const fade = Math.sin(Math.PI * Math.min(1, Math.max(0, progress)));
  if (fade <= 0.001) return;
  const [a, b] = halo.rings;
  const cx = (a.cx + b.cx) / 2;
  const cy = (a.cy + b.cy) / 2;
  const ox = Math.max(a.rx, b.rx);
  const oy = Math.max(a.ry, b.ry);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter';
  const reach = halo.reach * 1.9;
  const glow = ctx.createRadialGradient(cx, cy, reach * 0.15, cx, cy, reach);
  glow.addColorStop(0, `rgba(255,190,120,${0.16 * fade})`);
  glow.addColorStop(0.55, `rgba(240,120,60,${0.12 * fade})`);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - reach, cy - reach, reach * 2, reach * 2);
  halo.rings.forEach((r, i) => {
    ctx.beginPath();
    ctx.ellipse(r.cx, r.cy, r.rx, r.ry, r.rot, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = `rgba(${RING_COLORS[i]},${0.8 * fade})`;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(255,255,255,${0.55 * fade})`;
    ctx.stroke();
  });
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + (spin ? progress * 0.5 : 0);
    const r1 = 1.16 + 0.08 * (i % 2 ? 1 : 0.4);
    ctx.strokeStyle = i % 2 ? `rgba(46,233,255,${0.6 * fade})` : `rgba(255,196,80,${0.6 * fade})`;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * ox * 1.09, cy + Math.sin(angle) * oy * 1.09);
    ctx.lineTo(cx + Math.cos(angle) * ox * r1, cy + Math.sin(angle) * oy * r1);
    ctx.stroke();
  }
  ctx.restore();
}
