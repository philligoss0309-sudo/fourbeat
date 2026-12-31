import { traceNotePath } from '../stage/render';
import type { LookId } from '../looks';
import { cornerOf, hasKit, paintBorder, paintCover, paintKit } from '../looks/kits';
import type { NoteStyle } from '../rules/settings';
import type { CharacterId } from '../dancers/characters';

/**
 * The menu's frames, drawn on the stage menu canvas. Every frame starts from the dancer's own note
 * outline, turned into points so metal, light and level bars can follow any shape:
 *  - plate(): metal rim, neon tube and the parts that belong to each dancer. Painted once, then reused.
 *  - live(): the light in those parts, moved by the song.
 *  - drawFrame(), drawBezel(), drawHalo(): a button, the stage border and the ring behind the dancer.
 */
type G = CanvasRenderingContext2D;
export type FrameKind = 'cast' | 'song' | 'play' | 'tour' | 'small';
export interface FrameSpec {
  who: CharacterId;
  kind: FrameKind;
  color: string;
  color2: string;
  /** Play carries all four lane colors. */
  lanes: readonly string[];
}
export interface Pulse {
  beat: number;
  /** 1 on the beat, falling to 0. */
  kick: number;
  /** 12 levels from bass to treble, 0 to 1. */
  levels: ArrayLike<number>;
  still: boolean;
  dpr: number;
  style: NoteStyle;
  /** The chosen look changes what the frames are made of, never whose they are. */
  look: LookId;
}
export interface FrameLook {
  on: boolean;
  /** 0 to 1: hover, focus or a fresh tap. */
  lit: number;
  bust: HTMLImageElement | null;
  /** Size at rest. A frame that swells is stretched from this one, not painted again at each size. */
  rest?: readonly [number, number];
}

const { PI, abs, atan2, cos, floor, hypot, max, min, sin, tan } = Math;
const TAU = PI * 2;
const BANDS = 12;
export const wrap = (v: number, n: number): number => ((v % n) + n) % n;

export function mix(a: string, b: string, t: number): string {
  const rgb = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const to = rgb(b);
  return `#${rgb(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

// ---- outlines ------------------------------------------------------------------------------

type PathPen = Pick<G, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'quadraticCurveTo' | 'bezierCurveTo' | 'arcTo'>;

/**
 * Small buttons use the game's own note path. Wide ones keep the same ends and crown at any width,
 * because stretching a heart or cat ears across a song row would flatten them.
 */
export function traceFrame(pen: PathPen, style: NoteStyle, who: CharacterId, x: number, y: number, w: number, h: number): void {
  if (style === 'classic' || who === 'neon' || who === 'ginger' || w < h * (who === 'cherry' ? 2.7 : 2.1)) {
    traceNotePath(pen as G, style, who, x, y, w, h);
    return;
  }
  const lines = (...points: Array<readonly [number, number]>): void => points.forEach(([px, py]) => pen.lineTo(x + px, y + py));
  pen.beginPath();
  if (who === 'cherry') {
    const m = x + w / 2;
    const d = 26;
    pen.moveTo(m, y + h * 0.2);
    pen.bezierCurveTo(m + d * 0.4, y + h * 0.02, m + d, y, m + d * 1.6, y);
    pen.lineTo(x + w - h * 0.5, y);
    pen.bezierCurveTo(x + w + 2, y, x + w + 2, y + h * 0.56, x + w - h * 0.34, y + h * 0.78);
    pen.quadraticCurveTo(x + w - h * 0.7, y + h * 0.93, x + w - h * 1.2, y + h * 0.94);
    pen.lineTo(m + 20, y + h * 0.94);
    pen.lineTo(m, y + h * 1.06);
    pen.lineTo(m - 20, y + h * 0.94);
    pen.lineTo(x + h * 1.2, y + h * 0.94);
    pen.quadraticCurveTo(x + h * 0.7, y + h * 0.93, x + h * 0.34, y + h * 0.78);
    pen.bezierCurveTo(x - 2, y + h * 0.56, x - 2, y, x + h * 0.5, y);
    pen.lineTo(m - d * 1.6, y);
    pen.bezierCurveTo(m - d, y, m - d * 0.4, y + h * 0.02, m, y + h * 0.2);
  } else if (who === 'sage') {
    const r = 15;
    const t = 5;
    pen.moveTo(x + r, y + t);
    lines([20, t], [27, -7], [44, t], [w - 44, t], [w - 27, -7], [w - 20, t], [w - r, t]);
    pen.arcTo(x + w, y + t, x + w, y + h, r);
    pen.arcTo(x + w, y + h, x, y + h, r);
    pen.arcTo(x, y + h, x, y + t, r);
    pen.arcTo(x, y + t, x + r, y + t, r);
  } else if (who === 'cadence') {
    const n = max(3, Math.round(w / 34));
    const s = w / n;
    const c = 11;
    pen.moveTo(x, y + 7);
    for (let i = 0; i < n; i++) pen.quadraticCurveTo(x + s * (i + 0.5), y - 6, x + s * (i + 1), y + 7);
    lines([w, h - c], [w - c, h], [c, h], [0, h - c]);
  } else {
    const n = max(3, Math.round(w / 40));
    const s = w / n;
    const c = 9;
    pen.moveTo(x, y + 8);
    for (let i = 0; i < n; i++) lines([s * (i + 0.5), -5], [s * (i + 1), 8]);
    lines([w, h - c], [w - c, h], [c, h], [0, h - c]);
  }
  pen.closePath();
}

type Point = [number, number];

/** Stands in for a canvas and writes the path down as points. */
class PointPen implements PathPen {
  points: Point[] = [];
  beginPath(): void { this.points = []; }
  moveTo(x: number, y: number): void { this.points.push([x, y]); }
  lineTo(x: number, y: number): void { this.points.push([x, y]); }
  closePath(): void { /* outlines are always closed */ }
  private get last(): Point { return this.points[this.points.length - 1] ?? [0, 0]; }
  quadraticCurveTo(a: number, b: number, x: number, y: number): void {
    const [u, v] = this.last;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const s = 1 - t;
      this.points.push([s * s * u + 2 * s * t * a + t * t * x, s * s * v + 2 * s * t * b + t * t * y]);
    }
  }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void {
    const [u, v] = this.last;
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      const s = 1 - t;
      const q = [s ** 3, 3 * s * s * t, 3 * s * t * t, t ** 3];
      this.points.push([q[0] * u + q[1] * a + q[2] * c + q[3] * x, q[0] * v + q[1] * b + q[2] * d + q[3] * y]);
    }
  }
  arcTo(a: number, b: number, c: number, d: number, r: number): void {
    const [u, v] = this.last;
    const from = atan2(v - b, u - a);
    const to = atan2(d - b, c - a);
    const turn = wrap(to - from + PI, TAU) - PI;
    if (abs(turn) < 0.01 || abs(abs(turn) - PI) < 0.01 || r < 0.5) return this.lineTo(a, b);
    const reach = r / tan(abs(turn) / 2);
    const mid = from + turn / 2;
    const cx = a + (cos(mid) * r) / sin(abs(turn) / 2);
    const cy = b + (sin(mid) * r) / sin(abs(turn) / 2);
    const start = atan2(b + sin(from) * reach - cy, a + cos(from) * reach - cx);
    const end = atan2(b + sin(to) * reach - cy, a + cos(to) * reach - cx);
    const sweep = wrap(end - start + PI, TAU) - PI;
    for (let i = 0; i <= 8; i++) this.points.push([cx + cos(start + (sweep * i) / 8) * r, cy + sin(start + (sweep * i) / 8) * r]);
  }
}

/** x, y and the direction pointing out of the frame. */
export type EdgePoint = [number, number, number, number];
export interface Shape {
  w: number;
  h: number;
  len: number;
  /** Distance along the edge of the middle of the top. */
  top: number;
  at(distance: number): EdgePoint;
  /** A parallel outline, bigger (or smaller) by this many pixels. */
  grow(by: number): Path2D;
}

export function shapeFrom(raw: readonly Point[], w: number, h: number): Shape {
  const p = raw.filter((q, i) => {
    const n = raw[(i + 1) % raw.length];
    return hypot(q[0] - n[0], q[1] - n[1]) > 0.3;
  });
  const n = p.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1];
  if (area < 0) p.reverse();
  let len = 0;
  const sides = p.map((a, i) => {
    const b = p[(i + 1) % n];
    const l = hypot(b[0] - a[0], b[1] - a[1]);
    const side = { a, b, l, d: len, nx: (b[1] - a[1]) / l, ny: -(b[0] - a[0]) / l };
    len += l;
    return side;
  });
  const at = (distance: number): EdgePoint => {
    const d = wrap(distance, len);
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (sides[m].d <= d) lo = m;
      else hi = m - 1;
    }
    const s = sides[lo];
    const t = (d - s.d) / s.l;
    return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t, s.nx, s.ny];
  };
  const grown = new Map<number, Path2D>();
  const grow = (by: number): Path2D => {
    let path = grown.get(by);
    if (path) return path;
    path = new Path2D();
    for (let i = 0; i < n; i++) {
      const s = sides[i];
      const q = sides[(i + n - 1) % n];
      const nx = s.nx + q.nx;
      const ny = s.ny + q.ny;
      const k = min(1.9, 2 / max(0.25, nx * nx + ny * ny)) * by;
      if (i) path.lineTo(s.a[0] + nx * k, s.a[1] + ny * k);
      else path.moveTo(s.a[0] + nx * k, s.a[1] + ny * k);
    }
    path.closePath();
    grown.set(by, path);
    return path;
  };
  let top = 0;
  let best = Infinity;
  for (let d = 0; d < len; d += 3) {
    const q = at(d);
    const off = abs(q[0] - w / 2) + (q[1] < h * 0.5 ? 0 : 1e4);
    if (off < best) {
      best = off;
      top = d;
    }
  }
  return { w, h, len, top, at, grow };
}

/** A box with round corners, or square ones at 0. */
function boxShape(w: number, h: number, r: number): Shape {
  const pen = new PointPen();
  if (r < 1) return shapeFrom([[0, 0], [w, 0], [w, h], [0, h]], w, h);
  const z = min(r, w / 2 - 0.01, h / 2 - 0.01);
  pen.moveTo(z, 0);
  pen.arcTo(w, 0, w, h, z);
  pen.arcTo(w, h, 0, h, z);
  pen.arcTo(0, h, 0, 0, z);
  pen.arcTo(0, 0, w, 0, z);
  return shapeFrom(pen.points, w, h);
}

const shapes = new Map<string, Shape>();
/** Stage and Vector grid give each dancer her own outline; the other looks have one for everyone. */
export function frameShape(style: NoteStyle, who: CharacterId, w: number, h: number, look: LookId = 'stage', cast = false): Shape {
  const rw = Math.round(w);
  const rh = Math.round(h);
  const kit = hasKit(look) ? look : null;
  const key = `${kit ? `${kit}${cast}` : `${style}${who}`}${rw}x${rh}`;
  let shape = shapes.get(key);
  if (!shape) {
    if (shapes.size > 200) shapes.clear();
    if (kit) shape = boxShape(rw, rh, cornerOf(kit, cast ? 'cast' : 'button', rw, rh));
    else {
      const pen = new PointPen();
      traceFrame(pen, style, who, 0, 0, rw, rh);
      shape = shapeFrom(pen.points, rw, rh);
    }
    shapes.set(key, shape);
  }
  return shape;
}

// ---- metal ---------------------------------------------------------------------------------

/** Sky, mid sky, horizon, ground, light from below. */
const METAL: Record<CharacterId, readonly string[]> = {
  neon: ['#ffffff', '#b79bff', '#1a0f46', '#5b6cf0', '#c9f6ff'],
  ginger: ['#fff6dc', '#ffc04a', '#4a1c06', '#d8701a', '#ffe9b0'],
  cherry: ['#fff4f2', '#f7b9a8', '#4a0d20', '#d4607a', '#ffe0d6'],
  sage: ['#f3fff8', '#93e8c4', '#0d3330', '#3f9c8c', '#ffd3ea'],
  cadence: ['#ffffff', '#a8a4b8', '#120c18', '#5c5468', '#ff9dbd'],
  drifa: ['#ffffff', '#bfe2f7', '#0c1826', '#5b86a8', '#eefaff'],
};
const STOPS = [0, 0.3, 0.52, 0.7, 1];
function shine(metal: readonly string[], value: number): string {
  const v = max(0, min(0.999, value));
  let i = 0;
  while (v > STOPS[i + 1]) i++;
  return mix(metal[i], metal[i + 1], (v - STOPS[i]) / (STOPS[i + 1] - STOPS[i]));
}

function rim(g: G, s: Shape, width: number, metal: readonly string[], dim: number): void {
  g.save();
  g.clip(s.grow(0));
  g.lineWidth = width * 2;
  g.lineCap = 'round';
  const n = Math.ceil(s.len / 3);
  let a = s.at(0);
  for (let i = 1; i <= n; i++) {
    const d = (s.len * i) / n;
    const b = s.at(d);
    const v = 0.5 + s.at(d - 1.5)[3] * 0.46 + 0.2 * sin(b[0] * 0.045 + b[1] * 0.03) + 0.07 * sin(d * 0.21);
    g.strokeStyle = mix(shine(metal, v), '#0a0716', dim);
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
    a = b;
  }
  g.lineWidth = 2;
  g.strokeStyle = '#ffffff';
  g.globalAlpha = dim ? 0.3 : 0.75;
  g.stroke(s.grow(0));
  g.restore();
  g.strokeStyle = '#04020a';
  g.globalAlpha = 0.75;
  g.lineWidth = 1.4;
  g.stroke(s.grow(-width));
  g.globalAlpha = 1;
}

/** Vector grid: two bare wires where the metal would be, and a square at each joint. */
function wires(g: G, s: Shape, width: number, color: string, dim: number, joints: number): void {
  g.save();
  g.lineJoin = 'miter';
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = color;
  g.globalAlpha = (1 - dim) * 0.35;
  g.lineWidth = 5;
  g.stroke(s.grow(0));
  g.globalAlpha = 1 - dim;
  g.lineWidth = 1.6;
  g.stroke(s.grow(0));
  g.globalAlpha = (1 - dim) * 0.6;
  g.lineWidth = 1;
  g.stroke(s.grow(-width));
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < joints; i++) {
    const q = s.at(s.top + (s.len * i) / joints);
    g.globalAlpha = 1;
    g.fillStyle = '#05040c';
    g.fillRect(q[0] - 3, q[1] - 3, 6, 6);
    g.globalAlpha = 1 - dim * 0.5;
    g.lineWidth = 1.3;
    g.strokeRect(q[0] - 2.5, q[1] - 2.5, 5, 5);
  }
  g.restore();
}

/** Vector grid fills its frames with a lattice. */
function lattice(g: G, s: Shape, color: string, on: boolean): void {
  const { w, h } = s;
  g.save();
  g.clip(s.grow(0));
  g.strokeStyle = color;
  g.globalAlpha = on ? 0.5 : 0.24;
  g.lineWidth = 1;
  g.beginPath();
  for (let x = (w / 2) % 14; x < w; x += 14) {
    g.moveTo(x, 0);
    g.lineTo(x, h);
  }
  for (let y = (h / 2) % 14; y < h; y += 14) {
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  g.stroke();
  g.restore();
}

const HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
/** Stuck onto a corner: a star for Chrome video, a pixel heart for Candy phone. */
function sticker(g: G, look: LookId, x: number, y: number, size: number, color: string): void {
  g.save();
  g.translate(x, y);
  if (look === 'chrome') {
    g.rotate(-0.25);
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? size * 0.48 : size;
      const a = (i * PI) / 5 - PI / 2;
      g.lineTo(cos(a) * r, sin(a) * r);
    }
    g.closePath();
    g.lineWidth = size * 0.5;
    g.strokeStyle = '#ffffff';
    g.stroke();
    g.fillStyle = color;
    g.fill();
  } else if (look === 'flip') {
    const z = max(1, Math.round(size / 3.5));
    for (const [grow, tone] of [[1, '#ffffff'], [0, '#ff4f97']] as const) {
      g.fillStyle = tone;
      HEART.forEach((row, j) => [...row].forEach((bit, i) => {
        if (bit === '1') g.fillRect((i - 3.5) * z - grow, (j - 3) * z - grow, z + grow * 2, z + grow * 2);
      }));
    }
  }
  g.restore();
}

function ball(g: G, x: number, y: number, r: number, color: string): void {
  const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  q.addColorStop(0, '#ffffff');
  q.addColorStop(0.35, color);
  q.addColorStop(1, mix(color, '#12040f', 0.62));
  g.fillStyle = q;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

function poly(g: G, points: ReadonlyArray<readonly [number, number]>): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

export function star(g: G, x: number, y: number, r: number): void {
  if (r < 0.5) return;
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const reach = i % 2 ? r * 0.13 : r * (i % 4 ? 0.62 : 1);
    const a = (i * PI) / 4 - PI / 2;
    g.lineTo(x + cos(a) * reach, y + sin(a) * reach);
  }
  g.fill();
}

const STEPS = 8;
const stepOf = (v: number): number => Math.round(max(0, min(1, v)) * STEPS);
// ---- parts that belong to each dancer --------------------------------------------------------

const partScale = (h: number): number => max(0.72, min(1.35, h / 120 + 0.45));
const isWide = (s: Shape): boolean => s.w >= s.h * 2.1;
const pearls = (s: Shape, u: number): number => max(10, Math.round(s.len / (12.5 * u)));

function bracket(g: G, s: Shape, right: boolean, out: number, u: number): void {
  const e = min(s.h * 0.3, 30 * u);
  const slope = min(s.w * 0.2, s.h * 0.48) / (s.h * 0.5);
  const x = right ? s.w + out : -out;
  const k = right ? -1 : 1;
  g.beginPath();
  g.moveTo(x + k * e * slope, s.h / 2 - e);
  g.lineTo(x, s.h / 2);
  g.lineTo(x + k * e * slope, s.h / 2 + e);
  g.stroke();
}

function whisker(g: G, s: Shape, right: boolean, i: number, u: number, extra: number, twitch: number): void {
  const x = right ? s.w - 3 : 3;
  const k = right ? 1 : -1;
  const y = s.h * 0.52 + i * 7 * u;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + k * 8 * u, y + i * 2 * u, x + k * (14 + extra) * u, y + (i * 6 + twitch) * u - 2);
  g.stroke();
}

function ears(g: G, s: Shape): void {
  const eh = min(11, s.h * 0.26);
  const by = isWide(s) ? 5 : eh * 0.55;
  const ear: Point[] = isWide(s) ? [[21, by + 1], [27, -5], [40, by + 1]] : [[s.w * 0.19, by + 1], [s.w * 0.18 + 1, -eh * 0.15], [s.w * 0.31, by + 1]];
  for (const right of [false, true]) {
    poly(g, ear.map(([x, y]) => [right ? s.w - x : x, y] as const));
    g.fill();
  }
}

/** Ice spikes sit along the sides and the bottom edge. */
function eachSpike(s: Shape, u: number, draw: (q: EdgePoint, length: number, i: number) => void): void {
  for (let d = 0, i = 0; d < s.len; d += 17 * u, i++) {
    const q = s.at(d);
    if (q[3] >= -0.2) draw(q, (q[3] > 0.8 ? 6 + 9 * abs(sin(d * 1.7)) : 8) * u, i);
  }
}

function spiral(g: G, x: number, y: number, r: number, turn: number): void {
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU * 2.4 + turn;
    g.lineTo(x + (cos(a) * r * i) / 40, y + (sin(a) * r * i) / 40);
  }
  g.stroke();
}

/** Parts behind the frame. */
function partsUnder(g: G, s: Shape, f: FrameSpec, u: number, on: boolean): void {
  const { w, h } = s;
  g.lineJoin = g.lineCap = 'round';
  if (f.who === 'neon') {
    g.lineWidth = 2.6 * u;
    for (const right of [false, true]) {
      g.strokeStyle = right ? f.color2 : f.color;
      g.globalAlpha = on ? 1 : 0.7;
      bracket(g, s, right, 6 * u, u);
      g.globalAlpha = 0.6;
      if (on) bracket(g, s, right, 12 * u, u);
    }
  } else if (f.who === 'sage') {
    g.strokeStyle = '#ffd3ea';
    g.lineWidth = 1.5 * u;
    g.globalAlpha = 0.9;
    for (const right of [false, true]) for (const i of [-1, 0, 1]) whisker(g, s, right, i, u, 0, 0);
    if (h > 90) {
      g.globalAlpha = 1;
      for (const [width, color] of [[11, '#0d3330'], [7.5, f.color]] as const) {
        g.lineWidth = width * u;
        g.strokeStyle = color;
        g.beginPath();
        g.moveTo(w * 0.7, h - 6);
        g.bezierCurveTo(w * 0.8, h + 22 * u, w * 1.02, h + 14 * u, w * 0.98, h - 4);
        g.stroke();
      }
    }
  } else if (f.who === 'drifa') {
    g.globalAlpha = on ? 1 : 0.75;
    eachSpike(s, u, ([x, y, nx, ny], length) => {
      const b = 4.4 * u;
      const tip = [x + nx * length, y + ny * length] as const;
      const ice = g.createLinearGradient(x, y, tip[0], tip[1]);
      ice.addColorStop(0, '#5b86a8');
      ice.addColorStop(0.5, '#d8f1ff');
      ice.addColorStop(1, '#ffffff');
      g.fillStyle = ice;
      poly(g, [[x + ny * b, y - nx * b], tip, [x - ny * b, y + nx * b]]);
      g.fill();
    });
  } else if (f.who === 'ginger' || f.who === 'cadence') {
    const strap = f.who === 'ginger';
    g.lineCap = 'butt';
    g.lineWidth = (strap ? 3.4 : 3.2) * u;
    g.globalAlpha = on ? 1 : 0.72;
    const edge = s.grow((strap ? 4 : 4.5) * u);
    g.strokeStyle = strap ? '#143a8a' : '#c8102e';
    g.stroke(edge);
    g.setLineDash(strap ? [16 * u, 9 * u] : [7 * u, 9 * u]);
    g.strokeStyle = strap ? '#2a9bff' : '#f4f4f6';
    g.stroke(edge);
    g.setLineDash([]);
  }
  g.globalAlpha = 1;
}

/** Parts on top of the metal rim. */
function partsOver(g: G, s: Shape, f: FrameSpec, u: number, on: boolean, r: number): void {
  const { w, h } = s;
  const tone = (c: string): string => mix(c, '#0a0716', on ? 0 : 0.35);
  if (f.who === 'neon') {
    const cut = min(w * 0.2, h * 0.48);
    const z = 7 * u;
    g.fillStyle = tone('#ff3d8a');
    g.strokeStyle = tone('#ffd9f0');
    g.lineWidth = 1.2;
    for (const [x, k] of [[cut, -1], [w - cut, 1]] as const) {
      poly(g, [[x - k * z * 2.2, r + 2], [x - k * z * 0.6, r + 2], [x - k * z * 1.4, r + 2 + z * 1.2]]);
      g.fill();
      g.stroke();
    }
  } else if (f.who === 'ginger') {
    g.fillStyle = tone('#2a7bff');
    if (h <= 90) {
      const b = min(13 * u, w * 0.1);
      g.save();
      g.clip(s.grow(0));
      for (const x of [h * 0.5, w - h * 0.5]) {
        g.fillRect(x - b / 2, 0, b, r + 3);
        g.fillRect(x - b / 2, h - r - 3, b, r + 3);
      }
      g.restore();
    } else {
      g.strokeStyle = tone('#bfe0ff');
      g.lineWidth = 1.4;
      for (const x of [-4, w - r - 3]) {
        g.beginPath();
        g.roundRect(x, h * 0.5 - 15 * u, r + 7, 30 * u, 4);
        g.fill();
        g.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const q = s.at((s.len * (i + 0.5)) / 8);
        ball(g, q[0] - (q[2] * r) / 2, q[1] - (q[3] * r) / 2, r * 0.52, tone('#ffd98a'));
      }
    }
  } else if (f.who === 'cherry') {
    const n = pearls(s, u);
    for (let i = 0; i < n; i++) {
      const q = s.at(s.top + (s.len * (i + 0.5)) / n);
      ball(g, q[0] + q[2] * 1.5, q[1] + q[3] * 1.5, (i % 2 ? 2.8 : 3.9) * u, tone(i % 2 ? '#ffd9e2' : '#fff1ea'));
    }
    const z = 4.6 * u;
    const [x, top] = s.at(s.top);
    const y = top - (w > h * 1.6 ? z * 1.7 : 0); // above the dip on wide frames, clear of the label
    g.strokeStyle = tone('#7fae4a');
    g.lineWidth = 1.8 * u;
    g.beginPath();
    g.moveTo(x - z * 1.1, y + z * 1.5);
    g.quadraticCurveTo(x - 2, y - z, x + 3, y - z * 1.7);
    g.quadraticCurveTo(x + 4, y, x + z * 1.3, y + z * 1.7);
    g.stroke();
    ball(g, x - z * 1.1, y + z * 1.7, z, tone('#ff2f55'));
    ball(g, x + z * 1.3, y + z * 2, z, tone('#ff2f55'));
  } else if (f.who === 'sage') {
    g.fillStyle = tone('#ff7ab8');
    ears(g, s);
  } else if (f.who === 'cadence') {
    for (const x of [r * 0.5 + 3, w - r * 0.5 - 3]) {
      g.fillStyle = tone('#c8102e');
      g.fillRect(x - 4 * u, h * 0.5 - 9 * u, 8 * u, 18 * u);
      g.fillStyle = tone('#ffffff');
      g.fillRect(x - 4 * u, h * 0.5 - 2 * u, 8 * u, 4 * u);
    }
  } else if (h > 60) {
    const z = 7 * u;
    g.fillStyle = tone('#8fd4ff');
    poly(g, [[w / 2, h - 3 - z], [w / 2 + z, h - 3], [w / 2, h - 3 + z], [w / 2 - z, h - 3]]);
    g.fill();
    g.strokeStyle = tone('#ffffff');
    g.lineWidth = 1.5;
    g.stroke();
  }
}

/** The light in her parts: neon brackets fire outward, straps and ropes step round, pearls chase like bulbs... */
function live(g: G, s: Shape, f: FrameSpec, on: boolean, p: Pulse): void {
  const { levels, kick } = p;
  const u = partScale(s.h);
  const beat = p.still ? 0 : p.beat;
  const base = g.globalAlpha;
  const glow = base * (on ? 1 : 0.5);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = g.lineCap = 'round';
  if (f.who === 'neon') {
    for (let i = 0; i < (on ? 3 : 1); i++) {
      g.globalAlpha = glow * max(0.12, 1 - wrap(beat - i / 3, 1) * 1.6);
      for (const right of [false, true]) {
        g.strokeStyle = right ? f.color2 : f.color;
        g.lineWidth = 6 * u;
        bracket(g, s, right, (6 + i * 6) * u, u);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2 * u;
        g.stroke();
      }
    }
  } else if (f.who === 'ginger' || f.who === 'cadence') {
    const strap = f.who === 'ginger';
    const dash = (strap ? 25 : 16) * u;
    const edge = s.grow((strap ? 4 : 4.5) * u);
    g.lineCap = 'butt';
    g.setLineDash([dash * 0.6, dash * 3.4]);
    g.lineDashOffset = -floor(beat * 4) * dash;
    g.strokeStyle = strap ? '#2a9bff' : '#ff2d7e';
    g.lineWidth = 9 * u;
    g.globalAlpha = glow * 0.5;
    g.stroke(edge);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3.2 * u;
    g.globalAlpha = glow;
    g.stroke(edge);
    g.setLineDash([]);
    if (!strap) {
      // The spiral from her glasses turns with the song.
      // Wide song rows carry it near the right end, clear of the title.
      const [x, y] = s.at(s.top + (s.w > s.h * 4 ? s.w * 0.4 : 0));
      const r = min(10 * u, s.h * 0.17);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = base;
      ball(g, x, y + 2, r, on ? '#f6f3ff' : '#9d98ab');
      g.strokeStyle = on ? mix('#c8102e', '#ff2d7e', kick) : '#15101c';
      g.lineWidth = 1.7 * u;
      spiral(g, x, y + 2, r * 0.9, (-beat * PI) / 2);
    }
  } else if (f.who === 'cherry') {
    const n = pearls(s, u);
    for (let i = 0; i < n; i++) {
      const v = levels[floor(abs((i / n) * 2 - 1) * (BANDS - 0.01))];
      const level = max(wrap(i - floor(beat * 4), 6) === 0 ? 0.9 : 0, v * v * 0.8);
      if (level < 0.12) continue;
      const q = s.at(s.top + (s.len * (i + 0.5)) / n);
      const z = (i % 2 ? 6 : 8.5) * u;
      g.globalAlpha = glow * level;
      for (const [r, color] of [[z, `${f.color}88`], [z * 0.42, '#ffffff']] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(q[0] + q[2] * 1.5, q[1] + q[3] * 1.5, r, 0, TAU);
        g.fill();
      }
    }
  } else if (f.who === 'sage') {
    for (const right of [false, true]) {
      for (const i of [-1, 0, 1]) {
        const v = levels[6 + i * 2];
        const twitch = p.still ? 0 : sin(beat * TAU + i) * 2 * v;
        g.globalAlpha = glow * (0.15 + 0.85 * v);
        g.strokeStyle = '#ff7ab8';
        g.lineWidth = 4.5 * u;
        whisker(g, s, right, i, u, 8 * v, twitch);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.4 * u;
        whisker(g, s, right, i, u, 8 * v, twitch);
      }
    }
    g.globalAlpha = glow * (0.2 + 0.8 * kick);
    g.fillStyle = '#ff7ab8';
    ears(g, s);
  } else {
    const spikes = Array.from({ length: STEPS + 1 }, () => new Path2D());
    eachSpike(s, u, ([x, y, nx, ny], length, i) => {
      const v = levels[(i * 5) % BANDS];
      const l = length + 7 * v * v * u;
      const path = spikes[stepOf(v * v)];
      path.moveTo(x, y);
      path.lineTo(x + nx * l, y + ny * l);
    });
    for (const [width, color] of [[5, f.color], [1.8, '#ffffff']] as const) {
      g.strokeStyle = color;
      g.lineWidth = width * u;
      for (let i = 1; i <= STEPS; i++) {
        g.globalAlpha = (glow * i) / STEPS;
        g.stroke(spikes[i]);
      }
    }
  }
  g.restore();
}

// ---- a finished frame, painted once and reused -----------------------------------------------

const PAD = 34;
const plates = new Map<string, HTMLCanvasElement>();
/** Frame sizes changed, so the painted ones are no use. */
export function forgetPlates(): void {
  plates.clear();
}

const rimWidth = (h: number, on: boolean): number => (h < 72 ? (on ? 5 : 3.4) : on ? 9 : 6);
/** The classic note style is a plain rounded box, so her ears and brackets have nowhere to sit. */
const hasParts = (f: FrameSpec, style: NoteStyle, look: LookId): boolean => !hasKit(look) && f.kind !== 'small' && (style !== 'classic' || (f.who !== 'neon' && f.who !== 'sage'));

function plate(f: FrameSpec, s: Shape, on: boolean, p: Pulse): HTMLCanvasElement {
  const key = [f.who, f.kind, f.color, f.lanes.join(''), s.w, s.h, on, p.dpr, p.style, p.look].join();
  const known = plates.get(key);
  if (known) return known;
  if (plates.size > 90) plates.clear();
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((s.w + PAD * 2) * p.dpr);
  canvas.height = Math.ceil((s.h + PAD * 2) * p.dpr);
  plates.set(key, canvas);
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.scale(p.dpr, p.dpr);
  g.translate(PAD, PAD);
  const { w, h } = s;
  const c = f.color;
  const r = rimWidth(h, on);
  const u = partScale(h);
  const parts = hasParts(f, p.style, p.look);
  if (on) {
    g.save();
    g.shadowColor = c;
    g.shadowBlur = 20 * p.dpr;
    g.fillStyle = c;
    g.globalAlpha = 0.8;
    g.fill(s.grow(0));
    g.restore();
  }
  if (hasKit(p.look)) {
    paintKit(g, p.look, { w, h, edge: (by) => s.grow(by), color: c, lanes: f.lanes, kind: f.kind, on });
    if (f.kind === 'song' || f.kind === 'cast') sticker(g, p.look, w - 3, 4, h > 90 ? 11 : 7, c);
    return canvas;
  }
  if (parts) partsUnder(g, s, f, u, on);
  g.fillStyle = '#0a0716';
  g.globalAlpha = 0.9;
  g.fill(s.grow(0));
  g.globalAlpha = 1;
  const body = f.kind === 'play' ? g.createLinearGradient(0, 0, w, 0) : g.createLinearGradient(0, 0, 0, h);
  if (f.kind === 'play') f.lanes.forEach((lane, i) => body.addColorStop(i / (f.lanes.length - 1), mix(lane, '#0a0716', 0.3)));
  else (on ? ['b0', '70', '30'] : ['40', '16', '30']).forEach((alpha, i) => body.addColorStop(i / 2, c + alpha));
  g.fillStyle = body;
  g.fill(s.grow(0));
  if (p.look === 'grid') lattice(g, s, f.kind === 'play' ? '#ffffff' : c, on);
  // Glass: a soft shine across the top half.
  g.save();
  g.clip(s.grow(0));
  const glass = g.createLinearGradient(0, 0, 0, h * 0.5);
  glass.addColorStop(0, on ? '#ffffff66' : '#ffffff26');
  glass.addColorStop(1, '#ffffff05');
  g.fillStyle = glass;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w, 0);
  g.lineTo(w, h * 0.34);
  g.quadraticCurveTo(w / 2, h * 0.6, 0, h * 0.34);
  g.fill();
  g.restore();
  if (p.look === 'grid') wires(g, s, r, c, on ? 0 : 0.25, f.kind === 'small' ? 0 : 8);
  else rim(g, s, r, METAL[f.who], on ? 0 : 0.3);
  // The neon tube inside the rim.
  const tube = s.grow(-r - 2.4);
  g.lineJoin = 'round';
  g.strokeStyle = c;
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = on ? 0.5 : 0.22;
  g.lineWidth = on ? 8 : 5;
  g.stroke(tube);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.lineWidth = on ? 2.8 : 1.8;
  g.stroke(tube);
  if (on) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.1;
    g.stroke(tube);
  }
  if (parts) partsOver(g, s, f, u, on, r);
  return canvas;
}

// ---- moving light ----------------------------------------------------------------------------

/**
 * A streak of light along the edge, brightest at its head. Returns where the head is.
 * Three strokes fading along a gradient, each shorter and wider: phones pay for every stroke.
 */
function streak(g: G, s: Shape, from: number, length: number, width: number, color: string, out: number, steps = 14): EdgePoint {
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const q = s.at(from + (length * i) / steps);
    return [q[0] + q[2] * out, q[1] + q[3] * out] as const;
  });
  const [tail, head] = [points[0], points[steps]];
  const fade = g.createLinearGradient(tail[0], tail[1], head[0], head[1]);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) fade.addColorStop(t, color + Math.round(t * t * 255).toString(16).padStart(2, '0'));
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  g.strokeStyle = fade;
  let start = 0;
  for (const [end, size] of [[0.45, 0.55], [0.75, 0.76], [1, 0.92]] as const) {
    const stop = Math.round(steps * end);
    g.lineWidth = width * size;
    g.beginPath();
    for (let i = start; i <= stop; i++) g.lineTo(points[i][0], points[i][1]);
    g.stroke();
    start = stop;
  }
  return s.at(from + length);
}

/** Level bars growing out of the edge: bass at the bottom, treble at the top. */
function edgeBars(g: G, s: Shape, levels: ArrayLike<number>, n: number, reach: number, out: number): void {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const v = levels[floor(abs((i / n) * 2 - 1) * (BANDS - 0.01))];
    const q = s.at(s.top + s.len * (i / n + 0.5));
    const l = out + 1 + reach * v * v;
    g.moveTo(q[0] + q[2] * out, q[1] + q[3] * out);
    g.lineTo(q[0] + q[2] * l, q[1] + q[3] * l);
  }
  g.stroke();
}

function portrait(g: G, s: Shape, f: FrameSpec, img: HTMLImageElement, on: boolean, p: Pulse): void {
  const { w, h } = s;
  const base = g.globalAlpha;
  const small = h < 90;
  const size = h < 58 ? h * 1.35 : small ? w * 0.92 : max(w * 0.82, h * 1.04);
  const lean = on ? (small ? 5 : h * 0.05) + (p.still ? 0 : p.kick * 3) : 0;
  const x = (w - size) / 2;
  const y = (small ? -h * 0.1 : h * 0.02) - lean;
  g.save();
  g.clip(s.grow(-rimWidth(h, on) - 1));
  g.globalAlpha = base * (on ? 1 : 0.8);
  g.drawImage(img, x, y, size, size);
  g.globalAlpha = base;
  const shade = g.createLinearGradient(0, h * 0.5, 0, h);
  shade.addColorStop(0, '#0a071600');
  shade.addColorStop(0.72, '#0a0716e8');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  if (hasKit(p.look)) paintCover(g, p.look, w, h);
  g.restore();
  if (!on) return;
  // The picked dancer leans out over the top of her frame.
  g.save();
  g.beginPath();
  g.rect(-30, -40, w + 60, 40 + h * (f.who === 'cherry' ? 0.3 : 0.36));
  g.clip();
  g.drawImage(img, x, y, size, size);
  g.restore();
}

/** Clears what is behind a frame, for frames whose metal is on the canvas below. */
export function cutFrame(g: G, style: NoteStyle, look: LookId, f: FrameSpec, x: number, y: number, w: number, h: number): void {
  g.save();
  g.translate(x, y);
  g.globalAlpha = 0.95;
  g.globalCompositeOperation = 'destination-out';
  g.fill(frameShape(style, f.who, w, h, look, f.kind === 'cast').grow(1));
  g.restore();
}

/**
 * What to draw. A menu at rest paints 'still' once on its own canvas and only 'live' every frame;
 * 'live' covers frames that are neither picked nor touched.
 */
export type Part = 'all' | 'still' | 'live';

export function drawFrame(g: G, f: FrameSpec, x: number, y: number, w: number, h: number, look: FrameLook, p: Pulse, part: Part = 'all'): void {
  if (part === 'live' && f.kind === 'small') return;
  const s = frameShape(p.style, f.who, ...(look.rest ?? [w, h]), p.look, f.kind === 'cast');
  const { on } = look;
  const base = g.globalAlpha;
  const parts = hasParts(f, p.style, p.look);
  const tall = s.h > 90;
  g.save();
  g.translate(x, y);
  g.scale(w / s.w, h / s.h);
  if (on && !p.still) {
    // Rings leave the frame twice a beat.
    for (const offset of [0, 0.5]) {
      const u = wrap(p.beat + offset, 1);
      const grow = u * 0.16 * min(1, 90 / s.w + 0.35);
      g.save();
      g.translate(s.w / 2, s.h / 2);
      g.scale(1 + grow, 1 + grow * min(3, s.w / s.h));
      g.translate(-s.w / 2, -s.h / 2);
      g.globalAlpha = base * (1 - u) ** 2 * 0.7;
      g.strokeStyle = offset ? f.color2 : f.color;
      g.lineWidth = 2;
      g.stroke(s.grow(0));
      g.restore();
    }
  }
  if (part !== 'still' && f.kind !== 'small' && (on || f.kind === 'cast')) {
    g.strokeStyle = f.color;
    g.lineCap = 'butt';
    g.lineWidth = tall ? 4 : 2.6;
    g.globalAlpha = base * (on ? 0.95 : 0.4);
    edgeBars(g, s, p.levels, floor(s.len / (tall ? 8 : 5.4)), on ? (tall ? 26 : 15) : 9, parts && (f.who === 'cadence' || f.who === 'ginger') ? 6 : 0);
  }
  g.globalAlpha = base;
  if (part !== 'live') g.drawImage(plate(f, s, on, p), -PAD, -PAD, s.w + PAD * 2, s.h + PAD * 2);
  if (parts && part !== 'still') live(g, s, f, on, p);
  if (look.lit > 0 && !on) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = base * 0.3 * look.lit;
    g.fillStyle = f.color;
    g.fill(s.grow(0));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = base;
  }
  if (on && !p.still) {
    const r = rimWidth(s.h, true);
    g.globalCompositeOperation = 'lighter';
    streak(g, s, (p.beat * s.len) / 4, min(90, s.len * 0.16), r * 0.8, '#ffffff', -r / 2);
    for (const offset of [0, 0.5]) {
      const head = streak(g, s, s.len * (offset + 1) - (p.beat * s.len) / 3, -s.len * 0.2, 4.5, offset ? f.color2 : f.color, 3);
      star(g, head[0], head[1], 9 + 7 * p.kick);
    }
    g.globalCompositeOperation = 'source-over';
  }
  if (part !== 'live' && look.bust && look.bust.complete && look.bust.naturalWidth > 1) portrait(g, s, f, look.bust, on, p);
  if (on) {
    for (const [i, part] of [0.12, 0.62].entries()) {
      const q = s.at(s.top + s.len * part);
      const flash = p.still ? 0.7 : 0.35 + (floor(p.beat) % 2 === i ? p.kick * 1.1 : 0);
      star(g, q[0], q[1], (tall ? 13 : 8) * flash);
    }
  }
  g.restore();
}

/** A live wire with sparks running down it. */
export function drawWire(g: G, points: ReadonlyArray<readonly [number, number]>, color: string, p: Pulse): void {
  const lengths = points.map((q, i) => (i ? hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) : 0));
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total < 6) return;
  const base = g.globalAlpha;
  g.save();
  g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  for (const [width, alpha, tone] of [[9, 0.2 + 0.3 * p.kick, color], [3, 0.9, color], [1, 1, '#ffffff']] as const) {
    g.lineWidth = width;
    g.globalAlpha = base * alpha;
    g.strokeStyle = tone;
    g.stroke();
  }
  for (const offset of [0, 0.5]) {
    let d = wrap((p.still ? 0.3 : p.beat / 2) + offset, 1) * total;
    let i = 1;
    while (i < points.length - 1 && d > lengths[i]) d -= lengths[i++];
    const t = min(1, d / (lengths[i] || 1));
    const [a, b] = [points[i - 1], points[i]];
    star(g, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 13);
  }
  g.restore();
}

// ---- the stage border ------------------------------------------------------------------------

const EDGE = 30;
/** Two, because local versus has one for each player. */
const bezels = new Map<string, { bezel: HTMLCanvasElement; bezelShape: Shape }>();

export function drawBezel(g: G, x: number, y: number, w: number, h: number, who: CharacterId, c: string, c2: string, p: Pulse, part: Part = 'all'): void {
  const metal = METAL[who];
  const kit = hasKit(p.look) ? p.look : null;
  const key = [who, c, w, h, p.dpr, p.look].join();
  let known = bezels.get(key);
  if (!known) {
    const k = 26;
    const bezelShape = kit ? boxShape(w, h, cornerOf(kit, 'stage', w, h)) : shapeFrom([[k, 0], [w - k, 0], [w, k], [w, h - k], [w - k, h], [k, h], [0, h - k], [0, k]], w, h);
    const bezel = document.createElement('canvas');
    bezel.width = Math.ceil((w + EDGE * 2) * p.dpr);
    bezel.height = Math.ceil((h + EDGE * 2) * p.dpr);
    const b = bezel.getContext('2d');
    if (!b) return;
    b.scale(p.dpr, p.dpr);
    b.translate(EDGE, EDGE);
    b.lineJoin = 'round';
    b.save();
    b.shadowColor = c;
    b.shadowBlur = 22 * p.dpr;
    b.strokeStyle = c;
    b.lineWidth = 2;
    b.stroke(bezelShape.grow(0));
    b.restore();
    if (kit) paintBorder(b, kit, w, h, (by) => bezelShape.grow(by), c);
    else {
      if (p.look === 'grid') wires(b, bezelShape, 7, c, 0, 0);
      else rim(b, bezelShape, 7, metal, 0);
      b.globalCompositeOperation = 'lighter';
      b.strokeStyle = c;
      b.globalAlpha = 0.5;
      b.lineWidth = 8;
      b.stroke(bezelShape.grow(-10));
      b.globalAlpha = 1;
      b.lineWidth = 2;
      b.stroke(bezelShape.grow(-10));
      b.globalCompositeOperation = 'source-over';
    }
    for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]] as const) {
      if (kit) {
        sticker(b, kit, cx + sx * 9, cy + sy * 9, 11, sx === sy ? c : c2);
        continue;
      }
      b.save();
      b.translate(cx, cy);
      b.scale(sx, sy);
      if (p.look === 'grid') {
        b.strokeStyle = c;
        b.lineWidth = 1.6;
        for (const z of [9, 15]) b.strokeRect(13 - z / 2, 13 - z / 2, z, z);
        b.restore();
        continue;
      }
      poly(b, [[26, -5], [58, -5], [50, 5], [30, 5], [5, 30], [5, 50], [-5, 58], [-5, 26]]);
      b.fillStyle = metal[2];
      b.fill();
      b.strokeStyle = metal[1];
      b.lineWidth = 2;
      b.stroke();
      ball(b, 42, 0, 3.2, metal[1]);
      ball(b, 0, 42, 3.2, metal[1]);
      b.restore();
    }
    known = { bezel, bezelShape };
    if (bezels.size > 1) bezels.delete(bezels.keys().next().value!);
    bezels.set(key, known);
  }
  const { bezel, bezelShape: s } = known;
  const base = g.globalAlpha;
  if (part !== 'live') g.drawImage(bezel, x - EDGE, y - EDGE, w + EDGE * 2, h + EDGE * 2);
  if (part === 'still') return;
  g.save();
  g.translate(x, y);
  const n = floor(s.len / 26);
  for (let i = 0; i < n; i++) {
    const q = s.at((i * s.len) / n);
    g.globalAlpha = base * (p.still ? 0.6 : 0.2 + 0.8 * max(0, 1 - wrap(i / 6 - p.beat, 4) * 0.6));
    g.fillStyle = i % 2 ? c2 : '#ffffff';
    g.beginPath();
    g.arc(q[0] - q[2] * 3.5, q[1] - q[3] * 3.5, 2.2, 0, TAU);
    g.fill();
  }
  g.globalAlpha = base;
  const bass = (p.levels[0] + p.levels[1]) / 2;
  for (const tone of [c, c2, '#ffffff22']) {
    g.fillStyle = tone;
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      if (tone !== (abs(i - 5.5) / 6 < bass ? (i % 2 ? c : c2) : '#ffffff22')) continue;
      for (const x of [1.5, w - 5.5]) g.rect(x, h * 0.5 + (i - 5.5) * 9, 4, 6);
    }
    g.fill();
  }
  if (!p.still) {
    g.globalCompositeOperation = 'lighter';
    streak(g, s, (p.beat * s.len) / 8, 220, 5, c, -3.5, 18);
    streak(g, s, (p.beat * s.len) / 8 + s.len / 2, 220, 5, c2, -3.5, 18);
  }
  g.restore();
}

// ---- behind the dancer -------------------------------------------------------------------------

/** A round equalizer and two turning rings. x, y is her middle. */
export function drawHalo(g: G, x: number, y: number, r: number, c: string, c2: string, p: Pulse): void {
  const beat = p.still ? 0 : p.beat;
  const base = g.globalAlpha;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'butt';
  g.lineWidth = max(2, r * 0.035);
  g.globalAlpha = base * 0.8;
  for (const [start, color] of [[0, c], [1, c2]] as const) {
    g.strokeStyle = color;
    g.beginPath();
    for (let i = start; i < 72; i += 2) {
      const v = p.levels[floor(abs((i / 72) * 2 - 1) * (BANDS - 0.01))];
      const a = (i / 72) * TAU + PI / 2;
      const inner = r * 1.02;
      const outer = inner + 3 + r * 0.34 * v * v;
      g.moveTo(x + cos(a) * inner, y + sin(a) * inner);
      g.lineTo(x + cos(a) * outer, y + sin(a) * outer);
    }
    g.stroke();
  }
  g.globalAlpha = base;
  g.translate(x, y);
  g.rotate((beat * TAU) / 40);
  const t = g.getTransform();
  const sprite = rings(Math.round(r), c, c2, hypot(t.a, t.b));
  if (sprite) {
    const half = r * 1.42 + (6 * r) / Math.round(r);
    g.drawImage(sprite, -half, -half, half * 2, half * 2);
  }
  g.restore();
}

let ringKey = '';
let ringSprite: HTMLCanvasElement | null = null;
/** The three rings turn as one, so they are painted once: long dashed curves are slow to draw. */
function rings(r: number, c: string, c2: string, scale: number): HTMLCanvasElement | null {
  const key = [r, c, c2, scale.toFixed(2)].join();
  if (key === ringKey && ringSprite) return ringSprite;
  if (r < 1) return null;
  const canvas = (ringSprite ||= document.createElement('canvas'));
  const half = r * 1.42 + 6;
  canvas.width = canvas.height = Math.ceil(half * 2 * scale);
  const g = canvas.getContext('2d');
  if (!g) return null;
  ringKey = key;
  g.scale(canvas.width / (half * 2), canvas.width / (half * 2));
  g.translate(half, half);
  const ring = (radius: number, width: number, color: string, dash: number[]): void => {
    g.setLineDash(dash);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.arc(0, 0, radius, 0, TAU);
    g.stroke();
  };
  g.globalAlpha = 0.7;
  ring(r * 0.99, 1.5, '#ffffff', []);
  g.globalAlpha = 1;
  ring(r * 0.9, 5, c2, [r * 0.2, r * 0.09]);
  ring(r * 1.42, 2.5, c, [r * 0.5, r * 0.16, 6, r * 0.16]);
  return canvas;
}
