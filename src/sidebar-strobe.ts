/**
 * Sidebar strobe (v4 look). Desktop / Steam Deck sidebars only.
 *
 * Character-specific strobing emblems scattered in the midscreen side gutters, above the
 * lower-side bar visualizer, with a few more scattered above and below the cluster, plus
 * very low-opacity, blurred, rippled "underwater" copies of the same emblems that drift
 * through the top of the sidebars and down through the bar visualizer.
 *
 * Everything is clipped to the two side gutters, so nothing reaches the cabinet
 * (note highway, receptors, dancer). Remove it with SIDEBAR_STROBE_ENABLED = false.
 */
import type { CharacterId } from './characters';
import type { MotionPrefs, VfTier } from './visual-feedback';
import { emblemTierAlpha } from './cloudy-sidebars';
import type { Rect } from './fever-comets';

export const SIDEBAR_STROBE_ENABLED = true;

type Pt = [number, number];

interface StrobeStyle {
  colors: string[];
  /** Base emblem size at 1280x800, before per-emblem scale. */
  base: { w: number; h: number };
  tape?: boolean;
  flare?: boolean;
  crack?: boolean;
  impact?: boolean;
}

export const STROBE_STYLE: Partial<Record<CharacterId, StrobeStyle>> = {
  neon: { colors: ['#2ee9ff', '#e040fb'], base: { w: 44, h: 25 }, flare: true },
  ginger: { colors: ['#ffc857', '#ffb347', '#ff9a2e'], base: { w: 76, h: 19 } },
  cherry: { colors: ['#ff5fa8', '#ff7fbd'], base: { w: 40, h: 36 } },
  sage: { colors: ['#5dffc2', '#8fffe0'], base: { w: 46, h: 26 } },
  cadence: { colors: ['#ff2d7e', '#ff6aa8', '#f4f4f6'], base: { w: 80, h: 26 }, tape: true, impact: true },
  drifa: { colors: ['#a8e6ff', '#d7f4ff'], base: { w: 44, h: 26 }, crack: true },
};

export function hasStrobePattern(character: string): boolean {
  return Boolean(STROBE_STYLE[character as CharacterId]);
}

// ---------------------------------------------------------------- shapes (unit box)

function pathNeon(w: number, h: number): Pt[] {
  const cut = Math.min(w * 0.2, h * 0.48);
  return [[cut, 0], [w - cut, 0], [w, h * 0.5], [w - cut, h], [cut, h], [0, h * 0.5]];
}

function pathGinger(w: number, h: number): Pt[] {
  const r = h / 2;
  const pts: Pt[] = [[r, 0], [w - r, 0]];
  for (let i = 1; i <= 14; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 14;
    pts.push([w - r + Math.cos(a) * r, r + Math.sin(a) * r]);
  }
  pts.push([r, h]);
  for (let i = 1; i <= 14; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / 14;
    pts.push([r + Math.cos(a) * r, r + Math.sin(a) * r]);
  }
  return pts;
}

function pathCherry(w: number, h: number): Pt[] {
  const raw: Pt[] = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const t = (Math.PI * 2 * i) / n;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    raw.push([x, -y]);
  }
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  return raw.map(([x, y]) => [((x - minx) / (maxx - minx)) * w, ((y - miny) / (maxy - miny)) * h]);
}

function pathSage(w: number, h: number): Pt[] {
  const earH = h * 0.38;
  const bodyTop = earH * 0.62;
  const r = Math.min(8, h * 0.18);
  return [
    [r, bodyTop], [w * 0.16, -earH * 0.35], [w * 0.34, bodyTop], [w * 0.66, bodyTop], [w * 0.84, -earH * 0.35],
    [w - r, bodyTop], [w, bodyTop + r], [w, h - r], [w - r, h], [r, h], [0, h - r], [0, bodyTop + r],
  ];
}

function pathCadence(w: number, h: number): Pt[] {
  const lobe = h * 0.22;
  const top = lobe;
  const c = Math.min(w * 0.1, h * 0.3);
  const r = Math.min(4, h * 0.12);
  const pts: Pt[] = [[r, top]];
  for (let i = 0; i < 3; i++) {
    const a = (w / 3) * i;
    const b = (w / 3) * (i + 1);
    const cx = (a + b) / 2;
    const cy = -lobe * 0.85;
    const x1 = b - (i === 2 ? r : 0);
    const [x0, y0] = pts[pts.length - 1]!;
    for (let s = 1; s <= 8; s++) {
      const t = s / 8;
      pts.push([(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * top]);
    }
  }
  pts.push([w, h - c], [w - c, h], [c, h], [0, h - c]);
  return pts;
}

/** Broken glacier crown, from the approved v4 mockup (44x26 design box). */
function pathDrifa(w: number, h: number): Pt[] {
  const src: Pt[] = [
    [0, 10.92], [6.16, 0], [13.2, 9.36], [22, 0.52], [30.8, 9.36], [37.84, 0], [44, 10.92], [44, 22.48],
    [40.48, 26], [3.52, 26], [0, 22.48],
  ];
  return src.map(([x, y]) => [(x / 44) * w, (y / 26) * h]);
}

const PATHS: Partial<Record<CharacterId, (w: number, h: number) => Pt[]>> = {
  neon: pathNeon,
  ginger: pathGinger,
  cherry: pathCherry,
  sage: pathSage,
  cadence: pathCadence,
  drifa: pathDrifa,
};

// ---------------------------------------------------------------- colours

function hexRgb(h: string): [number, number, number] {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function rgba(c: [number, number, number], a: number): string {
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
}
function lerp(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

// ---------------------------------------------------------------- layout

export interface StrobeEmblem {
  side: 'left' | 'right';
  band: 'cluster' | 'above' | 'below';
  /** 0..1 across the gutter (inner edge trimmed). */
  u: number;
  /** Center y as a fraction of viewport height (designed at 1280x800). */
  v: number;
  scale: number;
  colorIndex: number;
  rot: number;
  /** Flash timing: each emblem has its own cycle length and offset, so timing is uneven. */
  period: number;
  offset: number;
  duty: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Designed vertical bands at 1280x800, as fractions of height. */
export const STROBE_BANDS = {
  above: [0.275, 0.45] as const,
  cluster: [0.455, 0.615] as const,
  below: [0.612, 0.662] as const,
};

const COUNTS = { cluster: 7, above: 3, below: 2 } as const;

/** Scatter for one character. Left and right are seeded separately, so the gutters never match. */
export function strobeScatter(character: string): StrobeEmblem[] {
  const out: StrobeEmblem[] = [];
  for (const side of ['left', 'right'] as const) {
    const rnd = mulberry32(hashStr(character + ':' + side + ':strobe-v4'));
    for (const band of ['cluster', 'above', 'below'] as const) {
      const n = COUNTS[band];
      const [v0, v1] = STROBE_BANDS[band];
      for (let i = 0; i < n; i++) {
        // Stratified placement keeps the scatter spread out without lining up in a grid.
        const col = (i + 0.15 + rnd() * 0.7) / n;
        const u = band === 'cluster' ? 0.08 + col * 0.84 : 0.06 + rnd() * 0.88;
        const rowT = band === 'cluster' ? ((i % 2) + 0.2 + rnd() * 0.6) / 2 : rnd();
        const v = v0 + rowT * (v1 - v0);
        const scaleBase = band === 'cluster' ? 0.5 + rnd() * 0.95 : band === 'above' ? 0.5 + rnd() * 0.7 : 0.42 + rnd() * 0.45;
        out.push({
          side,
          band,
          u,
          v,
          scale: scaleBase,
          colorIndex: Math.floor(rnd() * 3),
          rot: (rnd() - 0.5) * 10,
          period: 0.62 + rnd() * 0.95,
          offset: rnd() * 3,
          duty: 0.32 + rnd() * 0.3,
        });
      }
    }
  }
  return out;
}

interface AmbientCopy {
  side: 'left' | 'right';
  u: number;
  v: number;
  scale: number;
  colorIndex: number;
  rot: number;
  strength: number;
  driftPhase: number;
  driftPeriod: number;
}

function ambientCopies(character: string): AmbientCopy[] {
  const out: AmbientCopy[] = [];
  for (const side of ['left', 'right'] as const) {
    const rnd = mulberry32(hashStr(character + ':' + side + ':ambient-v4'));
    // Top of the sidebar, the middle band, and down through the bar visualizer.
    const zones: Array<readonly [number, number, number]> = [
      [0.03, 0.27, 3],
      [0.28, 0.66, 3],
      [0.67, 0.96, 4],
    ];
    for (const [z0, z1, n] of zones) {
      for (let i = 0; i < n; i++) {
        out.push({
          side,
          u: 0.1 + rnd() * 0.8,
          v: z0 + ((i + rnd()) / n) * (z1 - z0),
          scale: 0.8 + rnd() * 0.8,
          colorIndex: Math.floor(rnd() * 3),
          rot: (rnd() - 0.5) * 18,
          strength: 0.45 + rnd() * 0.55,
          driftPhase: rnd() * Math.PI * 2,
          driftPeriod: 3.2 + rnd() * 3.5,
        });
      }
    }
  }
  return out;
}

/** Flash envelope 0..1 for a sharp emblem at time t (seconds). Never faster than ~1.6 flashes/s. */
export function strobeLevel(e: Pick<StrobeEmblem, 'period' | 'offset' | 'duty'>, t: number): number {
  const p = (((t + e.offset) / e.period) % 1 + 1) % 1;
  if (p >= e.duty) return 0;
  const q = p / e.duty;
  // Quick rise, slower fall.
  return q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75;
}

// ---------------------------------------------------------------- drawing

function tracePath(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
}

function drawEmblem(
  ctx: CanvasRenderingContext2D,
  character: CharacterId,
  cx: number,
  cy: number,
  w: number,
  h: number,
  color: string,
  alpha: number,
  rot: number,
  glow: boolean,
): void {
  const path = PATHS[character];
  const style = STROBE_STYLE[character];
  if (!path || !style || alpha <= 0.02 || w < 2 || h < 2) return;
  const pts = path(w, h);
  const miny = Math.min(...pts.map((p) => p[1]));
  const yoff = Math.max(0, -miny);
  const col = hexRgb(color);
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2 - yoff / 2);
  tracePath(ctx, pts);
  ctx.fillStyle = rgba(lerp(col, [7, 6, 15], 0.62), 0.35 * alpha);
  ctx.fill();
  if (glow) {
    ctx.shadowColor = rgba(col, 0.9 * alpha);
    ctx.shadowBlur = 9 * Math.max(0.6, w / 44);
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(col, alpha);
  ctx.lineWidth = 2.3;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba([255, 255, 255], 0.55 * alpha);
  ctx.lineWidth = 0.8;
  ctx.stroke();
  if (style.tape) {
    ctx.strokeStyle = rgba([255, 255, 255], 0.62 * alpha);
    ctx.lineWidth = 1.2;
    for (const f of [0.4, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(f * w - h * 0.22, h);
      ctx.lineTo(f * w + h * 0.22, 0);
      ctx.stroke();
    }
  }
  // The break in the crown: the second colour's emblems only, never the faint copies.
  if (style.crack && glow && color === style.colors[1]) {
    ctx.strokeStyle = rgba([244, 251, 255], 0.82 * alpha);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - w * 0.07, h * 0.18);
    ctx.lineTo(w / 2 + w * 0.07, h * 0.5);
    ctx.lineTo(w / 2 - w * 0.045, h * 0.84);
    ctx.stroke();
  }
  ctx.restore();
}

export interface GutterBox {
  left: number;
  right: number;
}

export interface SidebarStrobeInput {
  ctx: CanvasRenderingContext2D;
  viewport: { w: number; h: number };
  stage: Rect;
  character: CharacterId;
  prefs: MotionPrefs;
  desktop: boolean;
  /** Seconds. */
  now: number;
  words?: Array<{ side: string; pill: Rect }>;
  feverAlpha?: number;
  tier?: VfTier;
}

export interface SidebarStrobeReport {
  drawn: boolean;
  character: string;
  reason?: string;
  sharp: number;
  ambient: number;
  still: boolean;
  gutters: { left: GutterBox; right: GutterBox } | null;
}

const GAP_CABINET = 7;
const MIN_GUTTER = 90;

export class SidebarStrobe {
  report: SidebarStrobeReport | null = null;
  private scatterCache = new Map<string, StrobeEmblem[]>();
  private ambientCache = new Map<string, AmbientCopy[]>();
  private sharpLayer: HTMLCanvasElement | null = null;
  private ambientLayer: HTMLCanvasElement | null = null;
  private ambientSoft: HTMLCanvasElement | null = null;
  private startMs = -1;
  private sideFade = { left: 1, right: 1 };
  private lastNow = 0;

  private layer(which: 'sharp' | 'ambient' | 'soft', w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
    const key = which === 'sharp' ? 'sharpLayer' : which === 'ambient' ? 'ambientLayer' : 'ambientSoft';
    let c = this[key];
    if (!c) {
      c = document.createElement('canvas');
      this[key] = c;
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = c.getContext('2d');
    return g ? [c, g] : null;
  }

  draw(input: SidebarStrobeInput): void {
    const { ctx, viewport, stage, character, prefs } = input;
    const style = STROBE_STYLE[character];
    const gutters = {
      left: { left: 2, right: stage.left - GAP_CABINET },
      right: { left: stage.right + GAP_CABINET, right: viewport.w - 2 },
    };
    const skip = (reason: string) => {
      this.report = { drawn: false, character, reason, sharp: 0, ambient: 0, still: false, gutters: null };
    };
    if (!SIDEBAR_STROBE_ENABLED) return skip('disabled');
    if (!input.desktop) return skip('not-desktop');
    if (prefs.focusMode) return skip('focus');
    if (!style) return skip('no-pattern');
    if (gutters.left.right - gutters.left.left < MIN_GUTTER || gutters.right.right - gutters.right.left < MIN_GUTTER) return skip('no-gutters');

    if (this.startMs < 0) this.startMs = input.now;
    const t = (input.now - this.startMs) / 1000;
    const dt = Math.max(0, Math.min(0.1, (input.now - this.lastNow) / 1000));
    this.lastNow = input.now;
    const still = Boolean(prefs.calmBackground || prefs.reducedMotion);
    const tt = still ? 0.21 : t;
    const tierAlpha = input.tier ? emblemTierAlpha(input.tier) : 1;
    const peakBoost = input.tier === 'peak';

    // Fade a side out while its FEVER word is showing there, then fade it back.
    const fever = input.feverAlpha ?? 0;
    for (const side of ['left', 'right'] as const) {
      const busy = fever > 0.02 && (input.words ?? []).some((wd) => wd.side === side);
      const target = busy ? 1 - Math.min(1, fever) : 1;
      const k = still ? 1 : Math.min(1, dt * 6 + 0.05);
      this.sideFade[side] += (target - this.sideFade[side]) * k;
    }

    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const pw = Math.round(viewport.w * dpr);
    const ph = Math.round(viewport.h * dpr);
    const s = Math.max(0.6, Math.min(1.6, viewport.h / 800));

    let scatter = this.scatterCache.get(character);
    if (!scatter) {
      scatter = strobeScatter(character);
      this.scatterCache.set(character, scatter);
    }
    let ambient = this.ambientCache.get(character);
    if (!ambient) {
      ambient = ambientCopies(character);
      this.ambientCache.set(character, ambient);
    }

    const gutterOf = (side: 'left' | 'right') => gutters[side];
    const place = (side: 'left' | 'right', u: number, halfW: number) => {
      const g = gutterOf(side);
      const gw = g.right - g.left;
      const inset = Math.min(gw * 0.45, halfW + 4);
      return g.left + inset + u * Math.max(0, gw - inset * 2);
    };

    // ---- faint underwater copies
    let ambientDrawn = 0;
    const amb = this.layer('ambient', pw, ph);
    const soft = this.layer('soft', pw, ph);
    if (amb && soft) {
      const [ac, ag] = amb;
      ag.setTransform(dpr, 0, 0, dpr, 0, 0);
      ag.clearRect(0, 0, viewport.w, viewport.h);
      for (const c of ambient) {
        const drift = still ? 0 : Math.sin((t / c.driftPeriod) * Math.PI * 2 + c.driftPhase);
        const breathe = still ? 0.8 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((t / (c.driftPeriod * 0.8)) * Math.PI * 2 + c.driftPhase * 1.7));
        const w = style.base.w * c.scale * s * 1.15;
        const h = style.base.h * c.scale * s * 1.15;
        const cx = place(c.side, c.u, w / 2) + drift * 6 * s;
        const cy = c.v * viewport.h + drift * 4 * s;
        drawEmblem(ag, character, cx, cy, w, h, style.colors[c.colorIndex % style.colors.length]!, c.strength * breathe, c.rot, false);
        ambientDrawn++;
      }
      // Blur + wider bloom.
      const [, sg] = soft;
      sg.setTransform(1, 0, 0, 1, 0, 0);
      sg.clearRect(0, 0, pw, ph);
      sg.filter = 'blur(' + (3.4 * s * dpr).toFixed(2) + 'px)';
      sg.drawImage(ac, 0, 0);
      sg.globalAlpha = 0.45;
      sg.filter = 'blur(' + (7.5 * s * dpr).toFixed(2) + 'px)';
      sg.drawImage(ac, 0, 0);
      sg.globalAlpha = 1;
      sg.filter = 'none';

      // Gentle sine ripple, drawn in thin horizontal slices, then masked to the gutters.
      ctx.save();
      ctx.beginPath();
      ctx.rect(gutters.left.left, 0, gutters.left.right - gutters.left.left, viewport.h);
      ctx.rect(gutters.right.left, 0, gutters.right.right - gutters.right.left, viewport.h);
      ctx.clip();
      const slice = Math.max(2, Math.round(3 * dpr));
      const phase = still ? 0.6 : t * 0.9;
      for (const side of ['left', 'right'] as const) {
        const g = gutters[side];
        ctx.save();
        ctx.beginPath();
        ctx.rect(g.left, 0, g.right - g.left, viewport.h);
        ctx.clip();
        const baseAmbAlpha = 0.34 * this.sideFade[side] * tierAlpha;
        ctx.globalAlpha = baseAmbAlpha;
        for (let y = 0; y < ph; y += slice) {
          const yy = y / dpr;
          const dx = (5.5 * Math.sin(yy / 17 + phase) + 2.4 * Math.sin(phase * 0.7)) * s * dpr;
          const dy = 2.0 * Math.cos(yy / 33 + phase) * s * dpr;
          const hh = Math.min(slice, ph - y);
          ctx.drawImage(soft[0], 0, y, pw, hh, dx / dpr, (y + dy) / dpr, viewport.w, hh / dpr);
        }
        if (peakBoost) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = baseAmbAlpha * 0.6;
          for (let y = 0; y < ph; y += slice) {
            const yy = y / dpr;
            const dx = (5.5 * Math.sin(yy / 17 + phase) + 2.4 * Math.sin(phase * 0.7)) * s * dpr;
            const dy = 2.0 * Math.cos(yy / 33 + phase) * s * dpr;
            const hh = Math.min(slice, ph - y);
            ctx.drawImage(soft[0], 0, y, pw, hh, dx / dpr, (y + dy) / dpr, viewport.w, hh / dpr);
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // ---- sharp strobing emblems
    let sharpDrawn = 0;
    const sharp = this.layer('sharp', pw, ph);
    if (sharp) {
      const [, hg] = sharp;
      hg.setTransform(dpr, 0, 0, dpr, 0, 0);
      hg.clearRect(0, 0, viewport.w, viewport.h);
      for (const e of scatter) {
        const lvl = still ? 0.55 + 0.35 * ((e.offset % 1)) : strobeLevel(e, tt);
        const alpha = 0.2 + 0.8 * lvl;
        const pulse = 0.86 + 0.26 * lvl;
        const w = style.base.w * e.scale * pulse * s;
        const h = style.base.h * e.scale * pulse * s;
        const cx = place(e.side, e.u, w / 2);
        const cy = e.v * viewport.h;
        const color = style.colors[e.colorIndex % style.colors.length]!;
        hg.save();
        hg.globalAlpha = this.sideFade[e.side];
        drawEmblem(hg, character, cx, cy, w, h, color, alpha, e.band === 'cluster' ? 0 : e.rot * 0.4, true);
        if (style.flare && lvl > 0.7) {
          const size = w * 0.38;
          hg.strokeStyle = rgba(hexRgb(color), 0.78 * alpha);
          hg.lineWidth = 1;
          hg.beginPath();
          hg.moveTo(cx - size, cy);
          hg.lineTo(cx + size, cy);
          hg.stroke();
          hg.strokeStyle = rgba([255, 255, 255], 0.78 * alpha);
          hg.beginPath();
          hg.moveTo(cx, cy - size * 0.7);
          hg.lineTo(cx, cy + size * 0.7);
          hg.stroke();
        }
        if (style.impact && lvl > 0.6) {
          const dir = e.u < 0.5 ? -1 : 1;
          const x = cx + dir * (w * 0.52 + 5);
          hg.strokeStyle = rgba([255, 255, 255], 0.75 * alpha);
          hg.lineWidth = 2;
          hg.beginPath();
          hg.moveTo(x, cy - 7);
          hg.lineTo(x + dir * 8, cy);
          hg.lineTo(x, cy + 7);
          hg.stroke();
        }
        hg.restore();
        sharpDrawn++;
      }
      // Keep the sharp glow inside the gutters: erase everything outside them.
      hg.save();
      hg.setTransform(1, 0, 0, 1, 0, 0);
      hg.globalCompositeOperation = 'destination-out';
      hg.fillStyle = '#000';
      hg.fillRect(gutters.left.right * dpr, 0, (gutters.right.left - gutters.left.right) * dpr, ph);
      hg.fillRect(0, 0, gutters.left.left * dpr, ph);
      hg.fillRect(gutters.right.right * dpr, 0, pw - gutters.right.right * dpr, ph);
      hg.restore();
      ctx.save();
      ctx.globalAlpha *= tierAlpha;
      ctx.drawImage(sharp[0], 0, 0, viewport.w, viewport.h);
      if (peakBoost) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= 0.6;
        ctx.drawImage(sharp[0], 0, 0, viewport.w, viewport.h);
      }
      ctx.restore();
    }

    this.report = { drawn: true, character, sharp: sharpDrawn, ambient: ambientDrawn, still, gutters };
  }
}
