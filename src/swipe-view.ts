/** Draws Swipe and Slam notes and what happens when they are hit. */
import { FLICK_VECTOR, SWIPE_KEY_LABELS } from './swipes';
import type { Flick } from './types';

type Ctx = CanvasRenderingContext2D;

interface Dot { x: number; y: number; vx: number; vy: number; color: string; at: number; life: number }
interface Bolt { x: number; y: number; dx: number; dy: number; color: string; at: number }

const BOLT_MS = 420;
const WAVE_MS = 620;
const INK = '#1a0a2a';

const clear = (color: string): string => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}00` : 'rgba(0,0,0,0)');

function keyLabel(ctx: Ctx, text: string, x: number, y: number, size: number): void {
  ctx.font = `800 ${Math.round(size)}px Oxanium, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#07060f';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
}

/** A white arrow plate with a lane-colored trail. Plain notes already carry small arrows, so this one has to look different. */
export function drawSwipeNote(ctx: Ctx, flick: Flick, cx: number, cy: number, laneW: number, noteH: number, color: string, now: number, still: boolean, gone: boolean, keys: boolean): void {
  const [dx, dy] = FLICK_VECTOR[flick];
  const half = Math.min(noteH * 0.62, laneW * 0.36);
  const len = dy ? Math.min(laneW * 0.62, noteH * 1.5) : laneW * 0.95;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(dy, dx));
  const base = ctx.globalAlpha;
  if (!gone) {
    ctx.globalCompositeOperation = 'lighter';
    const tail = ctx.createLinearGradient(-len * 1.1, 0, len * 0.4, 0);
    tail.addColorStop(0, clear(color));
    tail.addColorStop(1, color);
    ctx.globalAlpha = base * 0.6;
    ctx.fillStyle = tail;
    ctx.fillRect(-len * 1.1, -half * 0.42, len * 1.5, half * 0.84);
    ctx.globalAlpha = base;
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.beginPath();
  ctx.moveTo(-len * 0.45, -half * 0.7);
  ctx.lineTo(len * 0.22, -half * 0.7);
  ctx.lineTo(len * 0.22, -half);
  ctx.lineTo(len * 0.58, 0);
  ctx.lineTo(len * 0.22, half);
  ctx.lineTo(len * 0.22, half * 0.7);
  ctx.lineTo(-len * 0.45, half * 0.7);
  ctx.lineTo(-len * 0.28, 0);
  ctx.closePath();
  ctx.lineJoin = ctx.lineCap = 'round';
  if (!gone && !still) {
    ctx.globalAlpha = base * 0.35;
    ctx.lineWidth = 11;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = base;
  }
  ctx.fillStyle = gone ? '#7a8bb0' : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = gone ? '#dce4f5' : color;
  ctx.stroke();
  const run = still ? 0 : (now / 260) % 1;
  ctx.lineWidth = Math.max(2.4, half * 0.17);
  ctx.strokeStyle = INK;
  for (let i = 0; i < 3; i += 1) {
    const step = (i + run) / 3;
    const x = -len * 0.18 + step * len * 0.5;
    ctx.globalAlpha = base * (0.35 + 0.65 * step);
    ctx.beginPath();
    ctx.moveTo(x - half * 0.2, -half * 0.36);
    ctx.lineTo(x + half * 0.14, 0);
    ctx.lineTo(x - half * 0.2, half * 0.36);
    ctx.stroke();
  }
  ctx.restore();
  if (keys && !gone) keyLabel(ctx, SWIPE_KEY_LABELS[flick], cx, cy + (dy ? len * 0.62 : half) + 9, 13);
}

/** The band that ties a glide's beads together, brightest at its core. */
export function drawGlideBand(ctx: Ctx, beads: ReadonlyArray<{ x: number; y: number; color: string }>, noteH: number, now: number, still: boolean): void {
  if (beads.length < 2) return;
  const a = beads[0]!;
  const b = beads[beads.length - 1]!;
  ctx.save();
  const base = ctx.globalAlpha;
  const fill = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  beads.forEach((bead, i) => fill.addColorStop(i / (beads.length - 1), bead.color));
  ctx.lineCap = ctx.lineJoin = 'round';
  const stroke = (width: number, style: string | CanvasGradient, alpha: number): void => {
    ctx.globalAlpha = base * alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    beads.forEach((bead, i) => (i ? ctx.lineTo(bead.x, bead.y) : ctx.moveTo(bead.x, bead.y)));
    ctx.stroke();
  };
  if (!still) stroke(noteH * 0.8, fill, 0.22);
  stroke(noteH * 0.5, fill, 0.95);
  stroke(noteH * 0.36, '#0b0716', 0.7);
  // Dashes run along the band the way the finger goes.
  ctx.setLineDash([noteH * 0.2, noteH * 0.34]);
  ctx.lineDashOffset = still ? 0 : -(now / 14) % (noteH * 0.54);
  stroke(noteH * 0.1, '#ffffff', 0.9);
  ctx.restore();
}

/** A white diamond. The first one is larger and points the way. */
export function drawGlideBead(ctx: Ctx, cx: number, cy: number, laneW: number, noteH: number, color: string, gone: boolean, first: boolean, dir: 1 | -1): void {
  const r = Math.min(noteH * 0.44, laneW * 0.3) * (first ? 1.3 : 1);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.closePath();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.fillStyle = gone ? '#7a8bb0' : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = gone ? '#dce4f5' : color;
  ctx.stroke();
  if (first && !gone) {
    ctx.lineWidth = Math.max(3, r * 0.2);
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-dir * r * 0.16, -r * 0.36);
    ctx.lineTo(dir * r * 0.24, 0);
    ctx.lineTo(-dir * r * 0.16, r * 0.36);
    ctx.stroke();
  }
  ctx.restore();
}

/** A bar across the whole board. */
export function drawSlamNote(ctx: Ctx, centers: readonly number[], cy: number, laneW: number, noteH: number, colors: readonly string[], now: number, still: boolean, gone: boolean, keys: boolean): void {
  const left = (centers[0] ?? 0) - laneW / 2;
  const right = (centers[3] ?? 0) + laneW / 2;
  const h = noteH * 1.25;
  ctx.save();
  const base = ctx.globalAlpha;
  const fill = ctx.createLinearGradient(left, 0, right, 0);
  colors.slice(0, 4).forEach((color, i) => fill.addColorStop(i / 3, color));
  ctx.beginPath();
  ctx.roundRect(left, cy - h / 2, right - left, h, 14);
  if (!gone && !still) {
    ctx.globalAlpha = base * 0.28;
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.globalAlpha = base;
  }
  ctx.fillStyle = gone ? '#7a8bb0' : fill;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  const run = still ? 0 : (now / 300) % 1;
  const wing = Math.min(16, laneW * 0.2);
  ctx.strokeStyle = '#0b0716';
  ctx.lineWidth = Math.max(4, h * 0.11);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const cx of centers) {
    for (let i = 0; i < 2; i += 1) {
      const y = cy + h * 0.24 - (i + run) * h * 0.24;
      ctx.globalAlpha = base * (1 - (i + run) * 0.35);
      ctx.beginPath();
      ctx.moveTo(cx - wing, y + wing * 0.45);
      ctx.lineTo(cx, y - wing * 0.4);
      ctx.lineTo(cx + wing, y + wing * 0.45);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (keys && !gone) keyLabel(ctx, SWIPE_KEY_LABELS.slam, (left + right) / 2, cy + h / 2 + 12, 14);
}

/** Bolts, sparks, the slam's wave, and the shove they give the board. */
export class SwipeFx {
  private dots: Dot[] = [];
  private bolts: Bolt[] = [];
  private waveAt = -Infinity;
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;

  reset(): void {
    this.dots = [];
    this.bolts = [];
    this.waveAt = -Infinity;
    this.x = this.y = this.vx = this.vy = 0;
  }

  hit(flick: Flick, lane: number, centers: readonly number[], hitY: number, width: number, colors: readonly string[], now: number, still: boolean): void {
    const [dx, dy] = FLICK_VECTOR[flick];
    if (flick === 'slam') {
      this.waveAt = now;
      if (!still) this.vy -= 700;
      for (let i = 0; i < (still ? 8 : 60); i += 1) {
        this.dots.push({ x: Math.random() * width, y: hitY, vx: (Math.random() - 0.5) * 200, vy: -300 - Math.random() * 900, color: colors[i % 4] ?? '#ffffff', at: now, life: 400 + Math.random() * 500 });
      }
      return;
    }
    const color = colors[lane] ?? '#ffffff';
    const x = centers[lane] ?? 0;
    this.bolts.push({ x, y: hitY, dx, dy, color, at: now });
    for (let i = 0; i < (still ? 6 : 28); i += 1) {
      const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9;
      const speed = 260 + Math.random() * 720;
      this.dots.push({ x, y: hitY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color: i % 4 ? color : '#ffffff', at: now, life: 260 + Math.random() * 300 });
    }
    if (!still) {
      this.vx += dx * 400;
      this.vy += dy * 300;
    }
  }

  /** Moves the spring one frame on and says where the board sits, in px. */
  shove(dt: number): { x: number; y: number } {
    if (!this.x && !this.y && !this.vx && !this.vy) return { x: 0, y: 0 };
    const step = Math.min(0.033, Math.max(0, dt));
    this.vx += (-this.x * 420 - this.vx * 24) * step;
    this.vy += (-this.y * 420 - this.vy * 24) * step;
    this.x += this.vx * step;
    this.y += this.vy * step;
    if (Math.abs(this.x) + Math.abs(this.y) < 0.05 && Math.abs(this.vx) + Math.abs(this.vy) < 2) this.x = this.y = this.vx = this.vy = 0;
    return { x: this.x, y: this.y };
  }

  draw(ctx: Ctx, w: number, h: number, hitY: number, colors: readonly string[], now: number, dt: number): void {
    this.dots = this.dots.filter((dot) => now - dot.at < dot.life);
    this.bolts = this.bolts.filter((bolt) => now - bolt.at < BOLT_MS);
    const wave = (now - this.waveAt) / WAVE_MS;
    if (!this.dots.length && !this.bolts.length && !(wave < 1)) return;
    const slow = 0.95 ** (dt * 60);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    for (const dot of this.dots) {
      dot.x += dot.vx * dt;
      dot.y += dot.vy * dt;
      dot.vx *= slow;
      dot.vy *= slow;
      ctx.globalAlpha = Math.max(0, 1 - (now - dot.at) / dot.life);
      ctx.strokeStyle = dot.color;
      ctx.beginPath();
      ctx.moveTo(dot.x, dot.y);
      ctx.lineTo(dot.x - dot.vx * 0.03, dot.y - dot.vy * 0.03);
      ctx.stroke();
    }
    for (const bolt of this.bolts) {
      const u = Math.max(0, (now - bolt.at) / BOLT_MS);
      const reach = 40 + (1 - (1 - u) ** 3) * Math.max(w, h) * 0.6;
      ctx.globalAlpha = 1 - u;
      ctx.strokeStyle = bolt.color;
      for (let j = 0; j < 3; j += 1) {
        const at = reach - j * 34;
        if (at < 10) continue;
        const x = bolt.x + bolt.dx * at;
        const y = bolt.y + bolt.dy * at;
        const s = 30 - j * 5;
        ctx.lineWidth = 11 - j * 3;
        ctx.beginPath();
        ctx.moveTo(x - bolt.dx * s - bolt.dy * s, y - bolt.dy * s - bolt.dx * s);
        ctx.lineTo(x, y);
        ctx.lineTo(x - bolt.dx * s + bolt.dy * s, y - bolt.dy * s + bolt.dx * s);
        ctx.stroke();
      }
    }
    if (wave < 1) {
      const out = 1 - (1 - Math.max(0, wave)) ** 3;
      ctx.globalAlpha = 1 - Math.max(0, wave);
      ctx.lineWidth = 16 * (1 - Math.max(0, wave)) + 2;
      for (let j = 0; j < 4; j += 1) {
        const y = hitY - out * h * (0.55 + j * 0.16);
        ctx.strokeStyle = colors[j] ?? '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.quadraticCurveTo(w / 2, y - 60, w, y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
