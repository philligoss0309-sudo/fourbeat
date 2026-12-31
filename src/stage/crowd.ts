import type { TierLook, VisualTier } from '../rules/visual';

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
  /** Staged visual-feedback: milestone crowd jump, canvas px (negative = up). */
  jumpY = 0,
): number {
  const density = crowdDensity(look.tier, look.energy);
  if (density <= 0.01) return 0;
  const jumping = Number.isFinite(jumpY) && jumpY !== 0;
  if (jumping) {
    ctx.save();
    ctx.translate(0, jumpY);
  }

  // v15.1.2 Hype Crowd: raised so silhouettes sit in y ~ 0.56-0.76h (below dancer feet, above downscroll receptors)
  const baseH = Math.min(h * 0.22, Math.max(72, w * 0.26));
  const floorY = h * 0.72;
  const bounceAmp = look.tier === 'peak' ? 9.5 : look.tier === 'high' ? 5.5 : 2.2;
  const handLift = look.tier === 'peak' ? 1 : look.tier === 'high' ? 0.52 : 0;
  const rimAlpha = Math.min(
    0.72,
    (0.025 + pulse * look.pulse * 0.065 + look.fireworks * 0.045 + flashBoost * 0.055) * (0.45 + density * 0.55),
  );

  // v15.1.3 Bold Arena Floodlight Backlight (additive, zero shadowBlur), drawn right BEFORE the silhouette rows
  {
    const prevOp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    // Pass C: Twin Sweeping Stage Beams (density > 0.45), fanning upward from lower stage flanks, swaying +/-8deg on half-beats
    if (density > 0.45) {
      const beamAlpha = Math.min(0.24, (density - 0.45) * 0.32 + pulse * 0.08);
      const sway = Math.sin(beatPos * Math.PI) * (8 * Math.PI / 180);
      const originY = floorY + baseH * 0.28;
      const beamLen = h * 0.62;
      for (const side of [-1, 1]) {
        const ox = side < 0 ? w * 0.08 : w * 0.92;
        const base = side < 0 ? -Math.PI * 0.36 : -Math.PI * 0.64;
        const ang = base + side * sway;
        const half = 0.13;
        const grad = ctx.createLinearGradient(ox, originY, ox + Math.cos(ang) * beamLen, originY + Math.sin(ang) * beamLen);
        grad.addColorStop(0, hexFadeCrowd(flashAccent, beamAlpha));
        grad.addColorStop(1, hexFadeCrowd(flashAccent, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ox, originY);
        ctx.lineTo(ox + Math.cos(ang - half) * beamLen, originY + Math.sin(ang - half) * beamLen);
        ctx.lineTo(ox + Math.cos(ang + half) * beamLen, originY + Math.sin(ang + half) * beamLen);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Pass A: Horizon Band
    const hazeAlpha = Math.min(0.68, 0.16 + density * 0.36 + pulse * look.pulse * 0.16);
    const top = floorY - baseH * 1.25;
    const wash = ctx.createLinearGradient(0, top, 0, floorY + baseH * 0.28);
    wash.addColorStop(0, hexFadeCrowd(flashAccent, 0));
    wash.addColorStop(0.55, hexFadeCrowd(flashAccent, hazeAlpha));
    wash.addColorStop(0.78, hexFadeCrowd(flashAccent, hazeAlpha * 0.60));
    wash.addColorStop(1, hexFadeCrowd(flashAccent, 0));
    ctx.fillStyle = wash;
    ctx.fillRect(0, top, w, baseH * 1.53);
    // Pass B: Hot White Stage-Lip Core (density > 0.20)
    if (density > 0.20) {
      const cy = floorY - baseH * 0.30;
      const rad = Math.max(w * 0.62, baseH * 1.75);
      const spill = ctx.createRadialGradient(w * 0.5, cy, 0, w * 0.5, cy, rad);
      spill.addColorStop(0, 'rgba(255,255,255,' + Math.min(0.42, (density - 0.18) * 0.34 + pulse * look.pulse * 0.14).toFixed(4) + ')');
      spill.addColorStop(0.38, hexFadeCrowd(flashAccent, Math.min(0.52, (density - 0.18) * 0.44 + pulse * look.pulse * 0.10)));
      spill.addColorStop(1, hexFadeCrowd(flashAccent, 0));
      ctx.fillStyle = spill;
      ctx.fillRect(w * 0.5 - rad, cy - rad, rad * 2, rad * 2);
    }
    ctx.globalCompositeOperation = prevOp;
  }

  for (let pass = 0; pass < 2; pass++) {
    const rowAlpha = pass === 0 ? 0.68 + density * 0.22 : 0.84 + density * 0.14;
    const fill = pass === 0 ? '#090616' : '#05030d';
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

      // v15.1.2 Beat-synced idol penlights / glowsticks on raised hands
      if (fig.hands && handLift > 0.05) {
        const armSide = fig.handTilt >= 0 ? 1 : -1;
        const armWave = Math.sin(beatPos * Math.PI * 2 + fig.phase) * headR * 0.45;
        const handX = x + armSide * (shoulderW * 0.62) + armWave;
        const handY = headY - headR * (0.9 + handLift * 1.15) - bob * 0.4;
        const wandLen = headR * 1.45;
        const tilt = armSide * 0.38 + (armWave / Math.max(1, headR)) * 0.6;
        const tipX = handX + Math.sin(tilt) * wandLen;
        const tipY = handY - Math.cos(tilt) * wandLen;
        const beatGlow = 0.5 + 0.5 * Math.abs(Math.sin(beatPos * Math.PI + fig.phase));
        const prevOp = ctx.globalCompositeOperation;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = flashAccent;
        ctx.lineWidth = 5;
        ctx.globalAlpha = (0.2 + 0.12 * beatGlow) * handLift * fade;
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = (0.45 + 0.2 * beatGlow) * handLift * fade;
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.restore();
        ctx.globalCompositeOperation = prevOp;
      }

      // Restrained flash-illuminated rim highlight along top of head and shoulders
      if (rimAlpha > 0.015) {
        ctx.globalAlpha = rimAlpha * fade * (pass === 0 ? 0.72 : 1);
        ctx.strokeStyle = flashAccent;
        ctx.lineWidth = pass === 0 ? 1.6 : 2.2;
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
  if (jumping) ctx.restore();
  return density;
}

/** Hex color (#rrggbb) to rgba() string for crowd backlight gradients. */
function hexFadeCrowd(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1]!, 16) : 0xffffff;
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + Math.max(0, Math.min(1, alpha)).toFixed(4) + ')';
}
