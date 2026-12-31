/**
 * Draws Swipe, Slam and Glide notes and what happens when they are hit. They are made of the regular notes' parts: the same
 * outline (each dancer's, or the look's own), the same material and the same arrows, so all notes read as one set.
 */
import { FLICK_VECTOR, type SwipeKeyLabels } from '../rules/swipes';
import { MISSED } from '../looks/sprites';
import type { LookId } from '../looks';
import type { Flick, Note } from '../rules/types';

type Ctx = CanvasRenderingContext2D;
type Fill = string | CanvasGradient;

/** What the notes are made of on this board. `pixel` is the pixel cabinet skin of the Stage look. */
export type Material = LookId | 'pixel';

export interface NoteKit {
  ctx: Ctx;
  material: Material;
  /** Traces a regular note's outline in this box. */
  outline(lane: number, x: number, y: number, w: number, h: number): void;
  now: number;
  /** Calm Background, Focus Mode or reduced motion. */
  still: boolean;
}

const GLASS = '#07060f';
const GLOSS = { chrome: 0.45, flip: 0.3 };

/** One solid piece in the board's material. `trace` draws its edge, grown by `pad` px. `heat` lifts the tint toward solid. */
function body(kit: NoteKit, trace: (pad: number) => void, color: Fill, top: number, h: number, gone: boolean, heat = 0): void {
  const { ctx, material, still } = kit;
  const base = ctx.globalAlpha;
  const tone: Fill = gone ? MISSED : color;
  ctx.save();
  ctx.lineJoin = material === 'pixel' ? 'miter' : 'round';
  if (material === 'chrome' || material === 'flip') {
    ctx.translate(0, 4);
    trace(0);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fill();
    ctx.translate(0, -4);
    trace(0);
    ctx.fillStyle = tone;
    ctx.fill();
    const shine = ctx.createLinearGradient(0, top, 0, top + h);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(GLOSS[material], 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  } else if (material === 'pixel') {
    trace(2);
    ctx.fillStyle = '#090714';
    ctx.fill();
    trace(0);
    ctx.fillStyle = tone;
    ctx.fill();
    trace(-4);
    ctx.fillStyle = `rgba(7, 6, 15, ${0.55 - heat * 0.3})`;
    ctx.fill();
  } else {
    const grid = material === 'grid';
    trace(0);
    ctx.fillStyle = grid ? '#02030c' : GLASS;
    ctx.fill();
    ctx.globalAlpha = base * (gone ? 0.15 : (grid ? 0.1 : 0.42) + heat * 0.3);
    ctx.fillStyle = tone;
    ctx.fill();
    ctx.globalCompositeOperation = gone ? 'source-over' : 'lighter';
    ctx.strokeStyle = tone;
    const glow: ReadonlyArray<readonly [pad: number, width: number, alpha: number]> = gone
      ? []
      : grid
        ? [[0, 11, 0.16], [0, 6, 0.35]]
        : still
          ? [[7, 7, 0.1], [3.5, 4, 0.18]]
          : [[11, 9, 0.07], [7, 6, 0.12], [3.5, 3.5, 0.22]];
    for (const [pad, width, alpha] of glow) {
      trace(pad);
      ctx.globalAlpha = base * alpha;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.globalAlpha = base;
    trace(0);
    ctx.lineWidth = 2.7;
    ctx.stroke();
    if (!gone) {
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(255,255,255,.92)';
      ctx.stroke();
    }
    if (!grid) {
      trace(-3);
      ctx.globalAlpha = base * 0.7;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = tone;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Lines drawn the way the board draws its arrows. */
function strokeArrow(kit: NoteKit, path: () => void, color: Fill, width: number): void {
  const { ctx, material } = kit;
  const base = ctx.globalAlpha;
  ctx.save();
  ctx.lineCap = material === 'pixel' ? 'butt' : 'round';
  ctx.lineJoin = material === 'pixel' ? 'miter' : 'round';
  const line = (style: Fill, w: number, alpha = 1): void => {
    path();
    ctx.globalAlpha = base * alpha;
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  if (color === MISSED) line(MISSED, width);
  else if (material === 'chrome') {
    line('#ffffff', width * 2.3);
    line('#120a1c', width * 1.2);
  } else if (material === 'flip') {
    line('rgba(0,0,0,.35)', width * 2.1);
    line('#ffffff', width * 1.2);
  } else if (material === 'pixel') {
    line('#090714', width * 2.2);
    line('#ffffff', width);
  } else {
    ctx.globalCompositeOperation = 'lighter';
    line(color, width * 3.4, 0.22);
    line(color, width * 1.9, 0.75);
    ctx.globalCompositeOperation = 'source-over';
    line('#ffffff', width);
  }
  ctx.restore();
}

/** An open arrowhead whose tip is at x, y. */
const arrow = (ctx: Ctx, x: number, y: number, dx: number, dy: number, wide: number, deep: number) => (): void => {
  ctx.beginPath();
  ctx.moveTo(x - dx * deep - dy * wide, y - dy * deep + dx * wide);
  ctx.lineTo(x, y);
  ctx.lineTo(x - dx * deep + dy * wide, y - dy * deep - dx * wide);
};

const CAP_FONT: Readonly<Record<Material, string>> = {
  stage: '700 12px Oxanium, sans-serif', disc: '700 12px Oxanium, sans-serif', player: '700 12px Oxanium, sans-serif', pixel: '700 12px Oxanium, sans-serif', grid: '400 11px Michroma, sans-serif',
  chrome: '400 12px "Bagel Fat One", sans-serif', flip: '400 17px VT323, monospace',
};

/** A key's name on a small cap, in the same material as the notes. */
function keyCap(kit: NoteKit, text: string, x: number, y: number, color: Fill): void {
  const { ctx } = kit;
  ctx.save();
  ctx.font = CAP_FONT[kit.material];
  const w = Math.max(20, ctx.measureText(text).width + 14);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 9.5, w, 19, kit.material === 'pixel' ? 0 : 6);
  ctx.fillStyle = 'rgba(7, 6, 15, .88)';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

/** The lane's own note with its arrow breaking out of the edge you swipe toward, and echoes of it behind. */
export function drawSwipeNote(kit: NoteKit, flick: Flick, lane: number, cx: number, cy: number, w: number, h: number, color: string, gone: boolean, keys: SwipeKeyLabels | null): void {
  const { ctx } = kit;
  const [dx, dy] = FLICK_VECTOR[flick];
  const base = ctx.globalAlpha;
  const box = (x: number, y: number) => (pad: number): void => kit.outline(lane, x - w / 2 - pad, y - h / 2 - pad, w + pad * 2, h + pad * 2);
  if (!gone) {
    ctx.save();
    if (kit.material !== 'chrome' && kit.material !== 'flip') ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    const gap = dy ? h * 0.3 : w * 0.16;
    for (const [step, alpha] of [[2, 0.28], [1, 0.6]] as const) {
      ctx.globalAlpha = base * alpha;
      box(cx - dx * gap * step, cy - dy * gap * step)(-step * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  body(kit, box(cx, cy), color, cy - h / 2, h, gone, 0.6);
  // Three arrows run through the note. The last one leads, past its edge.
  // The grid's shapes are narrower than a lane.
  const half = dy ? h / 2 : (kit.material === 'grid' ? Math.min(w, h * 1.7) : w) / 2;
  const wide = Math.min(h * 0.4, w * 0.3);
  const line = Math.max(2.6, h * 0.09);
  const run = kit.still || gone ? 0.5 : (kit.now / 420) % 1;
  for (let i = 0; i < 2; i += 1) {
    const u = (i + run) / 2;
    const at = -half * 0.55 + u * half * 1.05;
    ctx.globalAlpha = base * Math.sin(Math.PI * u) * 0.8;
    strokeArrow(kit, arrow(ctx, cx + dx * at, cy + dy * at, dx, dy, wide * 0.62, wide * 0.5), gone ? MISSED : color, line * 0.85);
  }
  ctx.globalAlpha = base;
  const tip = half + (dy ? h * 0.3 : Math.min(w * 0.13, h * 0.24));
  strokeArrow(kit, arrow(ctx, cx + dx * tip, cy + dy * tip, dx, dy, wide * 1.2, wide * 0.85), gone ? MISSED : color, line * 1.35);
  if (keys && !gone) keyCap(kit, keys[flick], cx, cy + h / 2 + 15, color);
}

/** All four lanes' notes on one beam, as doubles are, with their arrows pointing up. */
export function drawSlamNote(kit: NoteKit, centers: readonly number[], cy: number, w: number, h: number, colors: readonly string[], gone: boolean, keys: SwipeKeyLabels | null): void {
  const { ctx } = kit;
  const base = ctx.globalAlpha;
  const left = (centers[0] ?? 0) - w / 2;
  const right = (centers[3] ?? 0) + w / 2;
  const fill = ctx.createLinearGradient(centers[0] ?? 0, 0, centers[3] ?? 1, 0);
  centers.slice(0, 4).forEach((_, i) => fill.addColorStop(i / 3, colors[i] ?? '#ffffff'));
  const deep = h * 0.62;
  body(kit, (pad) => {
    ctx.beginPath();
    ctx.roundRect(left + 6 - pad, cy - deep / 2 - pad, right - left - 12 + pad * 2, Math.max(1, deep + pad * 2), kit.material === 'pixel' ? 0 : Math.max(0, deep * 0.32 + pad));
  }, fill, cy - deep / 2, deep, gone, 0.5);
  const run = kit.still || gone ? 0.5 : (kit.now / 420) % 1;
  const wide = Math.min(h * 0.4, w * 0.3);
  centers.slice(0, 4).forEach((cx, lane) => {
    const color = gone ? MISSED : colors[lane] ?? '#ffffff';
    body(kit, (pad) => kit.outline(lane, cx - w / 2 - pad, cy - h / 2 - pad, w + pad * 2, h + pad * 2), color, cy - h / 2, h, gone, 0.6);
    ctx.globalAlpha = base * Math.sin(Math.PI * run) * 0.8;
    strokeArrow(kit, arrow(ctx, cx, cy + h * 0.32 - run * h * 0.42, 0, -1, wide * 0.62, wide * 0.5), color, Math.max(2.4, h * 0.075));
    ctx.globalAlpha = base;
    strokeArrow(kit, arrow(ctx, cx, cy - h * 0.8, 0, -1, wide * 1.2, wide * 0.85), color, Math.max(3.2, h * 0.12));
  });
  if (keys && !gone) keyCap(kit, keys.slam, (left + right) / 2, cy + h / 2 + 17, '#ffffff');
}

/** The tube that ties a glide together, with small arrows running along it the way the finger goes. */
export function drawGlideBand(kit: NoteKit, beads: ReadonlyArray<{ x: number; y: number; color: string }>, h: number): void {
  if (beads.length < 2) return;
  const { ctx, material } = kit;
  const a = beads[0]!;
  const b = beads[beads.length - 1]!;
  const base = ctx.globalAlpha;
  const fill = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  beads.forEach((bead, i) => fill.addColorStop(i / (beads.length - 1), bead.color));
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  const stroke = (width: number, style: Fill, alpha: number): void => {
    ctx.globalAlpha = base * alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    beads.forEach((bead, i) => (i ? ctx.lineTo(bead.x, bead.y) : ctx.moveTo(bead.x, bead.y)));
    ctx.stroke();
  };
  const tube = h * 0.42;
  if (material === 'chrome' || material === 'flip') {
    stroke(tube + 5, '#ffffff', 1);
    stroke(tube, fill, 1);
    stroke(tube * 0.3, '#ffffff', 0.45);
  } else {
    if (!kit.still && material !== 'pixel') stroke(tube + 14, fill, 0.14);
    stroke(tube + 4, fill, 1);
    stroke(tube + 1.2, material === 'pixel' ? '#090714' : '#ffffff', 0.85);
    stroke(tube - 1, GLASS, 1);
    stroke(tube - 1, fill, material === 'grid' ? 0.14 : 0.4);
  }
  ctx.globalAlpha = base;
  const run = kit.still ? 0.5 : (kit.now / 360) % 1;
  for (let i = 1; i < beads.length; i += 1) {
    const from = beads[i - 1]!;
    const to = beads[i]!;
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const dx = (to.x - from.x) / far;
    const dy = (to.y - from.y) / far;
    const u = 0.3 + run * 0.45;
    ctx.globalAlpha = base * Math.sin(Math.PI * run);
    strokeArrow(kit, arrow(ctx, from.x + dx * far * u, from.y + dy * far * u, dx, dy, tube * 0.3, tube * 0.3), to.color, Math.max(1.8, h * 0.05));
  }
  ctx.restore();
}

/** A smaller copy of the lane's note. The first one is larger and points along the run. */
export function drawGlideBead(kit: NoteKit, lane: number, cx: number, cy: number, w: number, h: number, color: string, gone: boolean, first: boolean, dir: 1 | -1): void {
  const { ctx } = kit;
  const size = first ? 0.86 : 0.6;
  const bw = w * size;
  const bh = h * size;
  body(kit, (pad) => kit.outline(lane, cx - bw / 2 - pad, cy - bh / 2 - pad, bw + pad * 2, bh + pad * 2), color, cy - bh / 2, bh, gone, first ? 0.6 : 0.3);
  const s = Math.min(bw, bh) * 0.26;
  const line = Math.max(2.2, bh * 0.08);
  for (const at of first ? [-s * 0.7, s * 0.7] : [0]) strokeArrow(kit, arrow(ctx, cx + dir * (at + s * 0.5), cy, dir, 0, s, s), gone ? MISSED : color, line);
}

/** Where the next move lands, lit up at the hit line. `u` runs from 0, one beat before, to 1 on the note. */
export function drawMoveCue(kit: NoteKit, note: Pick<Note, 'lane' | 'flick' | 'glide'>, u: number, centers: readonly number[], hitY: number, w: number, h: number, colors: readonly string[]): void {
  const { ctx } = kit;
  const [dx, dy] = note.flick ? FLICK_VECTOR[note.flick] : [note.glide?.dir ?? 1, 0];
  const lanes = note.flick === 'slam' ? [0, 1, 2, 3] : note.glide ? Array.from({ length: note.glide.n }, (_, i) => note.lane + i * (note.glide?.dir ?? 1)) : [note.lane];
  const grow = kit.still ? 0 : (1 - u) * h * 0.55;
  ctx.save();
  if (kit.material !== 'chrome' && kit.material !== 'flip') ctx.globalCompositeOperation = 'lighter';
  for (const lane of lanes) {
    const cx = centers[lane] ?? 0;
    const color = colors[lane] ?? '#ffffff';
    // A frame closes in on the target, and the way to move shows inside it.
    kit.outline(lane, cx - w / 2 - grow, hitY - h / 2 - grow, w + grow * 2, h + grow * 2);
    ctx.globalAlpha = 0.1 + u * 0.22;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 0.35 + u * 0.6;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    const s = Math.min(w, h) * 0.3;
    strokeArrow(kit, arrow(ctx, cx + dx * s * 0.5, hitY + dy * s * 0.5, dx, dy, s, s), color, Math.max(3, h * 0.1));
  }
  ctx.restore();
}

interface Bolt { x: number; y: number; dx: number; dy: number; color: string; at: number }
const BOLT_MS = 420;
const WAVE_MS = 620;

/** The arrows that fly off a swipe, the slam's rising beams, and the shove both give the board. The sparks are the game's own. */
export class SwipeFx {
  private bolts: Bolt[] = [];
  private waveAt = -Infinity;
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;

  reset(): void {
    this.bolts = [];
    this.waveAt = -Infinity;
    this.x = this.y = this.vx = this.vy = 0;
  }

  hit(flick: Flick, lane: number, centers: readonly number[], hitY: number, colors: readonly string[], now: number, still: boolean): void {
    const [dx, dy] = FLICK_VECTOR[flick];
    if (flick === 'slam') {
      this.waveAt = now;
      if (!still) this.vy -= 700;
      return;
    }
    this.bolts.push({ x: centers[lane] ?? 0, y: hitY, dx, dy, color: colors[lane] ?? '#ffffff', at: now });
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

  draw(kit: NoteKit, w: number, h: number, hitY: number, centers: readonly number[], laneW: number, colors: readonly string[]): void {
    const { ctx, now } = kit;
    this.bolts = this.bolts.filter((bolt) => now - bolt.at < BOLT_MS);
    const wave = (now - this.waveAt) / WAVE_MS;
    if (!this.bolts.length && !(wave < 1)) return;
    ctx.save();
    for (const bolt of this.bolts) {
      const u = Math.max(0, (now - bolt.at) / BOLT_MS);
      const reach = laneW * 0.4 + (1 - (1 - u) ** 3) * Math.max(w, h) * 0.6;
      for (let j = 0; j < 3; j += 1) {
        const at = reach - j * laneW * 0.32;
        if (at < 10) continue;
        const s = laneW * (0.3 - j * 0.05);
        ctx.globalAlpha = (1 - u) * (1 - j * 0.25);
        strokeArrow(kit, arrow(ctx, bolt.x + bolt.dx * at, bolt.y + bolt.dy * at, bolt.dx, bolt.dy, s, s * 0.75), bolt.color, 4.2 - j * 0.8);
      }
    }
    if (wave < 1) {
      // One row of arrows per lane shoots up the board, like the slam's own arrows letting go.
      const u = Math.max(0, wave);
      const out = 1 - (1 - u) ** 3;
      centers.slice(0, 4).forEach((cx, lane) => {
        for (let j = 0; j < 3; j += 1) {
          const up = out * h * 0.95 - j * laneW * 0.4;
          if (up < laneW * 0.3) continue;
          const y = hitY - up;
          ctx.globalAlpha = (1 - u) * (1 - j * 0.25);
          strokeArrow(kit, arrow(ctx, cx, y, 0, -1, laneW * 0.42, laneW * 0.26), colors[lane] ?? '#ffffff', 5 - j);
        }
      });
    }
    ctx.restore();
  }
}
