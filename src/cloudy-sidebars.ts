/**
 * Cloudy gameplay sidebar splashes, character motifs, prop/fan rims & spectra,
 * emblem tier scaling helpers, and lower bar-cap ticks (UV-27c).
 * Desktop gameplay sidebars only (width > 960, hidden in Focus Mode).
 */
import type { CharacterId } from './characters';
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

function hexRgb(h: string): Rgb {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

export function mixColor(hex: string, grey: number): Rgb {
  const [r, g, b] = hexRgb(hex);
  return [
    Math.round(r * (1 - grey) + 120 * grey),
    Math.round(g * (1 - grey) + 120 * grey),
    Math.round(b * (1 - grey) + 120 * grey),
  ];
}

function rgba(c: Rgb, a: number): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;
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

export class CloudySidebars {
  private sprites = new Map<string, HTMLCanvasElement>();
  private tints = new Map<string, HTMLCanvasElement>();
  report: CloudySidebarReport | null = null;

  private cloudSprite(color: Rgb, seed: number): HTMLCanvasElement {
    const key = `${color[0]},${color[1]},${color[2]}:${seed}`;
    const cached = this.sprites.get(key);
    if (cached) return cached;
    const S = 256;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    if (!g) {
      this.sprites.set(key, c);
      return c;
    }
    const r = makeRng(seed);
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * S * 0.26;
      const x = S / 2 + Math.cos(a) * d;
      const y = S / 2 + Math.sin(a) * d * 0.85;
      const R = S * (0.1 + r() * 0.17);
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, rgba(color, 0.26));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
    }
    const grid = Array.from({ length: 33 * 33 }, () => r());
    const noise = (x: number, y: number) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const fx = x - xi;
      const fy = y - yi;
      const v = (i: number, j: number) => grid[(j % 33) * 33 + (i % 33)]!;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      return (v(xi, yi) * (1 - sx) + v(xi + 1, yi) * sx) * (1 - sy) +
             (v(xi, yi + 1) * (1 - sx) + v(xi + 1, yi + 1) * sx) * sy;
    };
    const img = g.getImageData(0, 0, S, S);
    const data = img.data;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const n = noise(x / 34, y / 34) * 0.62 + noise(x / 13 + 7, y / 13 + 3) * 0.38;
        const edge = Math.max(0, 1 - Math.hypot(x - S / 2, y - S / 2) / (S / 2));
        const idx = (y * S + x) * 4 + 3;
        data[idx] = Math.round(data[idx]! * Math.max(0, Math.min(1.5, (n - 0.22) * 2.3)) * Math.min(1, edge * 2.6));
      }
    }
    g.putImageData(img, 0, 0);
    this.sprites.set(key, c);
    return c;
  }

  private tintedSprite(img: HTMLImageElement, color: Rgb): HTMLCanvasElement {
    const key = `${img.src}:${color[0]},${color[1]},${color[2]}`;
    const cached = this.tints.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    if (g) {
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = rgba(color, 1);
      g.fillRect(0, 0, c.width, c.height);
    }
    this.tints.set(key, c);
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
    g.save();
    g.translate(x, y);
    g.lineCap = 'round';
    g.shadowBlur = 5 + 7 * fl;
    g.shadowColor = rgba(colA, 0.9);
    const radial = (pt: (u: number) => readonly [number, number, number, number], count: number) => {
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const p = pt(u);
        const L = R * 0.42 * T.len * cloudyBand(i + seed, t, clock, still);
        g.strokeStyle = rgba(i % 2 ? colA : colB, alpha);
        g.lineWidth = T.len > 1 ? 3 : 2.2;
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(p[0] + p[2] * L, p[1] + p[3] * L);
        g.stroke();
      }
    };
    if (kind === 'hex') {
      radial((u) => {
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
      const H = (u: number) => {
        const a = u * 6.283;
        return [
          16 * Math.sin(a) ** 3,
          -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)),
        ] as const;
      };
      radial((u) => {
        const p = H(u);
        const s = R * 0.032;
        const m = Math.hypot(p[0], p[1]) || 1;
        return [p[0] * s, p[1] * s, p[0] / m, p[1] / m] as const;
      }, n);
    } else if (kind === 'impact') {
      for (let k = 0; k < 3; k++) {
        radial((u) => {
          const a = u * 6.283 + k * 0.2;
          const rr = R * (0.22 + 0.22 * k);
          return [Math.cos(a) * rr, Math.sin(a) * rr, Math.cos(a), Math.sin(a)] as const;
        }, Math.round(n / 3));
      }
      g.strokeStyle = rgba(colB, alpha * 0.8);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, R * (0.3 + 0.5 * (still ? 0.5 : clock.ph)), 0, 6.283);
      g.stroke();
    } else if (kind === 'snow') {
      for (let arm = 0; arm < 6; arm++) {
        const a = (arm * Math.PI) / 3 + t * 0.05;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const m = Math.max(3, Math.round(n / 8));
        g.strokeStyle = rgba(colA, alpha * 0.7);
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(cs * R * 0.9, sn * R * 0.9);
        g.stroke();
        for (let i = 1; i <= m; i++) {
          const d = (R * 0.85 * i) / m;
          const L = R * 0.24 * T.len * cloudyBand(i + arm + seed, t, clock, still);
          g.strokeStyle = rgba(i % 2 ? colA : colB, alpha);
          g.lineWidth = 2.2;
          g.beginPath();
          for (const s of [-1, 1]) {
            g.moveTo(cs * d, sn * d);
            g.lineTo(cs * d + Math.cos(a + s * 1.05) * L, sn * d + Math.sin(a + s * 1.05) * L);
          }
          g.stroke();
        }
      }
    } else if (kind === 'wave') {
      for (let row = -1; row <= 1; row++) {
        for (let i = 0; i < n / 2; i++) {
          const u = i / (n / 2 - 1);
          const px = (u - 0.5) * R * 1.9;
          const env = Math.sin(Math.PI * u);
          const h = 3 + R * 0.34 * T.len * cloudyBand(i + row * 5 + seed, t, clock, still) * env;
          const cy = row * R * 0.42 + Math.sin(u * 6 + t * 1.4 + row) * R * 0.1;
          g.strokeStyle = rgba(row ? colB : colA, alpha * (row ? 0.7 : 1));
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(px, cy - h / 2);
          g.lineTo(px, cy + h / 2);
          g.stroke();
        }
      }
    } else if (kind === 'curl') {
      for (let k = 0; k < 3; k++) {
        const col = k % 2 ? colB : colA;
        g.strokeStyle = rgba(col, alpha);
        g.lineWidth = 2;
        g.beginPath();
        const pts: Array<readonly [number, number, number]> = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const px = (u - 0.5) * R * 1.9;
          const amp = R * 0.2 * T.len * cloudyBand(i + k * 7 + seed, t, clock, still) * Math.sin(Math.PI * u);
          const py = (k - 1) * R * 0.36 + Math.sin(u * 14 + t * 2.2 + k * 2) * amp;
          if (i) g.lineTo(px, py);
          else g.moveTo(px, py);
          if (i % 4 === 2) pts.push([px, py, amp] as const);
        }
        g.stroke();
        g.fillStyle = rgba(col, alpha);
        for (const p of pts) {
          g.beginPath();
          g.arc(p[0], p[1] - p[2] * 0.9 - 3, 1.6 + fl * 1.2, 0, 6.283);
          g.fill();
        }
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
    const guts: ReadonlyArray<readonly [number, number]> = [
      [0, stage.left - 10],
      [stage.right + 10, W],
    ];
    let existingSpots = 0;
    let addedSpots = 0;

    guts.forEach(([x0, x1], side) => {
      const gw = x1 - x0;
      if (gw < 90) return;
      g.save();
      g.beginPath();
      g.rect(x0, 0, gw, H);
      g.clip();

      CLOUDY_SPOTS[side]!.forEach(([u, v, sc], i) => {
        const col = mixColor((i + side) % 2 ? st.b : st.a, T.grey);
        const col2 = mixColor((i + side) % 2 ? st.a : st.b, T.grey);
        const fl = cloudyFlash((i + side) % 2, T, clock, still);
        const x = x0 + u * gw + Math.sin(t * 0.31 * T.drift + i * 2 + side) * 16 * T.drift;
        const y = v * H + Math.cos(t * 0.23 * T.drift + i) * 14 * T.drift;
        const R = gw * 0.62 * sc * (1 + 0.05 * cloudyBand(i, t, clock, still));
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.min(1, T.splash * (1 + 0.35 * fl));
        g.drawImage(this.cloudSprite(col, 11 + i * 7 + side), x - R, y - R, R * 2, R * 2);
        g.globalAlpha = Math.min(1, T.splash * 0.7);
        g.drawImage(this.cloudSprite(col2, 91 + i * 5 + side), x - R * 0.55 + R * 0.28, y - R * 0.55 + R * 0.2, R * 1.1, R * 1.1);
        g.globalAlpha = 1;
        this.drawMotif(g, st.motif, x, y, R * (0.36 + 0.1 * T.len), T, col, col2, t, i * 13 + side * 5, fl, clock, still);
        existingSpots++;
      });

      CLOUDY_ADDED[side]!.forEach(([u, v, sc], j) => {
        const i = j + 3;
        const col = mixColor((j + side) % 2 ? st.a : st.b, T.grey);
        const col2 = mixColor((j + side) % 2 ? st.b : st.a, T.grey);
        const fl = cloudyFlashAdded((j + side) % 2, T, clock, still);
        const x = x0 + u * gw + Math.sin(t * 0.31 * T.drift + i * 2 + side) * 10 * T.drift;
        const y = v * H + Math.cos(t * 0.23 * T.drift + i) * 9 * T.drift;
        const R = gw * 0.62 * sc * (1 + 0.05 * cloudyBand(i, t, clock, still));
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.min(1, T.splash * (1 + 0.9 * fl));
        g.drawImage(this.cloudSprite(col, 211 + j * 7 + side), x - R, y - R, R * 2, R * 2);
        g.globalAlpha = Math.min(1, T.splash * (0.6 + 0.5 * fl));
        g.drawImage(this.cloudSprite(col2, 291 + j * 5 + side), x - R * 0.55 + R * 0.28, y - R * 0.55 + R * 0.2, R * 1.1, R * 1.1);
        g.globalAlpha = 1;
        this.drawMotif(g, st.motif, x, y, R * (0.4 + 0.1 * T.len), T, col, col2, t, i * 13 + side * 5, fl, clock, still);
        addedSpots++;
      });

      // Audience riser spectra under gutter figures & rig spectra under side props.
      for (const r of anchors) {
        if (r.side !== side) continue;
        const col = mixColor(r.idx ? st.b : st.a, T.grey);
        if (r.kind === 'figure') {
          const fl = cloudyFlash(side + r.idx, T, clock, still);
          const bars = 9;
          const base = r.y + r.h / 2 + 24;
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < bars; i++) {
            const bh = 2 + 18 * T.len * cloudyBand(i + r.idx * 4 + side, t, clock, still) * (1 - Math.abs(i - 4) / 7);
            g.fillStyle = rgba(col, T.viz + 0.25 * fl);
            g.fillRect(r.x - 25 + i * 5.8, base - bh, 3.4, bh);
          }
          const gr = g.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.h * (0.7 + 0.4 * T.len));
          gr.addColorStop(0, rgba(col, T.flash * fl * 0.42));
          gr.addColorStop(1, rgba(col, 0));
          g.fillStyle = gr;
          g.fillRect(r.x - 100, r.y - 100, 200, 200);
        } else {
          const fl = cloudyFlash(side + 1, T, clock, still);
          const bars = 22;
          const top = r.y + r.h / 2 - 8;
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < bars; i++) {
            const bh = 2 + 16 * T.len * cloudyBand(i * 2 + side, t, clock, still);
            g.fillStyle = rgba(i % 2 ? col : mixColor(st.b, T.grey), (T.viz + 0.3 * fl) * 0.75);
            g.fillRect(r.x - r.w * 0.42 + i * ((r.w * 0.84) / bars), top - bh / 2, 2.6, bh);
          }
        }
      }

      g.restore();
    });

    // Soften toward the cabinet edge so nothing competes with the lanes.
    g.save();
    g.globalCompositeOperation = 'destination-out';
    for (const [x, dir] of [
      [stage.left - 10, -1],
      [stage.right + 10, 1],
    ] as const) {
      const gr = g.createLinearGradient(x, 0, x + dir * 46, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.9)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(dir < 0 ? x - 46 : x, 0, 46, H);
    }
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
    if (!st) return;
    const T = CLOUDY_TIER[input.tier];
    const fl = cloudyFlash(input.kind === 'figure' ? input.side + input.idx : input.side + 1, T, input.clock, input.still);
    if (fl <= 0) return;
    const A = mixColor(input.idx ? st.b : st.a, T.grey);
    const tc = this.tintedSprite(input.img, A);
    const { ctx } = input;
    ctx.save();
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = rgba(A, 1);
    ctx.shadowBlur = (input.kind === 'figure' ? 8 + 16 * T.len : 6 + 12 * T.len) * input.dpr;
    ctx.globalAlpha = T.flash * fl * (input.kind === 'figure' ? 0.62 : 0.36);
    ctx.drawImage(tc, input.x, input.y, input.w, input.h);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = T.flash * fl * (input.kind === 'figure' ? 0.2 : 0.14);
    ctx.drawImage(input.img, input.x, input.y, input.w, input.h);
    ctx.restore();
  }

  /** Flash tick + downward glow above a lower-side visualizer bar cap. */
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
    ctx.save();
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.shadowColor = rgba(col, 1);
    ctx.shadowBlur = 14 * T.len * input.dpr;
    ctx.fillStyle = rgba(col, T.flash * fl);
    const bw = input.dw * 0.42;
    const bx = input.dx + (input.dw - bw) / 2;
    ctx.fillRect(bx, input.dy + 4, bw, 3 + 3 * T.len);
    const gr = ctx.createLinearGradient(0, input.dy + 4, 0, input.dy + 4 + 70 * T.len);
    gr.addColorStop(0, rgba(col, T.flash * fl * 0.55));
    gr.addColorStop(1, rgba(col, 0));
    ctx.shadowBlur = 0;
    ctx.fillStyle = gr;
    ctx.fillRect(bx, input.dy + 4, bw, 70 * T.len);
    ctx.restore();
  }
}
