/**
 * Sidebar strobe (v4 look). Desktop / Steam Deck sidebars only.
 *
 * Character-specific strobing emblems scattered in the midscreen side gutters, above the
 * lower-side bar visualizer, with a few more scattered above and below the cluster, plus
 * very low-opacity, blurred, rippled "underwater" copies of the same emblems that drift
 * through the top of the sidebars and down through the bar visualizer.
 *
 * Perf-optimized for older PCs: sharp emblems and blurred underwater emblems are pre-rendered
 * once to offscreen sprites (zero per-frame shadowBlur, zero per-frame ctx.filter blur, zero
 * per-frame path tessellation), ambient buffer refreshes at ~30 Hz, and ripple slice count is trimmed.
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
  return q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75;
}

// ---------------------------------------------------------------- cached sprite baking

function tracePath(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  ctx.closePath();
}

interface EmblemSprite {
  canvas: HTMLCanvasElement;
  /** Sprite total width/height expressed as multiples of logical emblem (w, h). */
  padRatioX: number;
  padRatioY: number;
}

function bakeEmblemSprite(character: CharacterId, color: string, glow: boolean, peak = false): EmblemSprite | null {
  const path = PATHS[character];
  const style = STROBE_STYLE[character];
  if (!path || !style) return null;
  const bakeScale = glow ? 2.4 : 1.0;
  const bw = style.base.w * bakeScale;
  const bh = style.base.h * bakeScale;
  const pts = path(bw, bh);
  const miny = Math.min(...pts.map((p) => p[1]));
  const yoff = Math.max(0, -miny);
  const blurR = glow ? 9 * Math.max(0.6, bw / 44) : 0;
  const pad = glow ? Math.ceil(blurR * 2.2 + 8) : 22;

  const raw = document.createElement('canvas');
  raw.width = Math.ceil(bw + pad * 2);
  raw.height = Math.ceil(bh + yoff + pad * 2);
  const ctx = raw.getContext('2d');
  if (!ctx) return null;

  const col = hexRgb(color);
  ctx.save();
  ctx.translate(pad, pad + yoff * 0.5);
  tracePath(ctx, pts);
  ctx.fillStyle = rgba(lerp(col, [7, 6, 15], 0.62), 0.35);
  ctx.fill();
  if (glow) {
    ctx.shadowColor = rgba(col, 0.9);
    ctx.shadowBlur = blurR;
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(col, 1);
  ctx.lineWidth = 2.3 * bakeScale;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = rgba([255, 255, 255], 0.55);
  ctx.lineWidth = 0.8 * bakeScale;
  ctx.stroke();
  if (style.tape) {
    ctx.strokeStyle = rgba([255, 255, 255], 0.62);
    ctx.lineWidth = 1.2 * bakeScale;
    for (const f of [0.4, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(f * bw - bh * 0.22, bh);
      ctx.lineTo(f * bw + bh * 0.22, 0);
      ctx.stroke();
    }
  }
  if (style.crack && glow && color === style.colors[1]) {
    ctx.strokeStyle = rgba([244, 251, 255], 0.82);
    ctx.lineWidth = 1 * bakeScale;
    ctx.beginPath();
    ctx.moveTo(bw / 2 - bw * 0.07, bh * 0.18);
    ctx.lineTo(bw / 2 + bw * 0.07, bh * 0.5);
    ctx.lineTo(bw / 2 - bw * 0.045, bh * 0.84);
    ctx.stroke();
  }
  ctx.restore();

  if (glow) {
    if (peak) {
      // Pre-bake peak additive boost directly into sprite so peak draws ONCE instead of TWICE!
      const boosted = document.createElement('canvas');
      boosted.width = raw.width;
      boosted.height = raw.height;
      const bg = boosted.getContext('2d');
      if (bg) {
        bg.drawImage(raw, 0, 0);
        bg.globalCompositeOperation = 'lighter';
        bg.globalAlpha = 0.6;
        bg.drawImage(raw, 0, 0);
      }
      return {
        canvas: boosted,
        padRatioX: pad / bw,
        padRatioY: (pad + yoff * 0.5) / bh,
      };
    }
    return {
      canvas: raw,
      padRatioX: pad / bw,
      padRatioY: (pad + yoff * 0.5) / bh,
    };
  }

  // Ambient underwater sprite: pre-bake the two blur passes ONCE (zero per-frame ctx.filter blur!)
  const soft = document.createElement('canvas');
  soft.width = raw.width;
  soft.height = raw.height;
  const sg = soft.getContext('2d');
  if (sg) {
    sg.filter = 'blur(3.4px)';
    sg.drawImage(raw, 0, 0);
    sg.globalAlpha = 0.45;
    sg.filter = 'blur(7.5px)';
    sg.drawImage(raw, 0, 0);
    sg.globalAlpha = 1;
    sg.filter = 'none';
  }
  return {
    canvas: soft,
    padRatioX: pad / bw,
    padRatioY: (pad + yoff * 0.5) / bh,
  };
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
  private sharpSprites = new Map<string, EmblemSprite | null>();
  private ambientSprites = new Map<string, EmblemSprite | null>();
  private ambientSoft: HTMLCanvasElement | null = null;
  private ambientLastKey = '';
  private ambientFrameToggle = 0;
  private startMs = -1;
  private sideFade = { left: 1, right: 1 };
  private lastNow = 0;

  private getSprite(character: CharacterId, color: string, glow: boolean, peak = false): EmblemSprite | null {
    const cache = glow ? this.sharpSprites : this.ambientSprites;
    const key = `${character}:${color}:${peak ? 'p' : 'n'}`;
    let s = cache.get(key);
    if (s === undefined) {
      s = bakeEmblemSprite(character, color, glow, peak);
      cache.set(key, s);
    }
    return s;
  }

  private softLayer(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
    let c = this.ambientSoft;
    if (!c) {
      c = document.createElement('canvas');
      this.ambientSoft = c;
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      this.ambientLastKey = '';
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

    // ---- faint underwater copies at 0.25x scale using pre-blurred sprites (zero per-frame blur!)
    let ambientDrawn = ambient.length;
    const ambScale = 0.25;
    const aw = Math.max(1, Math.round(viewport.w * ambScale));
    const ah = Math.max(1, Math.round(viewport.h * ambScale));
    const soft = this.softLayer(aw, ah);
    if (soft) {
      const [sc, sg] = soft;
      const stateKey = `${character}|${aw}x${ah}|${still ? '1' : '0'}`;
      const mustRedraw = this.ambientLastKey !== stateKey || (!still && (++this.ambientFrameToggle & 1) === 0);
      if (mustRedraw) {
        this.ambientLastKey = stateKey;
        sg.setTransform(ambScale, 0, 0, ambScale, 0, 0);
        sg.clearRect(0, 0, viewport.w, viewport.h);
        for (const c of ambient) {
          const drift = still ? 0 : Math.sin((t / c.driftPeriod) * Math.PI * 2 + c.driftPhase);
          const breathe = still ? 0.8 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((t / (c.driftPeriod * 0.8)) * Math.PI * 2 + c.driftPhase * 1.7));
          const w = style.base.w * c.scale * s * 1.15;
          const h = style.base.h * c.scale * s * 1.15;
          const cx = place(c.side, c.u, w / 2) + drift * 6 * s;
          const cy = c.v * viewport.h + drift * 4 * s;
          const color = style.colors[c.colorIndex % style.colors.length]!;
          const sp = this.getSprite(character, color, false);
          if (!sp) continue;
          const alpha = c.strength * breathe;
          if (alpha <= 0.02) continue;
          const px = sp.padRatioX * w;
          const py = sp.padRatioY * h;
          sg.save();
          sg.globalAlpha = alpha;
          sg.translate(cx, cy);
          if (c.rot) sg.rotate((c.rot * Math.PI) / 180);
          sg.drawImage(sp.canvas, -w / 2 - px, -h / 2 - py, w + px * 2, h + py * 2);
          sg.restore();
        }
      }

      const sliceCss = 16;
      const phase = still ? 0.6 : t * 0.9;
      const baseDx = 2.4 * Math.sin(phase * 0.7);
      for (const side of ['left', 'right'] as const) {
        const g = gutters[side];
        const gw = g.right - g.left;
        const sx0 = Math.max(0, Math.floor(g.left * ambScale));
        const sx1 = Math.min(aw, Math.ceil(g.right * ambScale));
        const sw = Math.max(1, sx1 - sx0);
        ctx.save();
        ctx.beginPath();
        ctx.rect(g.left, 0, gw, viewport.h);
        ctx.clip();
        // Single ripple pass (with peak boost folded into lighter blend + alpha) with 0.5px overlap to eliminate horizontal seams
        const baseAmbAlpha = 0.34 * this.sideFade[side] * tierAlpha;
        if (peakBoost) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, baseAmbAlpha * 1.48);
        } else {
          ctx.globalAlpha = baseAmbAlpha;
        }
        const dstXBase = sx0 / ambScale;
        const dstW = sw / ambScale;
        for (let yy = 0; yy < viewport.h; yy += sliceCss) {
          const hhCss = Math.min(sliceCss, viewport.h - yy);
          const sy = yy * ambScale;
          const sh = Math.max(0.5, hhCss * ambScale);
          const dx = (5.5 * Math.sin(yy / 17 + phase) + baseDx) * s;
          const dy = 2.0 * Math.cos(yy / 33 + phase) * s;
          ctx.drawImage(sc, sx0, sy, sw, sh, dstXBase + dx, yy + dy, dstW, hhCss + 0.5);
        }
        ctx.restore();
      }
    }

    // ---- sharp strobing emblems from pre-rendered sprites (zero shadowBlur per frame!)
    let sharpDrawn = 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(gutters.left.left, 0, gutters.left.right - gutters.left.left, viewport.h);
    ctx.rect(gutters.right.left, 0, gutters.right.right - gutters.right.left, viewport.h);
    ctx.clip();
    for (const e of scatter) {
      const lvl = still ? 0.55 + 0.35 * ((e.offset % 1)) : strobeLevel(e, tt);
      const alpha = 0.2 + 0.8 * lvl;
      const pulse = 0.86 + 0.26 * lvl;
      const w = style.base.w * e.scale * pulse * s;
      const h = style.base.h * e.scale * pulse * s;
      const cx = place(e.side, e.u, w / 2);
      const cy = e.v * viewport.h;
      const color = style.colors[e.colorIndex % style.colors.length]!;
      const sp = this.getSprite(character, color, true, peakBoost);
      if (!sp) continue;
      const rot = e.band === 'cluster' ? 0 : e.rot * 0.4;
      const px = sp.padRatioX * w;
      const py = sp.padRatioY * h;
      const baseSharpAlpha = this.sideFade[e.side] * tierAlpha * alpha;

      ctx.save();
      ctx.globalAlpha = Math.min(1, baseSharpAlpha);
      ctx.translate(cx, cy);
      if (rot) ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(sp.canvas, -w / 2 - px, -h / 2 - py, w + px * 2, h + py * 2);
      ctx.restore();

      if (style.flare && lvl > 0.7) {
        const size = w * 0.38;
        ctx.save();
        ctx.globalAlpha = this.sideFade[e.side] * tierAlpha;
        ctx.strokeStyle = rgba(hexRgb(color), 0.78 * alpha);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - size, cy);
        ctx.lineTo(cx + size, cy);
        ctx.stroke();
        ctx.strokeStyle = rgba([255, 255, 255], 0.78 * alpha);
        ctx.beginPath();
        ctx.moveTo(cx, cy - size * 0.7);
        ctx.lineTo(cx, cy + size * 0.7);
        ctx.stroke();
        ctx.restore();
      }
      if (style.impact && lvl > 0.6) {
        const dir = e.u < 0.5 ? -1 : 1;
        const x = cx + dir * (w * 0.52 + 5);
        ctx.save();
        ctx.globalAlpha = this.sideFade[e.side] * tierAlpha;
        ctx.strokeStyle = rgba([255, 255, 255], 0.75 * alpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, cy - 7);
        ctx.lineTo(x + dir * 8, cy);
        ctx.lineTo(x, cy + 7);
        ctx.stroke();
        ctx.restore();
      }
      sharpDrawn++;
    }
    ctx.restore();

    this.report = { drawn: true, character, sharp: sharpDrawn, ambient: ambientDrawn, still, gutters };
  }
}
