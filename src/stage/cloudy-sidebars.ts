/**
 * Cloudy gameplay sidebar splashes, character motifs, prop/fan rims & spectra,
 * emblem tier scaling helpers, and lower bar-cap ticks (UV-27c).
 * Desktop gameplay sidebars only (width > 960, hidden in Focus Mode).
 *
 * Perf-optimized for older PCs: zero per-frame shadowBlur, batched motif paths
 * with 2-pass additive neon glow, pre-baked blurred rim-flash sprites, cached
 * bar-cap vertical glow strips & halo discs, and fast 128x128 cloud synthesis.
 */
import type { CharacterId } from '../dancers/characters';
import type { MotionPrefs, VfTier } from './visual-feedback';
import type { Rect } from './fever-comets';

export type CloudyMotif = 'hex' | 'wave' | 'heart' | 'curl' | 'impact' | 'snow';

export interface CloudyCharStyle {
  a: string;
  b: string;
  motif: CloudyMotif;
}

export interface CloudyTierSpec {
  splash: number;
  viz: number;
  len: number;
  flash: number;
  every: number;
  grey: number;
  drift: number;
  n: number;
}

export const CLOUDY_STYLE: Record<CharacterId, CloudyCharStyle> = {
  neon:    { a: '#2ee9ff', b: '#e040fb', motif: 'hex' },
  ginger:  { a: '#ffc857', b: '#ff8a1e', motif: 'wave' },
  cherry:  { a: '#ff5fa8', b: '#ff2d55', motif: 'heart' },
  sage:    { a: '#5dffc2', b: '#ff9ad0', motif: 'curl' },
  cadence: { a: '#ff2d7e', b: '#f4f4f6', motif: 'impact' },
  drifa:   { a: '#a8e6ff', b: '#7f8cff', motif: 'snow' },
};

export const CLOUDY_TIER: Record<VfTier, CloudyTierSpec> = {
  dismal:  { splash: 0.17, viz: 0.16, len: 0.35, flash: 0.26, every: 4, grey: 0.55, drift: 0.25, n: 24 },
  neutral: { splash: 0.27, viz: 0.24, len: 0.58, flash: 0.46, every: 2, grey: 0.22, drift: 0.50, n: 32 },
  high:    { splash: 0.38, viz: 0.34, len: 0.82, flash: 0.70, every: 1, grey: 0.00, drift: 0.75, n: 40 },
  peak:    { splash: 0.46, viz: 0.46, len: 1.00, flash: 0.95, every: 1, grey: 0.00, drift: 1.00, n: 52 },
};

export const CLOUDY_SPOTS: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  [[0.46, 0.17, 1.00], [0.34, 0.53, 0.92], [0.62, 0.86, 1.05]],
  [[0.56, 0.15, 0.94], [0.68, 0.47, 1.00], [0.40, 0.84, 1.05]],
];

/** Added cloudy splashes in the vertical gaps between the three existing spots, alternating outer/inner. */
export const CLOUDY_ADDED: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
  [[0.20, 0.385, 0.50], [0.80, 0.705, 0.50]],
  [[0.80, 0.345, 0.50], [0.20, 0.665, 0.50]],
];

export interface CloudyClock {
  t: number;
  unit: number;
  n: number;
  ph: number;
  beat: number;
}

export interface VenueAnchorRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'prop' | 'figure';
  side: 0 | 1;
  idx: number;
}

export interface CloudySidebarReport {
  drawn: boolean;
  character: CharacterId;
  tier: VfTier;
  existingSpots: number;
  addedSpots: number;
  phase: number;
  still: boolean;
}

export type Rgb = readonly [number, number, number];

const hexCache = new Map<string, Rgb>();
function hexRgb(h: string): Rgb {
  let c = hexCache.get(h);
  if (!c) {
    c = [
      parseInt(h.slice(1, 3), 16),
      parseInt(h.slice(3, 5), 16),
      parseInt(h.slice(5, 7), 16),
    ];
    hexCache.set(h, c);
  }
  return c;
}

export function mixColor(hex: string, grey: number): Rgb {
  const [r, g, b] = hexRgb(hex);
  if (grey <= 0) return [r, g, b];
  const inv = 1 - grey;
  const g120 = 120 * grey;
  return [
    Math.round(r * inv + g120),
    Math.round(g * inv + g120),
    Math.round(b * inv + g120),
  ];
}

function rgba(c: Rgb, a: number): string {
  const clamped = a <= 0 ? 0 : a >= 1 ? 1 : a;
  return `rgba(${c[0]},${c[1]},${c[2]},${clamped.toFixed(3)})`;
}

export function cloudyClock(chartTime: number, bpm: number): CloudyClock {
  const safeBpm = bpm > 0 ? bpm : 120;
  let unit = 60 / safeBpm;
  while (unit < 1 / 3) unit *= 2; // never more than 3 flashes per second
  const t = Math.max(0, chartTime);
  return {
    t,
    unit,
    n: Math.floor(t / unit),
    ph: (t / unit) % 1,
    beat: (t / (60 / safeBpm)) % 1,
  };
}

/** On-phase flash envelope for existing splashes, rims, and bar-cap ticks. */
export function cloudyFlash(group: number, tier: CloudyTierSpec, clock: CloudyClock, still: boolean): number {
  if (still) return 0.3;
  if (((clock.n + group) % tier.every) !== 0) return 0;
  return clock.ph < 0.42 ? 1 - clock.ph * 1.1 : 0;
}

/** Opposite-phase flash envelope for added gap splashes (lit after .48, dark before .42). */
export function cloudyFlashAdded(group: number, tier: CloudyTierSpec, clock: CloudyClock, still: boolean): number {
  if (still) return 0.3;
  if (((clock.n + group) % tier.every) !== 0) return 0;
  if (clock.ph < 0.48) return 0;
  const q = (clock.ph - 0.48) / 0.52;
  return q < 0.3 ? q / 0.3 : 1 - ((q - 0.3) / 0.7) * 0.8;
}

export function cloudyBand(i: number, t: number, clock: CloudyClock, still: boolean): number {
  if (still) return 0.45;
  const kick = Math.exp(-clock.beat * 4);
  return Math.min(
    1,
    0.25 +
      0.45 * kick * (i % 3 === 0 ? 1 : 0.55) +
      0.3 * Math.abs(Math.sin(i * 2.17 + t * 3.1) * Math.sin(i * 0.63 - t * 1.7)),
  );
}

export function emblemTierAlpha(tier: VfTier): number {
  if (tier === 'dismal') return 0.45;
  if (tier === 'neutral') return 0.7;
  return 1;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

interface GlowSpriteEntry {
  canvas: HTMLCanvasElement;
  pad: number;
  srcW: number;
  srcH: number;
}

/**
 * Stroke a batched path with a 2-pass additive neon glow (outer soft halo + crisp core),
 * eliminating per-stroke shadowBlur while preserving the glowing motif look.
 */
function strokeNeonBatch(
  g: CanvasRenderingContext2D,
  col: Rgb,
  alpha: number,
  coreW: number,
  fl: number,
  trace: () => void,
): void {
  g.beginPath();
  trace();
  // Soft outer halo pass (replaces shadowBlur = 5 + 7*fl)
  g.strokeStyle = rgba(col, alpha * (0.24 + 0.16 * fl));
  g.lineWidth = coreW + 3.6 + 3.4 * fl;
  g.stroke();
  // Crisp bright core pass
  g.strokeStyle = rgba(col, alpha);
  g.lineWidth = coreW;
  g.stroke();
}

export class CloudySidebars {
  private sprites = new Map<string, HTMLCanvasElement>();
  private rimGlows = new Map<string, GlowSpriteEntry>();
  private barGrads = new Map<string, HTMLCanvasElement>();
  private haloDiscs = new Map<string, HTMLCanvasElement>();
  private edgeFadeKey = '';
  private edgeGradL: CanvasGradient | null = null;
  private edgeGradR: CanvasGradient | null = null;
  private cloudLayer: HTMLCanvasElement | null = null;
  report: CloudySidebarReport | null = null;

  private cloudSprite(color: Rgb, seed: number): HTMLCanvasElement {
    const key = `${color[0]},${color[1]},${color[2]}:${seed}`;
    const cached = this.sprites.get(key);
    if (cached) return cached;
    // 128x128 (4x fewer pixels than 256x256): soft clouds are stretched to ~300px with bilinear smoothing.
    const S = 128;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    if (!g) {
      this.sprites.set(key, c);
      return c;
    }
    const r = makeRng(seed);
    const half = S * 0.5;
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * S * 0.26;
      const x = half + Math.cos(a) * d;
      const y = half + Math.sin(a) * d * 0.85;
      const R = S * (0.1 + r() * 0.17);
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, rgba(color, 0.26));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
    }
    const grid = new Float32Array(33 * 33);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    const noise = (x: number, y: number) => {
      const xi = x | 0;
      const yi = y | 0;
      const fx = x - xi;
      const fy = y - yi;
      const x0 = xi % 33;
      const x1 = (xi + 1) % 33;
      const y0 = (yi % 33) * 33;
      const y1 = ((yi + 1) % 33) * 33;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = grid[y0 + x0]! * (1 - sx) + grid[y0 + x1]! * sx;
      const b = grid[y1 + x0]! * (1 - sx) + grid[y1 + x1]! * sx;
      return a * (1 - sy) + b * sy;
    };
    const img = g.getImageData(0, 0, S, S);
    const data = img.data;
    const invHalf = 1 / half;
    for (let y = 0; y < S; y++) {
      const dy = y - half;
      const dy2 = dy * dy;
      const yA = (y * 2) / 34;
      const yB = (y * 2) / 13 + 3;
      for (let x = 0; x < S; x++) {
        const idx = (y * S + x) * 4 + 3;
        const a0 = data[idx]!;
        if (a0 === 0) continue;
        const n = noise((x * 2) / 34, yA) * 0.62 + noise((x * 2) / 13 + 7, yB) * 0.38;
        const dx = x - half;
        const edge = Math.max(0, 1 - Math.sqrt(dx * dx + dy2) * invHalf);
        const mult = Math.max(0, Math.min(1.5, (n - 0.22) * 2.3)) * Math.min(1, edge * 2.6);
        data[idx] = Math.round(a0 * mult);
      }
    }
    g.putImageData(img, 0, 0);
    this.sprites.set(key, c);
    return c;
  }

  /** Pre-baked tinted & blurred rim-flash sprite (zero per-frame shadowBlur). */
  private rimGlowSprite(img: HTMLImageElement, color: Rgb, blurPx: number): GlowSpriteEntry {
    const qBlur = Math.max(4, Math.round(blurPx / 4) * 4);
    const key = `${img.src}:${color[0]},${color[1]},${color[2]}:${qBlur}`;
    const cached = this.rimGlows.get(key);
    if (cached) return cached;
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    // Cap bake dimensions so huge source PNGs stay fast & compact
    const scale = Math.min(1, 256 / Math.max(1, srcW, srcH));
    const bw = Math.max(1, Math.round(srcW * scale));
    const bh = Math.max(1, Math.round(srcH * scale));
    const pad = Math.ceil(qBlur * 1.6);
    const tint = document.createElement('canvas');
    tint.width = bw;
    tint.height = bh;
    const tg = tint.getContext('2d');
    if (tg) {
      tg.drawImage(img, 0, 0, bw, bh);
      tg.globalCompositeOperation = 'source-in';
      tg.fillStyle = rgba(color, 1);
      tg.fillRect(0, 0, bw, bh);
    }
    const out = document.createElement('canvas');
    out.width = bw + pad * 2;
    out.height = bh + pad * 2;
    const og = out.getContext('2d');
    if (og) {
      og.shadowColor = rgba(color, 1);
      og.shadowBlur = qBlur;
      og.drawImage(tint, pad, pad);
    }
    const entry: GlowSpriteEntry = { canvas: out, pad: pad / scale, srcW, srcH };
    this.rimGlows.set(key, entry);
    return entry;
  }

  /** Pre-baked 1x64 vertical fade strip for bar-cap downward glow. */
  private barGradStrip(col: Rgb): HTMLCanvasElement {
    const key = `${col[0]},${col[1]},${col[2]}`;
    const cached = this.barGrads.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, rgba(col, 1));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, 1, 64);
    }
    this.barGrads.set(key, c);
    return c;
  }

  /** Pre-baked 64x64 soft radial glow disc for gutter figure/prop backing glow. */
  private haloDisc(col: Rgb): HTMLCanvasElement {
    const key = `${col[0]},${col[1]},${col[2]}`;
    const cached = this.haloDiscs.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, rgba(col, 1));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }
    this.haloDiscs.set(key, c);
    return c;
  }

  private drawMotif(
    g: CanvasRenderingContext2D,
    kind: CloudyMotif,
    x: number,
    y: number,
    R: number,
    T: CloudyTierSpec,
    colA: Rgb,
    colB: Rgb,
    t: number,
    seed: number,
    fl: number,
    clock: CloudyClock,
    still: boolean,
  ): void {
    const n = T.n;
    const alpha = T.viz * (0.75 + 0.45 * fl);
    const lw = T.len > 1 ? 3 : 2.2;
    g.save();
    g.translate(x, y);
    g.lineCap = 'round';

    const radialBatched = (pt: (u: number) => readonly [number, number, number, number], count: number) => {
      for (let parity = 0; parity < 2; parity++) {
        strokeNeonBatch(g, parity ? colA : colB, alpha, lw, fl, () => {
          for (let i = parity; i < count; i += 2) {
            const p = pt(i / count);
            const L = R * 0.42 * T.len * cloudyBand(i + seed, t, clock, still);
            g.moveTo(p[0], p[1]);
            g.lineTo(p[0] + p[2] * L, p[1] + p[3] * L);
          }
        });
      }
    };

    if (kind === 'hex') {
      radialBatched((u) => {
        const k = Math.floor(u * 6);
        const f = u * 6 - k;
        const a0 = (k * Math.PI) / 3;
        const a1 = a0 + Math.PI / 3;
        const px = (Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * R * 0.5;
        const py = (Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * R * 0.5;
        const a = (a0 + a1) / 2;
        return [px, py, Math.cos(a), Math.sin(a)] as const;
      }, n);
    } else if (kind === 'heart') {
      const s = R * 0.032;
      radialBatched((u) => {
        const a = u * 6.283;
        const sa = Math.sin(a);
        const hx = 16 * sa * sa * sa;
        const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
        const m = Math.sqrt(hx * hx + hy * hy) || 1;
        return [hx * s, hy * s, hx / m, hy / m] as const;
      }, n);
    } else if (kind === 'impact') {
      const perRing = Math.round(n / 3);
      for (let parity = 0; parity < 2; parity++) {
        strokeNeonBatch(g, parity ? colA : colB, alpha, lw, fl, () => {
          for (let k = 0; k < 3; k++) {
            const rr = R * (0.22 + 0.22 * k);
            for (let i = parity; i < perRing; i += 2) {
              const a = (i / perRing) * 6.283 + k * 0.2;
              const cs = Math.cos(a);
              const sn = Math.sin(a);
              const L = R * 0.42 * T.len * cloudyBand(i + seed, t, clock, still);
              const px = cs * rr;
              const py = sn * rr;
              g.moveTo(px, py);
              g.lineTo(px + cs * L, py + sn * L);
            }
          }
        });
      }
      strokeNeonBatch(g, colB, alpha * 0.8, 2, fl, () => {
        g.arc(0, 0, R * (0.3 + 0.5 * (still ? 0.5 : clock.ph)), 0, 6.283);
      });
    } else if (kind === 'snow') {
      const m = Math.max(3, Math.round(n / 8));
      // 6 main snowflake arms batched into 1 neon stroke
      strokeNeonBatch(g, colA, alpha * 0.7, 1.2, fl, () => {
        for (let arm = 0; arm < 6; arm++) {
          const a = (arm * Math.PI) / 3 + t * 0.05;
          g.moveTo(0, 0);
          g.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9);
        }
      });
      // Odd & even branches batched into 2 neon strokes
      for (let parity = 0; parity < 2; parity++) {
        strokeNeonBatch(g, parity ? colA : colB, alpha, 2.2, fl, () => {
          for (let arm = 0; arm < 6; arm++) {
            const a = (arm * Math.PI) / 3 + t * 0.05;
            const cs = Math.cos(a);
            const sn = Math.sin(a);
            const csL = Math.cos(a - 1.05);
            const snL = Math.sin(a - 1.05);
            const csR = Math.cos(a + 1.05);
            const snR = Math.sin(a + 1.05);
            for (let i = 1; i <= m; i++) {
              if ((i & 1) !== parity) continue;
              const d = (R * 0.85 * i) / m;
              const L = R * 0.24 * T.len * cloudyBand(i + arm + seed, t, clock, still);
              const bx = cs * d;
              const by = sn * d;
              g.moveTo(bx, by);
              g.lineTo(bx + csL * L, by + snL * L);
              g.moveTo(bx, by);
              g.lineTo(bx + csR * L, by + snR * L);
            }
          }
        });
      }
    } else if (kind === 'wave') {
      const halfN = n / 2;
      const denom = Math.max(1, halfN - 1);
      // Center row (colA)
      strokeNeonBatch(g, colA, alpha, 3, fl, () => {
        for (let i = 0; i < halfN; i++) {
          const u = i / denom;
          const px = (u - 0.5) * R * 1.9;
          const env = Math.sin(Math.PI * u);
          const h = 3 + R * 0.34 * T.len * cloudyBand(i + seed, t, clock, still) * env;
          const cy = Math.sin(u * 6 + t * 1.4) * R * 0.1;
          g.moveTo(px, cy - h * 0.5);
          g.lineTo(px, cy + h * 0.5);
        }
      });
      // Outer rows -1 and +1 (colB)
      strokeNeonBatch(g, colB, alpha * 0.7, 3, fl, () => {
        for (const row of [-1, 1]) {
          for (let i = 0; i < halfN; i++) {
            const u = i / denom;
            const px = (u - 0.5) * R * 1.9;
            const env = Math.sin(Math.PI * u);
            const h = 3 + R * 0.34 * T.len * cloudyBand(i + row * 5 + seed, t, clock, still) * env;
            const cy = row * R * 0.42 + Math.sin(u * 6 + t * 1.4 + row) * R * 0.1;
            g.moveTo(px, cy - h * 0.5);
            g.lineTo(px, cy + h * 0.5);
          }
        }
      });
    } else if (kind === 'curl') {
      const dotR = 1.6 + fl * 1.2;
      for (let k = 0; k < 3; k++) {
        const col = k % 2 ? colB : colA;
        const pts: number[] = [];
        strokeNeonBatch(g, col, alpha, 2, fl, () => {
          for (let i = 0; i <= n; i++) {
            const u = i / n;
            const px = (u - 0.5) * R * 1.9;
            const amp = R * 0.2 * T.len * cloudyBand(i + k * 7 + seed, t, clock, still) * Math.sin(Math.PI * u);
            const py = (k - 1) * R * 0.36 + Math.sin(u * 14 + t * 2.2 + k * 2) * amp;
            if (i) g.lineTo(px, py);
            else g.moveTo(px, py);
            if (i % 4 === 2) pts.push(px, py - amp * 0.9 - 3);
          }
        });
        // Batched glowing dots (soft halo + core)
        g.fillStyle = rgba(col, alpha * (0.3 + 0.18 * fl));
        g.beginPath();
        for (let p = 0; p < pts.length; p += 2) {
          const dx = pts[p]!;
          const dy = pts[p + 1]!;
          g.moveTo(dx + dotR * 2.2, dy);
          g.arc(dx, dy, dotR * 2.2, 0, 6.283);
        }
        g.fill();
        g.fillStyle = rgba(col, alpha);
        g.beginPath();
        for (let p = 0; p < pts.length; p += 2) {
          const dx = pts[p]!;
          const dy = pts[p + 1]!;
          g.moveTo(dx + dotR, dy);
          g.arc(dx, dy, dotR, 0, 6.283);
        }
        g.fill();
      }
    }
    g.restore();
  }

  /**
   * Draw the cloudy backdrop (existing 3 spots + added 2 gap spots per side, character motifs,
   * and audience/rig spectra under venue figures & props) on the freshly cleared side-layer canvas.
   * Softens toward the cabinet edge with destination-out before venue/visualizer/strobe/FEVER draw on top.
   */
  drawBackdrop(input: {
    ctx: CanvasRenderingContext2D;
    viewport: { w: number; h: number };
    stage: Rect;
    character: CharacterId;
    tier: VfTier;
    prefs: MotionPrefs;
    clock: CloudyClock;
    anchors: ReadonlyArray<VenueAnchorRect>;
    /** The look has its own surroundings under this. */
    solid?: boolean;
  }): void {
    const { ctx: g, viewport, stage, character, tier, prefs, clock, anchors } = input;
    const still = Boolean(prefs.calmBackground || prefs.reducedMotion);
    const W = viewport.w;
    const H = viewport.h;
    if (W <= 960 || prefs.focusMode) {
      this.report = { drawn: false, character, tier, existingSpots: 0, addedSpots: 0, phase: clock.ph, still };
      return;
    }
    const st = CLOUDY_STYLE[character];
    if (!st) {
      this.report = { drawn: false, character, tier, existingSpots: 0, addedSpots: 0, phase: clock.ph, still };
      return;
    }
    const T = CLOUDY_TIER[tier];
    const t = still ? 1 : clock.t;
    const colStyleA = mixColor(st.a, T.grey);
    const colStyleB = mixColor(st.b, T.grey);
    const guts: ReadonlyArray<readonly [number, number]> = [
      [0, stage.left - 10],
      [stage.right + 10, W],
    ];
    let existingSpots = 0;
    let addedSpots = 0;

    // Pass 2: render the 20 giant soft cloud splashes onto a 0.35x offscreen layer (~8x less pixel fillrate!)
    const cloudScale = 0.35;
    const cw = Math.max(1, Math.round(W * cloudScale));
    const ch = Math.max(1, Math.round(H * cloudScale));
    let cl = this.cloudLayer;
    if (!cl) {
      cl = document.createElement('canvas');
      this.cloudLayer = cl;
    }
    if (cl.width !== cw || cl.height !== ch) {
      cl.width = cw;
      cl.height = ch;
    }
    const cg = cl.getContext('2d');
    if (cg) {
      cg.setTransform(cloudScale, 0, 0, cloudScale, 0, 0);
      cg.clearRect(0, 0, W, H);
      cg.globalCompositeOperation = 'lighter';
    }

    guts.forEach(([x0, x1], side) => {
      const gw = x1 - x0;
      if (gw < 90) return;
      g.save();
      g.beginPath();
      g.rect(x0, 0, gw, H);
      g.clip();
      g.globalCompositeOperation = 'lighter';

      // Collect spot positions once for both soft clouds (0.35x) and crisp motifs (1x)
      const motifQueue: Array<{ x: number; y: number; R: number; col: Rgb; col2: Rgb; seed: number; fl: number }> = [];

      if (cg) {
        cg.save();
        cg.beginPath();
        cg.rect(x0, 0, gw, H);
        cg.clip();
      }

      CLOUDY_SPOTS[side]!.forEach(([u, v, sc], i) => {
        const swap = ((i + side) & 1) === 1;
        const col = swap ? colStyleB : colStyleA;
        const col2 = swap ? colStyleA : colStyleB;
        const fl = cloudyFlash((i + side) % 2, T, clock, still);
        const x = x0 + u * gw + Math.sin(t * 0.31 * T.drift + i * 2 + side) * 16 * T.drift;
        const y = v * H + Math.cos(t * 0.23 * T.drift + i) * 14 * T.drift;
        const R = gw * 0.62 * sc * (1 + 0.05 * cloudyBand(i, t, clock, still));
        const target = cg || g;
        target.globalAlpha = Math.min(1, T.splash * (1 + 0.35 * fl));
        target.drawImage(this.cloudSprite(col, 11 + i * 7 + side), x - R, y - R, R * 2, R * 2);
        target.globalAlpha = Math.min(1, T.splash * 0.7);
        target.drawImage(this.cloudSprite(col2, 91 + i * 5 + side), x - R * 0.55 + R * 0.28, y - R * 0.55 + R * 0.2, R * 1.1, R * 1.1);
        motifQueue.push({ x, y, R: R * (0.36 + 0.1 * T.len), col, col2, seed: i * 13 + side * 5, fl });
        existingSpots++;
      });

      CLOUDY_ADDED[side]!.forEach(([u, v, sc], j) => {
        const i = j + 3;
        const swap = ((j + side) & 1) === 1;
        const col = swap ? colStyleB : colStyleA;
        const col2 = swap ? colStyleA : colStyleB;
        const fl = cloudyFlashAdded((j + side) % 2, T, clock, still);
        const x = x0 + u * gw + Math.sin(t * 0.31 * T.drift + i * 2 + side) * 10 * T.drift;
        const y = v * H + Math.cos(t * 0.23 * T.drift + i) * 9 * T.drift;
        const R = gw * 0.62 * sc * (1 + 0.05 * cloudyBand(i, t, clock, still));
        const target = cg || g;
        target.globalAlpha = Math.min(1, T.splash * (1 + 0.9 * fl));
        target.drawImage(this.cloudSprite(col, 211 + j * 7 + side), x - R, y - R, R * 2, R * 2);
        target.globalAlpha = Math.min(1, T.splash * (0.6 + 0.5 * fl));
        target.drawImage(this.cloudSprite(col2, 291 + j * 5 + side), x - R * 0.55 + R * 0.28, y - R * 0.55 + R * 0.2, R * 1.1, R * 1.1);
        motifQueue.push({ x, y, R: R * (0.4 + 0.1 * T.len), col, col2, seed: i * 13 + side * 5, fl });
        addedSpots++;
      });

      if (cg) {
        cg.restore();
        // Single bilinear blit of this gutter's soft clouds onto the main side layer
        g.globalAlpha = 1;
        const sx0 = x0 * cloudScale;
        const sw = gw * cloudScale;
        g.drawImage(cl, sx0, 0, sw, ch, x0, 0, gw, H);
      }

      // Draw crisp character motifs at native 1:1 resolution on top of the soft clouds
      g.globalAlpha = 1;
      for (const m of motifQueue) {
        this.drawMotif(g, st.motif, m.x, m.y, m.R, T, m.col, m.col2, t, m.seed, m.fl, clock, still);
      }

      // Audience riser spectra under gutter figures & rig spectra under side props.
      for (const r of anchors) {
        if (r.side !== side) continue;
        const col = r.idx ? colStyleB : colStyleA;
        if (r.kind === 'figure') {
          const fl = cloudyFlash(side + r.idx, T, clock, still);
          const bars = 9;
          const base = r.y + r.h / 2 + 24;
          const barA = rgba(col, (T.viz + 0.35 * fl) * 0.85);
          const barB = rgba(colStyleB, (T.viz + 0.35 * fl) * 0.85);
          for (let i = 0; i < bars; i++) {
            const bh = 3 + 22 * T.len * cloudyBand(i + r.idx * 7, t, clock, still);
            g.fillStyle = i % 2 ? barA : barB;
            g.fillRect(r.x - 25 + i * 5.8, base - bh, 3.4, bh);
          }
          const glowA = T.flash * fl * 0.42;
          if (glowA > 0.01) {
            const rad = r.h * (0.7 + 0.4 * T.len);
            g.globalAlpha = glowA;
            g.drawImage(this.haloDisc(col), r.x - rad, r.y - rad, rad * 2, rad * 2);
            g.globalAlpha = 1;
          }
        } else {
          const fl = cloudyFlash(side + 1, T, clock, still);
          const bars = 22;
          const top = r.y + r.h / 2 - 8;
          const barA = rgba(col, (T.viz + 0.3 * fl) * 0.75);
          const barB = rgba(colStyleB, (T.viz + 0.3 * fl) * 0.75);
          const stepX = (r.w * 0.84) / bars;
          const startX = r.x - r.w * 0.42;
          for (let i = 0; i < bars; i++) {
            const bh = 2 + 16 * T.len * cloudyBand(i * 2 + side, t, clock, still);
            g.fillStyle = i % 2 ? barA : barB;
            g.fillRect(startX + i * stepX, top - bh / 2, 2.6, bh);
          }
        }
      }

      g.restore();
    });

    // Soften toward the cabinet edge so nothing competes with the lanes (cached gradients).
    const fadeKey = `${stage.left}|${stage.right}`;
    if (this.edgeFadeKey !== fadeKey || !this.edgeGradL || !this.edgeGradR) {
      this.edgeFadeKey = fadeKey;
      const gL = g.createLinearGradient(stage.left - 10, 0, stage.left - 56, 0);
      gL.addColorStop(0, 'rgba(0,0,0,0.9)');
      gL.addColorStop(1, 'rgba(0,0,0,0)');
      this.edgeGradL = gL;
      const gR = g.createLinearGradient(stage.right + 10, 0, stage.right + 56, 0);
      gR.addColorStop(0, 'rgba(0,0,0,0.9)');
      gR.addColorStop(1, 'rgba(0,0,0,0)');
      this.edgeGradR = gR;
    }
    g.save();
    // Over a look's own surroundings the edge is shaded instead of cleared, so the page behind never shows.
    if (input.solid) g.globalAlpha = 0.5;
    else g.globalCompositeOperation = 'destination-out';
    g.fillStyle = this.edgeGradL;
    g.fillRect(stage.left - 56, 0, 46, H);
    g.fillStyle = this.edgeGradR;
    g.fillRect(stage.right + 10, 0, 46, H);
    g.restore();

    this.report = {
      drawn: existingSpots + addedSpots > 0,
      character,
      tier,
      existingSpots,
      addedSpots,
      phase: clock.ph,
      still,
    };
  }

  /** Rim flash overlay drawn right after a venue prop or gutter figure on the side layer. */
  drawVenueRimFlash(input: {
    ctx: CanvasRenderingContext2D;
    img: HTMLImageElement;
    x: number;
    y: number;
    w: number;
    h: number;
    character: CharacterId;
    kind: 'prop' | 'figure';
    side: 0 | 1;
    idx: number;
    tier: VfTier;
    clock: CloudyClock;
    still: boolean;
    dpr: number;
  }): void {
    const st = CLOUDY_STYLE[input.character];
    if (!st || !input.img.complete || input.img.naturalWidth < 2) return;
    const T = CLOUDY_TIER[input.tier];
    const fl = cloudyFlash(input.side + (input.kind === 'figure' ? input.idx : 1), T, input.clock, input.still);
    if (fl <= 0) return;
    const A = mixColor(input.idx ? st.b : st.a, T.grey);
    const blurPx = (input.kind === 'figure' ? 8 + 16 * T.len : 6 + 12 * T.len) * input.dpr;
    const glow = this.rimGlowSprite(input.img, A, blurPx);
    const padX = (glow.pad / Math.max(1, glow.srcW)) * input.w;
    const padY = (glow.pad / Math.max(1, glow.srcH)) * input.h;
    const { ctx } = input;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = T.flash * fl * (input.kind === 'figure' ? 0.62 : 0.36);
    ctx.drawImage(glow.canvas, input.x - padX, input.y - padY, input.w + padX * 2, input.h + padY * 2);
    ctx.globalAlpha = T.flash * fl * (input.kind === 'figure' ? 0.2 : 0.14);
    ctx.drawImage(input.img, input.x, input.y, input.w, input.h);
    ctx.restore();
  }

  /** Flash tick + downward glow above a lower-side visualizer bar cap (zero shadowBlur, cached gradient). */
  drawBarCapTick(input: {
    ctx: CanvasRenderingContext2D;
    character: CharacterId;
    barIndex: number;
    dx: number;
    dy: number;
    dw: number;
    tier: VfTier;
    clock: CloudyClock;
    still: boolean;
    dpr: number;
  }): void {
    const st = CLOUDY_STYLE[input.character];
    if (!st) return;
    const T = CLOUDY_TIER[input.tier];
    const fl = cloudyFlash(input.barIndex % 2, T, input.clock, input.still);
    if (fl <= 0) return;
    const col = mixColor(input.barIndex % 3 ? st.a : st.b, T.grey);
    const { ctx } = input;
    const bw = input.dw * 0.42;
    const bx = input.dx + (input.dw - bw) * 0.5;
    const capH = 3 + 3 * T.len;
    const glowPad = 5 * T.len;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Soft additive halo behind cap tick (replaces shadowBlur = 14 * T.len * dpr)
    ctx.fillStyle = rgba(col, T.flash * fl * 0.35);
    ctx.fillRect(bx - glowPad, input.dy + 4 - glowPad * 0.5, bw + glowPad * 2, capH + glowPad);
    // Bright core tick
    ctx.fillStyle = rgba(col, T.flash * fl);
    ctx.fillRect(bx, input.dy + 4, bw, capH);
    // Downward glow strip from cached 1x64 gradient canvas
    ctx.globalAlpha = T.flash * fl * 0.55;
    ctx.drawImage(this.barGradStrip(col), bx, input.dy + 4, bw, 70 * T.len);
    ctx.restore();
  }
}
