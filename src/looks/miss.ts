import type { LookFrame } from './index';

/** Steps a few times a second, not every frame: a picture that slips, never one that flickers. */
const STEPS_PER_SECOND = 9;
const noise = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Pulls strips of what is already drawn sideways. The notes come later, so they never move. */
function slip(f: LookFrame, strips: number, reach: number, depth: number): void {
  const { ctx, w, h } = f;
  const { width, height } = ctx.canvas;
  const moment = Math.floor(f.miss * STEPS_PER_SECOND);
  for (let i = 0; i < strips; i++) {
    const y = noise(i * 7 + moment * 3.1) * h * depth;
    const tall = 8 + noise(i * 3 + moment) * 24;
    const dx = (noise(i * 5 + moment * 1.7) - 0.5) * reach;
    ctx.drawImage(ctx.canvas, 0, (y / h) * height, width, (tall / h) * height, dx, y, w, tall);
  }
}

/** Disc: the laser loses its place for a moment. */
export function discSkip(f: LookFrame): void {
  if (f.still || f.miss > 0.6) return;
  slip(f, 5, 60 * (1 - f.miss), 0.6);
}

/** Chrome video: the tape loses its tracking, with a bright bar rolling down once. */
export function trackingLoss(f: LookFrame): void {
  if (f.still || f.miss > 0.9) return;
  const left = 1 - f.miss / 0.9;
  slip(f, 7, 90 * left, 0.8);
  const { ctx } = f;
  ctx.globalAlpha = 0.34 * left;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, f.miss * f.h, f.w, 10);
  ctx.globalAlpha = 1;
}

/** PC player: the window goes pale, as a program does when it stops answering. */
export function notResponding(f: LookFrame): void {
  if (f.miss > 0.7) return;
  f.ctx.globalAlpha = 0.26 * (1 - f.miss / 0.7);
  f.ctx.fillStyle = '#ffffff';
  f.ctx.fillRect(0, 0, f.w, f.h);
  f.ctx.globalAlpha = 1;
}
