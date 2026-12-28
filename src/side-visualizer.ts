/**
 * Lower-side visualizer (staged). Isolated drawing module: swap the look by replacing the
 * per-character layer PNGs in public/fever/ or this file; remove it with
 * visualFeedback.setVisualizerHook(null) or VISUALIZER_ENABLED = false.
 *
 * Perf-optimized for older PCs: single clip per side (not per bar/particle), pre-baked
 * tier-saturated layer copies (zero per-bar ctx.filter), zero per-particle shadowBlur,
 * and removed duplicate ctx.stroke() on particles.
 */
import type { CharacterId } from './characters';
import type { VisualizerHook, VisualizerHookInput } from './visual-feedback-view';
import type { Rect } from './fever-comets';
import type { VfTier } from './visual-feedback';

export const VISUALIZER_ENABLED = true;

/** Layer asset per character. Swap a path here to change that character's bars. */
export const VISUALIZER_LAYER_ASSET: Record<CharacterId, string> = {
  neon: 'fever/visualizer-gw2-neon-layer.png',
  ginger: 'fever/visualizer-gw2-ginger-layer.png',
  cherry: 'fever/visualizer-gw2-cherry-layer.png',
  sage: 'fever/visualizer-gw2-sage-layer.png',
  cadence: 'fever/visualizer-gw2-cadence-layer.png',
  drifa: 'fever/visualizer-gw2-drifa-layer.png',
};

export const TIER_VIBRANCY: Record<VfTier, number> = { dismal: 0.16, neutral: 0.22, high: 0.28, peak: 0.35 };
/** Particle rate scale by tier: almost none at dismal, most at peak. */
export const TIER_PARTICLES: Record<VfTier, number> = { dismal: 0.08, neutral: 0.3, high: 0.65, peak: 1 };
export const TIER_EASE_MS = 400;
/** Highest alpha inside the layer art (measured ~209/255). Used so on-screen peak opacity is ~0.35. */
const LAYER_MAX_ALPHA = 0.82;

const SRC_H = 800;
/** Bar boxes in the 1280x800 layer: [left, right, capTop]. Same geometry for all characters. */
const LEFT_BARS: ReadonlyArray<readonly [number, number, number]> = [
  [28, 36, 688], [46, 55, 605], [65, 73, 548], [83, 92, 650], [102, 110, 516], [120, 129, 592], [139, 148, 708],
  [158, 166, 567], [176, 185, 631], [195, 203, 535], [213, 222, 676], [232, 240, 612], [250, 259, 688], [269, 277, 605],
];
const RIGHT_BARS: ReadonlyArray<readonly [number, number, number]> = LEFT_BARS.map(([l, r, t]) => [l + 974, r + 974, t] as const);
const LEFT_GROUP = { x0: 18, x1: 288 };
const RIGHT_GROUP = { x0: 992, x1: 1262 };
const CAP_SRC_PX = 16;
const GLOW_PAD = 6;
const GAP_ABOVE = 12;
const GAP_CABINET = 16;
const GAP_SCREEN = 6;
const PARTICLE_LIFE_MIN = 350;
const PARTICLE_LIFE_MAX = 500;
const MAX_PARTICLES = 28;

type ParticleShape = 'faceted-diamond' | 'capsule' | 'heart' | 'cat-ear-badge';
// Cadence has no designed particle shape, so her bars run without particles.
const PARTICLE_STYLE: Partial<Record<CharacterId, { shape: ParticleShape; colors: string[] }>> = {
  neon: { shape: 'faceted-diamond', colors: ['#2ee9ff', '#e040fb'] },
  ginger: { shape: 'capsule', colors: ['#ffc857', '#ffb347', '#ff9a2e'] },
  cherry: { shape: 'heart', colors: ['#ff5fa8', '#ff7fbd'] },
  sage: { shape: 'cat-ear-badge', colors: ['#5dffc2', '#8fffe0'] },
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
  color: string;
  side: 0 | 1;
  flare: boolean;
}

export interface VisualizerDrawReport {
  drawn: boolean;
  bars: number;
  particles: number;
  vibrancy: number;
  leftTopLimit: number;
  rightTopLimit: number;
  source: string;
  still: boolean;
  layersReady: boolean;
}

function contentBottom(pill: Rect): number {
  const pillH = pill.bottom - pill.top;
  return pill.bottom + pillH * ((633 - 461) / (461 - 363));
}

class SideVisualizer {
  private layers = new Map<CharacterId, HTMLImageElement>();
  private satLayers = new Map<string, HTMLCanvasElement>();
  private particles: Particle[] = [];
  private vib = TIER_VIBRANCY.neutral;
  private partLevel = TIER_PARTICLES.neutral;
  private lastNow = 0;
  private spawnAcc = [0, 0];
  private levels: number[][] = [LEFT_BARS.map(() => 0.2), RIGHT_BARS.map(() => 0.2)];
  private seed = 7;

  constructor(private resolveAsset: (src: string) => string) {}

  private layer(c: CharacterId): HTMLImageElement {
    let img = this.layers.get(c);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = this.resolveAsset(VISUALIZER_LAYER_ASSET[c]);
      this.layers.set(c, img);
    }
    return img;
  }

  /** Pre-bake desaturated layer copy once per quantized saturation bucket (zero per-bar ctx.filter). */
  private layerForSat(c: CharacterId, img: HTMLImageElement, sat: number): HTMLImageElement | HTMLCanvasElement {
    if (sat >= 0.96 || typeof document === 'undefined') return img;
    const bucket = Math.round(sat * 10) / 10;
    const key = `${c}:${bucket.toFixed(1)}`;
    let cached = this.satLayers.get(key);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = img.naturalWidth;
      cached.height = img.naturalHeight;
      const g = cached.getContext('2d');
      if (g) {
        g.filter = `saturate(${bucket.toFixed(2)})`;
        g.drawImage(img, 0, 0);
        g.filter = 'none';
      }
      this.satLayers.set(key, cached);
    }
    return cached;
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  draw(input: VisualizerHookInput, cutin: Rect | null, now: number): VisualizerDrawReport {
    const { ctx, viewport, stage } = input;
    const h = viewport.h;
    const still = Boolean(input.prefs.calmBackground || input.prefs.reducedMotion);
    const dt = this.lastNow ? Math.min(100, Math.max(0, now - this.lastNow)) : 16;
    this.lastNow = now;
    const report: VisualizerDrawReport = {
      drawn: false, bars: 0, particles: 0, vibrancy: 0, leftTopLimit: 0, rightTopLimit: 0,
      source: input.bands.source, still, layersReady: false,
    };
    if (!VISUALIZER_ENABLED) return report;

    // Tier vibrancy, eased over ~400 ms.
    const tv = TIER_VIBRANCY[input.tier];
    const tp = TIER_PARTICLES[input.tier];
    const k = 1 - Math.exp(-dt / (TIER_EASE_MS / 3));
    this.vib += (tv - this.vib) * k;
    this.partLevel += (tp - this.partLevel) * k;
    report.vibrancy = Math.round(this.vib * 1000) / 1000;

    // Top limits.
    const leftWord = input.words.find((w) => w.side === 'left');
    const leftLimit = leftWord ? contentBottom(leftWord.pill) + GAP_ABOVE : stage.top + (stage.bottom - stage.top) * 0.62;
    let rightLimit = cutin ? cutin.bottom + GAP_ABOVE : stage.top + (stage.bottom - stage.top) * 0.62;
    const rightWord = input.words.find((w) => w.side === 'right');
    if (rightWord && cutin && rightWord.pill.top > cutin.bottom) rightLimit = Math.max(rightLimit, contentBottom(rightWord.pill) + GAP_ABOVE);
    report.leftTopLimit = Math.round(leftLimit);
    report.rightTopLimit = Math.round(rightLimit);

    const img = this.layer(input.character);
    const ready = img.complete && img.naturalWidth > 2;
    report.layersReady = ready;

    const sy = h / SRC_H;
    const regions = [
      { side: 0 as const, bars: LEFT_BARS, group: LEFT_GROUP, x0: GAP_SCREEN, x1: stage.left - GAP_CABINET, limit: leftLimit, outward: -1 },
      { side: 1 as const, bars: RIGHT_BARS, group: RIGHT_GROUP, x0: stage.right + GAP_CABINET, x1: viewport.w - GAP_SCREEN, limit: rightLimit, outward: 1 },
    ];
    const alpha = Math.min(1, this.vib / LAYER_MAX_ALPHA) * (still ? 0.8 : 1);
    const sat = still ? 1 : 0.55 + 0.45 * Math.min(1, this.vib / TIER_VIBRANCY.peak);
    const drawSrc = ready ? this.layerForSat(input.character, img, sat) : null;

    let barCounter = 0;
    for (const rg of regions) {
      const avail = rg.x1 - rg.x0;
      if (avail < 40) continue;
      const sx = avail / (rg.group.x1 - rg.group.x0);
      const mapX = (x: number) => rg.x0 + (x - rg.group.x0) * sx;
      const maxRise = Math.max(12, h - rg.limit - 10);
      const caps: Array<{ x: number; y: number }> = [];

      // Single save + clip per side (instead of 28 per frame)
      ctx.save();
      ctx.beginPath();
      ctx.rect(rg.x0, rg.limit, avail, h - rg.limit + 2);
      ctx.clip();

      rg.bars.forEach((bar, i) => {
        const [bl, br, top] = bar;
        const band = i % 3 === 0 ? input.bands.bass : i % 3 === 1 ? input.bands.mid : input.bands.high;
        const weight = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(i * 2.39 + rg.side * 1.7));
        const target = still ? 0.2 : Math.max(0.04, Math.min(1, band * (i % 3 === 0 ? 1.3 : 1.05) * weight));
        const prev = this.levels[rg.side]![i]!;
        const lvl = still ? 0.2 : prev + (target - prev) * Math.min(1, dt / 90);
        this.levels[rg.side]![i] = lvl;
        const artH = (SRC_H - top) * sy;
        const rise = Math.min(maxRise, 12 + (maxRise - 12) * lvl * Math.min(1.15, artH / (260 * sy)));
        const dx0 = mapX(bl - GLOW_PAD);
        const dx1 = mapX(br + GLOW_PAD);
        const capH = Math.min(CAP_SRC_PX * sy, rise * 0.6);
        if (drawSrc) {
          ctx.globalAlpha = alpha;
          const capDy = h - rise - GLOW_PAD * sy;
          const capDw = dx1 - dx0;
          ctx.drawImage(drawSrc, bl - GLOW_PAD, top - GLOW_PAD, br - bl + GLOW_PAD * 2, CAP_SRC_PX + GLOW_PAD, dx0, capDy, capDw, capH + GLOW_PAD * sy);
          barCounter++;
          input.onBarCapTick?.({ ctx, barIndex: barCounter, dx: dx0, dy: capDy, dw: capDw });
          ctx.globalAlpha = alpha;
          const shaftSrcY = top + CAP_SRC_PX;
          const shaftDstY = h - rise + capH;
          ctx.drawImage(drawSrc, bl - GLOW_PAD, shaftSrcY, br - bl + GLOW_PAD * 2, SRC_H - shaftSrcY, dx0, shaftDstY, dx1 - dx0, h + 30 - shaftDstY);
        }
        caps.push({ x: (dx0 + dx1) / 2, y: h - rise });
        report.bars++;
      });

      ctx.restore();

      // Particles and small flares from the bar caps.
      if (!still) {
        const rate = 7 * this.partLevel; // per side, per second at peak
        this.spawnAcc[rg.side] = this.spawnAcc[rg.side]! + (rate * dt) / 1000;
        while (this.spawnAcc[rg.side]! >= 1) {
          this.spawnAcc[rg.side] = this.spawnAcc[rg.side]! - 1;
          if (this.particles.length >= MAX_PARTICLES || caps.length === 0) continue;
          const cap = caps[Math.floor(this.rand() * caps.length)]!;
          const style = PARTICLE_STYLE[input.character];
          if (!style) continue;
          const life = PARTICLE_LIFE_MIN + this.rand() * (PARTICLE_LIFE_MAX - PARTICLE_LIFE_MIN);
          this.particles.push({
            x: cap.x,
            y: cap.y - 2,
            vx: rg.outward * (6 + this.rand() * 22),
            vy: -(40 + this.rand() * 70),
            born: now,
            life,
            size: 3 + this.rand() * 2.5,
            color: style.colors[Math.floor(this.rand() * style.colors.length)]!,
            side: rg.side,
            flare: this.rand() < 0.25,
          });
        }
      }
    }

    if (still) this.particles.length = 0;
    const style = PARTICLE_STYLE[input.character];
    const keep: Particle[] = [];
    if (this.particles.length && style) {
      const vibRatio = Math.min(1, this.vib / TIER_VIBRANCY.peak);
      const partScale = 0.35 + 0.65 * this.partLevel;
      for (let side = 0; side < 2; side++) {
        const rg = regions[side]!;
        let clipped = false;
        for (const p of this.particles) {
          if (p.side !== side) continue;
          const age = now - p.born;
          if (age >= p.life) continue;
          const t = age / 1000;
          const x = p.x + p.vx * t;
          const y = p.y + p.vy * t;
          keep.push(p);
          if (y < rg.limit || x < rg.x0 || x > rg.x1) continue;
          if (!clipped) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(rg.x0, rg.limit, rg.x1 - rg.x0, h - rg.limit);
            ctx.clip();
            ctx.globalCompositeOperation = 'lighter';
            clipped = true;
          }
          const fade = 1 - age / p.life;
          const baseA = vibRatio * fade * partScale;
          const s = p.size;
          ctx.strokeStyle = p.color;
          particlePath(ctx, style.shape, x, y, s);
          // 2-pass additive glow (replaces shadowBlur = 4)
          ctx.lineWidth = 3.2;
          ctx.globalAlpha = baseA * 0.32;
          ctx.stroke();
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = baseA;
          ctx.stroke();
          if (style.shape === 'faceted-diamond') {
            ctx.beginPath();
            ctx.moveTo(x - s * 0.45, y - s * 0.5); ctx.lineTo(x, y + s * 0.2); ctx.lineTo(x + s * 0.45, y - s * 0.5);
            ctx.globalAlpha = baseA * 0.7;
            ctx.stroke();
          } else if (style.shape === 'capsule') {
            ctx.beginPath();
            ctx.moveTo(x - s * 0.55, y); ctx.lineTo(x + s * 0.55, y);
            ctx.globalAlpha = baseA * 0.7;
            ctx.stroke();
          }
          if (p.flare) {
            ctx.beginPath();
            ctx.moveTo(x, y + s);
            ctx.lineTo(x - p.vx * 0.08, y + s + 7);
            ctx.globalAlpha = baseA * 0.6;
            ctx.stroke();
          }
          report.particles++;
        }
        if (clipped) ctx.restore();
      }
    }
    this.particles = keep;
    report.drawn = report.bars > 0;
    return report;
  }
}

export function makeVisualizerHook(
  getCutin: () => Rect | null,
  resolveAsset: (src: string) => string,
  report?: (r: VisualizerDrawReport) => void,
): VisualizerHook {
  const viz = new SideVisualizer(resolveAsset);
  return (input) => {
    const r = viz.draw(input, getCutin(), performance.now());
    report?.(r);
  };
}

/** Approved character-shaped particles (SmokeDuck, 3:23 PM PT): same shapes as each character's notes. */
function particlePath(ctx: CanvasRenderingContext2D, shape: ParticleShape, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  if (shape === 'faceted-diamond') {
    const w = s * 1.5;
    const h = s * 2;
    const x = cx - w / 2;
    const y = cy - h / 2;
    const cut = Math.min(w * 0.28, h * 0.3);
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h * 0.5);
    ctx.closePath();
    return;
  }
  if (shape === 'capsule') {
    const w = s * 2.6;
    const h = s * 1.15;
    const x = cx - w / 2;
    const y = cy - h / 2;
    const r = h / 2;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arc(x + w - r, cy, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + r, y + h);
    ctx.arc(x + r, cy, r, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
    return;
  }
  if (shape === 'heart') {
    const w = s * 2;
    const h = s * 1.9;
    const x = cx - w / 2;
    const y = cy - h / 2;
    const topDip = y + h * 0.24;
    ctx.moveTo(cx, y + h);
    ctx.bezierCurveTo(x + w * 0.14, y + h * 0.84, x, y + h * 0.58, x, y + h * 0.34);
    ctx.bezierCurveTo(x, y + h * 0.04, x + w * 0.36, y - h * 0.02, cx, topDip);
    ctx.bezierCurveTo(x + w * 0.64, y - h * 0.02, x + w, y + h * 0.04, x + w, y + h * 0.34);
    ctx.bezierCurveTo(x + w, y + h * 0.58, x + w * 0.86, y + h * 0.84, cx, y + h);
    ctx.closePath();
    return;
  }
  // Sage: cat-ear badge
  const w = s * 2.1;
  const h = s * 1.9;
  const x = cx - w / 2;
  const y = cy - h / 2;
  const earH = h * 0.26;
  const bodyTop = y + earH * 0.55;
  const r = Math.min(3, (h - earH * 0.4) * 0.46);
  ctx.moveTo(x + r, bodyTop);
  ctx.lineTo(x + w * 0.18, y - earH * 0.22);
  ctx.lineTo(x + w * 0.34, bodyTop);
  ctx.lineTo(x + w * 0.66, bodyTop);
  ctx.lineTo(x + w * 0.82, y - earH * 0.22);
  ctx.lineTo(x + w - r, bodyTop);
  ctx.arcTo(x + w, bodyTop, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, bodyTop, r);
  ctx.arcTo(x, bodyTop, x + r, bodyTop, r);
  ctx.closePath();
}
