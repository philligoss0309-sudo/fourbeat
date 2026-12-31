import { pictureOffThread } from './off-thread';

/**
 * Approved Blender firework bursts for Neon / Prism Arena: three bursts (upper-left,
 * upper-right, mid-right), each rise, flash, bloom, spread, fade. The five frames are the
 * approved transparent renders from /workspace/fourbeat-blender-vfx-mockups/fireworks
 * (review-firework-f1..f5, 1328x1166 = 2x the 664x583 desktop stage canvas), cropped
 * losslessly to x 16..476, y 48..708 of that 2x canvas.
 * Drawn behind crowd, dancer, notes and receptors. The game's existing ring-and-dot
 * fireworks are unchanged and keep playing alongside it.
 */
export const NEON_BURST_SRC_W = 1328;
export const NEON_BURST_SRC_H = 1166;
export const NEON_BURST_CROP = { x: 16, y: 48, w: 460, h: 660 } as const;
/** Seconds each phase is held: rise, flash, bloom, spread, fade. */
export const NEON_BURST_PHASES = [0.42, 0.16, 0.34, 0.42, 0.5] as const;
/** Pause after the fade before the same burst goes again. */
export const NEON_BURST_GAP = 0.9;
export const NEON_BURST_CYCLE =
  NEON_BURST_PHASES.reduce((a, b) => a + b, 0) + NEON_BURST_GAP;

/** Frame index 0..4 for the burst clock, or -1 during the gap. */
export function neonBurstFrame(seconds: number): number {
  let t = ((seconds % NEON_BURST_CYCLE) + NEON_BURST_CYCLE) % NEON_BURST_CYCLE;
  for (let i = 0; i < NEON_BURST_PHASES.length; i++) {
    if (t < NEON_BURST_PHASES[i]!) return i;
    t -= NEON_BURST_PHASES[i]!;
  }
  return -1;
}

/**
 * The three bursts, in 2x source pixels (the space of NEON_BURST_CROP): the upper-left
 * original, then upper-right and mid-right copies, offset in time so they do not flash together.
 */
export const NEON_BURSTS = [
  { dx: 0, dy: 0, timeOffset: 0 },
  { dx: 842, dy: -58, timeOffset: 0.5 },
  { dx: 854, dy: 272, timeOffset: 1.0 },
] as const;

/** Only Neon's Prism Arena gets the new bursts. */
export function neonBurstActive(character: string): boolean {
  return character === 'neon';
}

type Burst = ImageBitmap | HTMLImageElement;
let frames: (Burst | null)[] | null = null;
/** Unpacked in the worker before the song, so no burst has to wait for it. */
export function loadNeonBursts(): (Burst | null)[] {
  if (frames) return frames;
  const kept: (Burst | null)[] = (frames = [null, null, null, null, null]);
  const base = new URL(import.meta.env.BASE_URL || './', window.location.href);
  kept.forEach((_, i) => {
    const src = new URL(`fx/neon-burst-${i + 1}.webp`, base).href;
    void pictureOffThread(src).then((img) => { kept[i] = img; });
  });
  return frames;
}

export function drawNeonBursts(ctx: CanvasRenderingContext2D, w: number, h: number, seconds: number): void {
  const sx = w / NEON_BURST_SRC_W;
  const sy = h / NEON_BURST_SRC_H;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  for (const b of NEON_BURSTS) {
    const k = neonBurstFrame(seconds + b.timeOffset);
    if (k < 0) continue;
    const img = loadNeonBursts()[k];
    if (!img) continue;
    ctx.drawImage(img, (NEON_BURST_CROP.x + b.dx) * sx, (NEON_BURST_CROP.y + b.dy) * sy, NEON_BURST_CROP.w * sx, NEON_BURST_CROP.h * sy);
  }
  ctx.restore();
}
