/**
 * What stands behind the dancer in the four Y2K looks, and beside the stage on every screen that has sides:
 * a burning disc, a music visualizer, a lava lamp on a lit circuit board, and a tunnel of light.
 * Big shapes are painted once (or small) and stamped, so a frame costs a few pictures and a few lines.
 */
import { LEVELS, song, streakStep } from './song';

type G = CanvasRenderingContext2D;
export type WorldId = 'disc' | 'player' | 'flip' | 'chrome';
/** A dancer's note color, second color and the dark of her stage. */
export type Tones = readonly [string, string, string];

const { PI, abs, ceil, cos, floor, max, min, sin } = Math;
const TAU = PI * 2;

const DEEP: Record<string, string> = { '#2ee9ff': '#4b22c9', '#ff9a2e': '#c44a08', '#ff3d6e': '#a80a36', '#38f2a8': '#12795a', '#ff2d7e': '#6d1450', '#9fe0ff': '#1d5b95' };
export function tonesOf(c1: string, c2: string): Tones {
  if (!DEEP[c1] && DEEP[c2]) return [c2, c1, DEEP[c2]!]; // the menu swaps them on its right side
  return [c1, c2, DEEP[c1] ?? blend(c1, '#0a0716', 0.6)];
}

const mixes = new Map<string, string>();
/** Like mix() of the menu frames, but remembers its answers: a frame asks for the same few. */
function blend(a: string, b: string, t: number): string {
  const key = a + b + t;
  let out = mixes.get(key);
  if (!out) {
    if (mixes.size > 600) mixes.clear();
    const part = (c: string, i: number): number => parseInt(c.slice(i, i + 2), 16);
    out = `#${[1, 3, 5].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
    mixes.set(key, out);
  }
  return out;
}
const fade = (c: string, a: number): string => c + Math.round(max(0, min(1, a)) * 255).toString(16).padStart(2, '0');
const rnd = (n: number): number => {
  const v = sin(n * 127.1 + 311.7) * 43758.5453;
  return v - floor(v);
};
type Stop = readonly [number, string];
function lin(g: G, x0: number, y0: number, x1: number, y1: number, ...stops: Stop[]): CanvasGradient {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  for (const [at, c] of stops) q.addColorStop(at, c);
  return q;
}
function rad(g: G, x: number, y: number, r: number, ...stops: Stop[]): CanvasGradient {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, c] of stops) q.addColorStop(at, c);
  return q;
}
function sheet(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = max(2, ceil(w));
  c.height = max(2, ceil(h));
  return [c, c.getContext('2d')!];
}
/** Painted once and kept; the oldest goes when there are too many. */
const kept = new Map<string, HTMLCanvasElement>();
function once(key: string, w: number, h: number, paint: (g: G) => void): HTMLCanvasElement {
  let c = kept.get(key);
  if (!c) {
    const [canvas, g] = sheet(w, h);
    paint(g);
    if (kept.size > 26) kept.delete(kept.keys().next().value!);
    kept.set(key, (c = canvas));
  }
  return c;
}

/** One moment of a look. `miss` is the seconds since the last one. */
export interface Moment {
  t: number;
  dt: number;
  beat: number;
  pulse: number;
  still: boolean;
  step: number;
  combo: number;
  miss: number;
}

/** A single dip after a miss: never a flicker. */
const dip = (m: Moment): number => (m.still || m.miss > 0.7 ? 0 : sin(PI * min(1, m.miss / 0.7)) ** 0.6);

// ---- Disc ----------------------------------------------------------------------------------------

const DISC = 720;
const RAINBOW = ['#ff4d8d', '#ffb84d', '#f6ff6b', '#5dffb0', '#4dc8ff', '#a06bff'];

/** Silver, grooves and the light that bends into a rainbow. Browsers without conic gradients get plain silver. */
export function discPlate(): HTMLCanvasElement {
  return once('disc', DISC, DISC, (g) => {
    const c = DISC / 2;
    const R = c - 1;
    g.beginPath();
    g.arc(c, c, R, 0, TAU);
    g.arc(c, c, R * 0.085, 0, TAU, true);
    g.clip();
    g.fillStyle = rad(g, c, c, R, [0, '#646b80'], [0.2, '#9aa2b8'], [0.23, '#3b4054'], [0.6, '#2a2e40'], [0.985, '#4a5068'], [1, '#d6dcec']);
    g.fillRect(0, 0, DISC, DISC);
    if (typeof g.createConicGradient === 'function') {
      g.globalCompositeOperation = 'screen';
      for (const [turn, a] of [[-0.6, 0.6], [0.5, 0.24]] as const) {
        const q = g.createConicGradient(turn, c, c);
        for (const o of [0, 0.5]) {
          q.addColorStop(o, '#c9d0e000');
          RAINBOW.forEach((tone, i) => q.addColorStop(o + 0.05 + i * 0.035, fade(tone, a)));
          q.addColorStop(o + 0.27, '#c9d0e000');
          q.addColorStop(o + 0.36, `rgba(255,255,255,${a * 0.5})`);
          q.addColorStop(o + 0.44, '#c9d0e000');
        }
        q.addColorStop(1, '#c9d0e000');
        g.fillStyle = q;
        g.fillRect(0, 0, DISC, DISC);
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.strokeStyle = '#ffffff16';
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.arc(c, c, R * (0.27 + i * 0.045), 0, TAU);
      g.stroke();
    }
  });
}

const HUB = 152;
/** The clear hub. It is the same all the way round, so it never has to turn. */
function discHub(): HTMLCanvasElement {
  return once('hub', HUB, HUB, (g) => {
    const c = DISC / 2;
    g.translate(HUB / 2, HUB / 2);
    g.beginPath();
    g.arc(0, 0, c * 0.2, 0, TAU);
    g.arc(0, 0, c * 0.085, 0, TAU, true);
    g.fillStyle = '#dfe5f455';
    g.fill();
    g.strokeStyle = '#ffffff88';
    g.lineWidth = 3;
    g.stroke();
  });
}

/** x and y are its middle. The light stays put and sways a little; only the label turns, as on a real disc. */
function drawDisc(g: G, x: number, y: number, R: number, m: Moment, c: Tones, burn: number): void {
  const base = g.globalAlpha;
  const skip = !m.still && m.miss < 0.6 ? floor(m.miss * 7) * -0.5 : 0;
  g.save();
  g.translate(x, y);
  g.save();
  g.rotate(m.still ? 0 : sin(m.t * 0.5) * 0.3 + song.bass * 0.22);
  g.drawImage(discPlate(), -R, -R, R * 2, R * 2);
  g.restore();
  const hub = (R * HUB) / DISC;
  g.drawImage(discHub(), -hub, -hub, hub * 2, hub * 2);
  // The pen marks on the label side are what shows the disc turning.
  g.save();
  g.rotate((m.still ? 0 : m.t * 1.4) + skip);
  g.fillStyle = '#dfe5f43c';
  const mark = R / DISC;
  for (let i = 0; i < 24; i++) {
    g.rotate(TAU / 24);
    g.fillRect(-3 * mark, -R * 0.985, 6 * mark, R * (i % 6 ? 0.03 : 0.06));
  }
  g.restore();
  if (burn > 0.01) {
    const r0 = R * 0.26;
    const r1 = r0 + (R * 0.95 - r0) * burn;
    g.globalAlpha = base * (0.15 + m.pulse * 0.07);
    g.fillStyle = c[0];
    g.beginPath();
    g.arc(0, 0, r1, 0, TAU);
    g.arc(0, 0, r0, 0, TAU, true);
    g.fill();
    for (const [w, a, tone] of [[12, 0.2, c[0]], [5, 0.55, c[0]], [2, 1, '#ffffff']] as const) {
      g.globalAlpha = base * a;
      g.lineWidth = w;
      g.strokeStyle = tone;
      g.beginPath();
      g.arc(0, 0, r1, 0, TAU);
      g.stroke();
    }
    const turn = m.still ? -PI / 2 : m.t * 5;
    for (const [r, a, tone] of [[24, 0.25, c[1]], [11, 0.6, c[1]], [4, 1, '#ffffff']] as const) {
      g.globalAlpha = base * a;
      g.fillStyle = tone;
      g.beginPath();
      g.arc(cos(turn) * r1, sin(turn) * r1, r, 0, TAU);
      g.fill();
    }
  }
  if (m.miss < 1) {
    g.globalAlpha = base * (1 - m.miss);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-R * 0.8, -R * 0.5);
    g.quadraticCurveTo(0, -R * 0.15, R * 0.85, R * 0.3);
    g.stroke();
  }
  g.restore();
}

// ---- PC player -----------------------------------------------------------------------------------

const VIZ = 200;
/** The visualizer: the last frame, zoomed and turned back into itself, with a fresh trace of the song on top. */
class Visualizer {
  private now: [HTMLCanvasElement, G] | null = null;
  private last: [HTMLCanvasElement, G] | null = null;
  private owed = 1;

  draw(g: G, w: number, h: number, m: Moment, c: Tones): void {
    const vh = max(120, min(480, floor((VIZ * h) / w)));
    if (!this.now || !this.last || this.now[0].height !== vh) {
      this.now = sheet(VIZ, vh);
      this.last = sheet(VIZ, vh);
      this.owed = 1;
    }
    // Thirty new traces a second on every screen. One per drawn frame piled up to white on fast ones and hid the notes.
    this.owed += m.dt * 30;
    if (this.owed >= 1 || m.still) {
      this.trace(vh, m, c, min(4, max(0.6, this.owed * 2)));
      this.owed = 0;
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(this.now[0], 0, 0, w, h);
  }

  private trace(vh: number, m: Moment, c: Tones, frames: number): void {
    if (!this.now || !this.last) return;
    const [canvas, x] = this.now;
    const [old, y] = this.last;
    const { step } = m;
    const cy = vh * 0.4;
    y.globalCompositeOperation = 'copy';
    y.drawImage(canvas, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.fillStyle = '#080416';
    x.fillRect(0, 0, VIZ, vh);
    const zoom = m.still ? 1 : 1 + (0.035 + song.bass * 0.05) * frames;
    x.translate(VIZ / 2, cy);
    x.scale(zoom, zoom);
    x.rotate(m.still ? 0 : sin(m.t * 0.35) * 0.03 * (1 + step * 0.5) * frames);
    x.globalAlpha = 0.945 ** frames;
    x.drawImage(old, -VIZ / 2, -cy);
    x.setTransform(1, 0, 0, 1, VIZ / 2, cy);
    // A miss freezes the program: the picture keeps smearing, with nothing new on top.
    if (m.still || m.miss > 0.5) {
      const arms = [1, 3, 5, 6][step]!;
      const R = 26 + song.bass * 34;
      const colors = [c[0], c[1], '#fff27a', c[0]];
      x.globalAlpha = 0.9;
      x.lineWidth = 1.6 + m.pulse * 2;
      for (let q = 0; q < (step > 1 ? 2 : 1); q++) {
        x.strokeStyle = colors[(floor(m.beat / 4) + q) % 4]!;
        x.beginPath();
        for (let i = 0; i <= 96; i++) {
          const a = (i / 96) * TAU;
          const b = song.levels[floor(abs(((i / 96) * 24) % 24 - 12)) % LEVELS]!;
          const r = R * (1 + q * 0.7) + b * 34 * sin(a * (arms + 2) + m.t * 3) * (q ? -1 : 1);
          x.lineTo(cos(a + m.t * 0.4) * r, sin(a + m.t * 0.4) * r);
        }
        x.stroke();
      }
      if (step) {
        for (let i = 0; i < arms * 2; i++) {
          const a = (i / arms / 2) * TAU - m.t * 0.7;
          const r = 60 + song.mid * 40;
          x.fillStyle = colors[i % 3]!;
          x.beginPath();
          x.arc(cos(a) * r, sin(a) * r, 1.5 + song.high * 4, 0, TAU);
          x.fill();
        }
      }
    }
  }
}

// ---- Candy phone ---------------------------------------------------------------------------------

function wax(tone: string): HTMLCanvasElement {
  return once(`wax${tone}`, 160, 160, (g) => {
    const q = g.createRadialGradient(56, 48, 4, 80, 80, 80);
    q.addColorStop(0, '#ffffffe0');
    q.addColorStop(0.25, fade(blend(tone, '#ffffff', 0.25), 0.85));
    q.addColorStop(1, fade(tone, 0.62));
    g.fillStyle = q;
    g.beginPath();
    g.arc(80, 80, 79, 0, TAU);
    g.fill();
  });
}

function drawLava(g: G, w: number, h: number, m: Moment, c: Tones): void {
  const t = m.still ? 3 : m.t;
  const tones = [c[0], c[1], blend(c[0], '#ffffff', 0.4)];
  for (let i = 0; i < 11; i++) {
    const r = min(w, h) * (0.07 + rnd(i) * 0.11) * (1 + song.levels[i]! * 0.45) * (1 + m.step * 0.06);
    const up = (t * (0.035 + rnd(i + 5) * 0.05) + rnd(i + 40)) % 1;
    const x = w * (0.06 + rnd(i + 70) * 0.88) + sin(t * 0.7 + i) * 18;
    const y = h * (1.08 - up * 1.2);
    const tall = r * (1.12 + sin(t * 1.6 + i) * 0.16);
    g.drawImage(wax(tones[i % 3]!), x - r, y - tall, r * 2, tall * 2);
  }
  const dark = dip(m);
  if (dark > 0.01) {
    g.fillStyle = `rgba(10,4,24,${0.5 * dark})`;
    g.fillRect(0, 0, w, h);
  }
}

interface Circuit {
  key: string;
  plate: HTMLCanvasElement;
  traces: [number, number][][];
}
/** Two at most in use: in versus each side has its own dancer's colors. */
const circuits: Circuit[] = [];
/** The insides of a see-through phone: a circuit board that covers the whole window, under pink plastic. */
function circuitFor(W: number, H: number, c: Tones): Circuit {
  const key = `${W}x${H}${c.join('')}`;
  const known = circuits.find((one) => one.key === key);
  if (known) return known;
  const [plate, g] = sheet(W, H);
  const [a, , d] = plastic(c);
  const S = 26;
  g.fillStyle = lin(g, 0, 0, W, H, [0, blend(d, '#04261f', 0.45)], [1, d]);
  g.fillRect(0, 0, W, H);
  g.lineCap = g.lineJoin = 'round';
  const traces: [number, number][][] = [];
  const count = min(90, ceil((W * H) / 14000));
  for (let i = 0; i < count; i++) {
    let x = floor((rnd(i) * W) / S) * S + 13;
    let y = floor((rnd(i + 99) * H) / S) * S + 13;
    const line: [number, number][] = [[x, y]];
    for (let k = 0; k < 3; k++) {
      const n = (2 + floor(rnd(i * 9 + k) * 5)) * S * (rnd(i * 3 + k) > 0.5 ? 1 : -1);
      if (k % 2) y += n;
      else x += n;
      line.push([x, y]);
    }
    traces.push(line);
    g.strokeStyle = fade(blend(a, '#ffffff', 0.35), 0.5);
    g.lineWidth = 3;
    g.beginPath();
    for (const q of line) g.lineTo(q[0], q[1]);
    g.stroke();
    for (const [px, py] of [line[0]!, line[3]!]) {
      for (const [r, tone] of [[5, '#e9c46a'], [2, d]] as const) {
        g.fillStyle = tone;
        g.beginPath();
        g.arc(px, py, r, 0, TAU);
        g.fill();
      }
    }
  }
  const made = { key, plate, traces };
  if (circuits.length > 2) circuits.shift();
  circuits.push(made);
  return made;
}

/** The two pinks of the shell and the dark inside it, leaning a little toward the dancer's own colors. */
const plastic = (c: Tones): Tones => [blend('#ff5fa8', c[0], 0.16), blend('#e0438c', c[1], 0.3), blend('#4a0f38', c[2], 0.3)];

function drawCircuit(g: G, W: number, H: number, m: Moment, c: Tones, x0: number, x1: number): void {
  const { plate, traces } = circuitFor(W, H, c);
  const base = g.globalAlpha;
  g.drawImage(plate, 0, 0, W, H);
  const lit = traces.length * [0.2, 0.45, 0.75, 1][m.step]!;
  const on = 1 - dip(m);
  const tones = [c[0], c[1], '#ffe56a'];
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#ffffff';
  for (let i = 0; i < lit; i++) {
    const line = traces[i]!;
    if (line.every(([x]) => x < x0 || x > x1)) continue;
    const power = (0.25 + song.levels[i % LEVELS]! * 0.6) * on;
    g.strokeStyle = tones[i % 3]!;
    g.beginPath();
    for (const q of line) g.lineTo(q[0], q[1]);
    g.lineWidth = 8;
    g.globalAlpha = base * power * 0.25;
    g.stroke();
    g.lineWidth = 3;
    g.globalAlpha = base * power;
    g.stroke();
    if (m.still) continue;
    const u = ((m.beat * 0.5 + rnd(i)) % 1) * 3;
    const k = min(2, floor(u));
    const [A, B] = [line[k]!, line[k + 1]!];
    g.globalAlpha = base * on;
    g.beginPath();
    g.arc(A[0] + (B[0] - A[0]) * (u - k), A[1] + (B[1] - A[1]) * (u - k), 3.2, 0, TAU);
    g.fill();
  }
  g.globalAlpha = base;
  const [a, b] = plastic(c);
  g.fillStyle = lin(g, 0, 0, W, H, [0, fade(a, 0.3)], [0.5, fade(b, 0.26)], [1, fade(a, 0.34)]);
  g.fillRect(x0, 0, x1 - x0, H);
}

// ---- Chrome video --------------------------------------------------------------------------------

/** Rounded rings of light rushing past the camera, painted small and stretched: it is all soft edges. */
class Tunnel {
  private made: [HTMLCanvasElement, G] | null = null;
  private way = 0;

  paint(w: number, h: number, cx: number, cy: number, reach: readonly [number, number], m: Moment, c: Tones, sharp: number): HTMLCanvasElement {
    const [pw, ph] = [ceil(w * sharp), ceil(h * sharp)];
    if (!this.made || this.made[0].width !== pw || this.made[0].height !== ph) this.made = sheet(pw, ph);
    else if (m.dt === 0) return this.made[0]; // the other side of the same frame
    const [canvas, g] = this.made;
    if (!m.still) this.way += m.dt * (0.55 + m.step * 0.16);
    const n = 15;
    const shift = this.way % 1;
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.fillStyle = lin(g, 0, 0, 0, h, [0, '#c4d2f0'], [0.5, blend(c[2], '#ffffff', 0.12)], [1, '#93a6d4']);
    g.fillRect(0, 0, w, h);
    for (let i = n; i--; ) {
      const z = (i + 1 - shift) / n;
      const s = 0.055 / (z * z * 0.92 + 0.012);
      const W = reach[0] * s;
      const H = reach[1] * s;
      if (s > 4.4) continue;
      const q = i + floor(this.way);
      const lit = song.levels[q % LEVELS]!;
      const tone = blend(q % 2 ? '#d6e0f8' : '#a5b7e0', c[2], floor(max(0, min(1, 0.95 - s * 0.5)) * 8) / 8 * 0.72);
      g.setTransform(sharp, 0, 0, sharp, cx * sharp, cy * sharp);
      if (!m.still) g.rotate(sin(m.t * 0.3 + z * 2) * 0.1);
      g.beginPath();
      g.roundRect(-W, -H, W * 2, H * 2, min(W, H) * 0.5);
      g.roundRect(-W * 0.86, -H * 0.86, W * 1.72, H * 1.72, min(W, H) * 0.45);
      g.fillStyle = tone;
      g.fill('evenodd');
      g.beginPath();
      g.roundRect(-W * 0.93, -H * 0.93, W * 1.86, H * 1.86, min(W, H) * 0.48);
      g.globalAlpha = 0.35 + lit * 0.65;
      g.strokeStyle = q % 2 ? c[0] : c[1];
      g.lineWidth = max(1, s * 7);
      g.stroke();
      g.globalAlpha = 0.3 + lit * 0.7;
      g.strokeStyle = '#ffffff';
      g.lineWidth = max(0.6, s * 2.4);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.fillStyle = rad(g, cx, cy, reach[1] * 1.2, [0, fade('#ffffff', 0.55 + m.pulse * 0.2)], [0.25, fade(c[0], 0.35)], [1, fade(c[0], 0)]);
    g.fillRect(0, 0, w, h);
    return canvas;
  }
}

// ---- the whole of one look's world ---------------------------------------------------------------

export class World {
  private burn = 0;
  private visualizer = new Visualizer();
  private tunnel = new Tunnel();

  constructor(readonly id: WorldId) {}

  /** What never moves, under everything else, or false when the moving picture covers the whole stage by itself. */
  floor(g: G, w: number, h: number, c: Tones): boolean {
    if (this.id === 'disc') g.fillStyle = lin(g, 0, 0, 0, h, [0, blend(c[2], '#05060d', 0.7)], [0.6, blend(c[2], '#05060d', 0.45)], [1, '#05060d']);
    else if (this.id === 'flip') g.fillStyle = lin(g, 0, 0, 0, h, [0, blend(c[1], c[2], 0.35)], [0.62, blend(c[0], c[2], 0.3)], [1, blend(c[2], '#0a0418', 0.4)]);
    else return false;
    g.fillRect(0, 0, w, h);
    return true;
  }

  /** Shade over the moving picture. `step` is the streak's. */
  shade(g: G, w: number, h: number, step: number): void {
    if (this.id !== 'player') return;
    // Longer streaks draw more, so they sit further back: the notes stay the brightest thing.
    g.fillStyle = `rgba(7, 3, 22, ${0.06 + step * 0.05})`;
    g.fillRect(0, 0, w, h);
    // Darker right behind the dancer, so she stays the clearest thing on it.
    g.fillStyle = rad(g, w / 2, h * 0.5, max(w, h) * 0.42, [0, '#070316a0'], [1, '#07031600']);
    g.fillRect(0, 0, w, h);
  }

  /** Behind the dancer, over the whole stage. */
  stage(g: G, w: number, h: number, m: Moment, c: Tones): void {
    g.save();
    if (this.id === 'disc') {
      this.settle(m);
      drawDisc(g, w / 2, h * 0.38, min(w * 0.53, h * 0.46), m, c, this.burn);
    } else if (this.id === 'player') this.visualizer.draw(g, w, h, m, c);
    else if (this.id === 'flip') drawLava(g, w, h, m, c);
    else {
      g.imageSmoothingEnabled = true;
      g.drawImage(this.tunnel.paint(w, h, w / 2, h * 0.36, [w * 0.66, h * 0.4], m, c, 0.6), 0, 0, w, h);
    }
    g.restore();
  }

  /** The same place seen beside the stage. The view is W by H; only x to x + w is wanted. */
  side(g: G, x: number, w: number, W: number, H: number, m: Moment, c: Tones): void {
    if (w < 1) return;
    g.save();
    g.beginPath();
    g.rect(x, 0, w, H);
    g.clip();
    const base = g.globalAlpha;
    if (this.id === 'disc') {
      g.fillStyle = lin(g, 0, 0, 0, H, [0, '#1b1f2e'], [1, '#07080f']);
      g.fillRect(x, 0, w, H);
      this.settle(m);
      g.globalAlpha = base * 0.62;
      drawDisc(g, W / 2, H * 0.46, W * 0.53, m, c, this.burn);
    } else if (this.id === 'player') {
      g.fillStyle = lin(g, 0, 0, W * 0.3, H, [0, blend(c[2], '#0a0822', 0.55)], [0.55, blend(c[2], c[1], 0.22)], [1, blend(c[0], '#1a1040', 0.6)]);
      g.fillRect(x, 0, w, H);
      const t = m.still ? 0 : m.t;
      for (let i = 0; i < 4; i++) {
        const y = H * (0.3 + i * 0.16);
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(W * 0.3, y - 190 + sin(t * 0.4 + i) * 40, W * 0.6, y + 210, W, y - 60 + i * 20);
        g.lineTo(W, y + 40 + i * 30);
        g.bezierCurveTo(W * 0.6, y + 300, W * 0.3, y - 110, 0, y + 90);
        g.globalAlpha = base * (0.15 + m.pulse * 0.05);
        g.fillStyle = i % 2 ? c[0] : c[1];
        g.fill();
      }
    } else if (this.id === 'flip') drawCircuit(g, W, H, m, c, x, x + w);
    else {
      g.imageSmoothingEnabled = true;
      const picture = this.tunnel.paint(W, H, W / 2, H * 0.4, [W * 0.5, H * 0.42], m, c, 0.35);
      g.drawImage(picture, 0, 0, W, H);
      g.fillStyle = lin(g, 0, 0, W, 0, [0, '#0a0f33d8'], [0.26, '#0a0f3388'], [0.5, '#0a0f3300'], [0.74, '#0a0f3388'], [1, '#0a0f33d8']);
      g.fillRect(x, 0, w, H);
    }
    g.restore();
  }

  /** The ring burns outward slowly and runs back fast. */
  private settle(m: Moment): void {
    const goal = min(1, m.combo / 110);
    this.burn += (goal - this.burn) * (m.still ? 1 : min(1, m.dt * (goal < this.burn ? 9 : 4)));
  }
}

const isWorld = (look: string): look is WorldId => look === 'disc' || look === 'player' || look === 'flip' || look === 'chrome';

/** The sides of every screen share one world, one clock and the shared streak. */
let beside: World | null = null;
let besideAt = 0;
let besideT = 0;
let besideDt = 0;
/** The last miss that broke the picture. Others close behind it do not. */
let brokeAt = -1e9;
/** Draws the look's own surroundings between x and x + w, or returns false for looks that have none. */
export function drawBeside(g: G, look: string, x: number, w: number, c1: string, c2: string, beat: number, still: boolean): boolean {
  if (!isWorld(look)) return false;
  if (beside?.id !== look) beside = new World(look);
  const now = performance.now();
  if (now - besideAt > 6) {
    besideDt = min(0.1, (now - besideAt) / 1000);
    besideT += besideDt;
    besideAt = now;
  } else besideDt = 0;
  song.tick(now, beat, still);
  const phase = ((beat % 1) + 1) % 1;
  if (song.missAt - brokeAt > 2400) brokeAt = song.missAt;
  const m: Moment = { t: besideT, dt: besideDt, beat: max(0, beat), pulse: still ? 0 : Math.exp(-phase * 7), still, step: streakStep(song.combo), combo: song.combo, miss: (now - brokeAt) / 1000 };
  beside.side(g, x, w, window.innerWidth, window.innerHeight, m, tonesOf(c1, c2));
  return true;
}
