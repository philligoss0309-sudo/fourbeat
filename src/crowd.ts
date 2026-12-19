import type { TierLook, VisualTier } from './visual';

export interface CrowdFigure {
  /** Normalized horizontal position in [0, 1]. */
  x: number;
  /** 0 = back row, 1 = front row. */
  row: 0 | 1;
  /** Minimum density in (0, 1] required before this silhouette appears. */
  threshold: number;
  /** Relative scale factor. */
  scale: number;
  /** Beat phase offset in radians. */
  phase: number;
  /** Whether this silhouette raises hands at high/peak groove. */
  hands: boolean;
  /** Hand asymmetry (-1..1). */
  handTilt: number;
}

const FIGURE_COUNT = 30;

function seeded(index: number): number {
  const s = Math.sin(index * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Pre-computes deterministic crowd silhouette geometry once at startup. */
export function buildCrowd(): readonly CrowdFigure[] {
  const figures: CrowdFigure[] = [];
  for (let i = 0; i < FIGURE_COUNT; i++) {
    const row: 0 | 1 = i < 16 ? 0 : 1;
    const slotCount = row === 0 ? 16 : 14;
    const slot = row === 0 ? i : i - 16;
    const jitter = (seeded(i * 3 + 1) - 0.5) * (0.7 / slotCount);
    const x = Math.max(0.03, Math.min(0.97, (slot + 0.5) / slotCount + jitter));
    // Spread thresholds smoothly from center-outward / mixed so neutral feels sparse and peak feels packed.
    const order = seeded(i * 5 + 7);
    const threshold = 0.08 + order * 0.88;
    const scale = (row === 0 ? 0.74 : 0.94) + seeded(i * 7 + 2) * 0.16;
    const phase = seeded(i * 11 + 3) * Math.PI * 2;
    const hands = seeded(i * 13 + 5) > 0.36;
    const handTilt = (seeded(i * 17 + 9) - 0.5) * 2;
    figures.push({ x, row, threshold, scale, phase, hands, handTilt });
  }
  return figures;
}

/**
 * Crowd density in [0, 1].
 * - dismal: 0 (completely dark / empty venue)
 * - neutral: sparse silhouettes
 * - high: denser swaying crowd
 * - peak: packed venue bouncing with raised hands
 */
export function crowdDensity(tier: VisualTier, energy: number): number {
  if (tier === 'dismal' || !Number.isFinite(energy) || energy < 40) return 0;
  const t = Math.max(0, Math.min(1, (energy - 40) / 60));
  if (tier === 'neutral') return 0.18 + t * 0.32;
  if (tier === 'high') return 0.45 + t * 0.4;
  return Math.min(1, 0.82 + t * 0.18);
}

/**
 * Draws the subtle, low-contrast impressionistic crowd silhouette layer behind the dancer
 * and behind the note highway. Zero per-frame allocations.
 */
export function drawCrowdLayer(
  ctx: CanvasRenderingContext2D,
  figures: readonly CrowdFigure[],
  w: number,
  h: number,
  beatPos: number,
  look: TierLook,
  pulse: number,
  flashAccent: string,
  flashBoost: number,
): number {
  const density = crowdDensity(look.tier, look.energy);
  if (density <= 0.01) return 0;

  const baseH = Math.min(h * 0.19, Math.max(64, w * 0.24));
  const floorY = h * 0.78;
  const bounceAmp = look.tier === 'peak' ? 5.5 : look.tier === 'high' ? 3.2 : 1.5;
  const handLift = look.tier === 'peak' ? 1 : look.tier === 'high' ? 0.52 : 0;
  const rimAlpha = Math.min(
    0.16,
    (0.025 + pulse * look.pulse * 0.065 + look.fireworks * 0.045 + flashBoost * 0.055) * (0.45 + density * 0.55),
  );

  // Subtle venue haze behind the crowd so silhouettes separate gently without high contrast
  ctx.globalAlpha = 0.08 + density * 0.1;
  ctx.fillStyle = '#090612';
  ctx.fillRect(0, floorY - baseH * 0.42, w, h - (floorY - baseH * 0.42));

  for (let pass = 0; pass < 2; pass++) {
    const rowAlpha = pass === 0 ? 0.2 + density * 0.14 : 0.26 + density * 0.18;
    const fill = pass === 0 ? '#0d0919' : '#120d22';
    const rowBaseY = pass === 0 ? floorY - baseH * 0.14 : floorY + baseH * 0.08;

    for (let i = 0; i < figures.length; i++) {
      const fig = figures[i];
      if (!fig || fig.row !== pass || fig.threshold > density) continue;

      const fade = Math.min(1, (density - fig.threshold) / 0.16);
      const cx = fig.x * w;
      const bob = Math.abs(Math.sin(beatPos * Math.PI + fig.phase)) * bounceAmp * fig.scale;
      const sway = Math.sin(beatPos * Math.PI * 0.5 + fig.phase) * (look.tier === 'neutral' ? 1.2 : 2.6);
      const x = cx + sway;
      const headR = baseH * 0.125 * fig.scale;
      const shoulderW = headR * 2.55;
      const bodyH = baseH * 0.72 * fig.scale;
      const headY = rowBaseY - bodyH * 0.58 - bob;
      const shoulderY = headY + headR * 1.15;

      // Silhouette body + head
      ctx.globalAlpha = rowAlpha * fade;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x - shoulderW, rowBaseY + baseH * 0.45);
      ctx.lineTo(x - shoulderW * 0.88, shoulderY + headR * 0.5);
      ctx.quadraticCurveTo(x - shoulderW * 0.52, shoulderY - headR * 0.2, x, shoulderY - headR * 0.18);
      ctx.quadraticCurveTo(x + shoulderW * 0.52, shoulderY - headR * 0.2, x + shoulderW * 0.88, shoulderY + headR * 0.5);
      ctx.lineTo(x + shoulderW, rowBaseY + baseH * 0.45);
      ctx.closePath();
      ctx.fill();

      // Occasional raised arms at high/peak groove
      if (fig.hands && handLift > 0.05) {
        const armSide = fig.handTilt >= 0 ? 1 : -1;
        const armWave = Math.sin(beatPos * Math.PI * 2 + fig.phase) * headR * 0.45;
        const handX = x + armSide * (shoulderW * 0.62) + armWave;
        const handY = headY - headR * (0.9 + handLift * 1.15) - bob * 0.4;
        ctx.strokeStyle = fill;
        ctx.lineWidth = Math.max(2.5, headR * 0.52);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + armSide * shoulderW * 0.58, shoulderY + headR * 0.35);
        ctx.quadraticCurveTo(x + armSide * shoulderW * 0.78, headY, handX, handY);
        ctx.stroke();
      }

      // Restrained flash-illuminated rim highlight along top of head and shoulders
      if (rimAlpha > 0.015) {
        ctx.globalAlpha = rimAlpha * fade * (pass === 0 ? 0.72 : 1);
        ctx.strokeStyle = flashAccent;
        ctx.lineWidth = pass === 0 ? 1.1 : 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, headY, headR + 0.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - shoulderW * 0.78, shoulderY + headR * 0.35);
        ctx.quadraticCurveTo(x, shoulderY - headR * 0.25, x + shoulderW * 0.78, shoulderY + headR * 0.35);
        ctx.stroke();
      }
    }
  }

  ctx.globalAlpha = 1;
  return density;
}
