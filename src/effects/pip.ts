/**
 * The picture-in-picture window: one window, three channels. A camera on the dancer after a big streak, the rival
 * calling when the lead changes, and Static breaking in to show the lane it takes next. The look you picked dresses
 * the frame. It has its own small canvas, and opens and closes by moving that canvas.
 */
import type { CharacterId, OutfitId } from '../dancers/characters';
import { characterMeta } from '../dancers/characters';
import type { LookId } from '../looks';
import { drawChevron } from '../stage/render';
import { NeonFigure } from '../tour/figure';
import { ArtShelf, ACID, FACE, LANES, RED } from './art';
import { clamp } from './paint';
import { CALL_LINES, callMood, type PipSpot } from './pip-place';

export type PipChannel = 'cam' | 'call' | 'static';
type G = CanvasRenderingContext2D;

export interface PipCast {
  who: CharacterId;
  outfit?: OutfitId;
  /** Call: the rival is ahead of you. */
  ahead?: boolean;
  /** Static: the lane it takes next, and beats until it does. */
  lane?: number;
  left?: number;
}

export interface PipFrame {
  now: number;
  dt: number;
  beat: number;
  combo: number;
  look: LookId;
  still: boolean;
  /** Something louder is using the same spot. */
  taken: boolean;
  /** Read when it opens, not every frame. */
  spot: () => PipSpot | null;
  /** The dancer as she is on stage right now. */
  pose: () => CanvasImageSource | null;
}

const PAD = 34;
const OPEN_S = 0.34;
/** News this old is not worth opening for. */
const WAIT_MS = 4500;
const PAINT_MS = 28;
const BEATS: Record<PipChannel, number> = { cam: 12, call: 10, static: 99 };
const RANK: Record<PipChannel, number> = { cam: 0, call: 1, static: 2 };
/** Where her head is in the shocked and the sulking picture, and how close the camera goes. */
const SHOCK: Record<CharacterId, readonly [number, number]> = { neon: [0.505, 0.3], ginger: [0.46, 0.31], cherry: [0.5, 0.19], sage: [0.485, 0.25], cadence: [0.48, 0.29], drifa: [0.485, 0.21] };
const SULK: Record<CharacterId, readonly [number, number]> = { neon: [0.4, 0.7], ginger: [0.545, 0.49], cherry: [0.37, 0.56], sage: [0.45, 0.46], cadence: [0.49, 0.56], drifa: [0.45, 0.36] };

type Frame = 'bezel' | 'grid' | 'case' | 'win' | 'flip' | 'chrome';
const FRAME: Record<LookId, Frame> = { stage: 'bezel', grid: 'grid', disc: 'case', player: 'win', flip: 'flip', chrome: 'chrome' };
/** Left, top, right, bottom: large, then small. */
const INSET: Record<Frame, readonly [readonly number[], readonly number[]]> = {
  bezel: [[12, 12, 12, 12], [5, 5, 5, 5]],
  grid: [[10, 10, 10, 10], [5, 5, 5, 5]],
  case: [[28, 8, 8, 8], [12, 4, 4, 4]],
  win: [[6, 26, 6, 6], [4, 15, 4, 4]],
  flip: [[12, 12, 12, 34], [5, 5, 5, 9]],
  chrome: [[13, 13, 13, 13], [6, 6, 6, 6]],
};
const ROUND: Record<Frame, number> = { bezel: 8, grid: 2, case: 3, win: 0, flip: 8, chrome: 8 };

const STAGE_PX = 1024;

interface Shot {
  g: G;
  w: number;
  h: number;
  big: boolean;
  c1: string;
  c2: string;
  bad: boolean;
}

const sheet = (): [HTMLCanvasElement, G] => {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')!];
};

export class PipWindow {
  readonly canvas = document.createElement('canvas');
  enabled = true;
  private readonly art = new ArtShelf();
  private readonly figure = new NeonFigure();
  /** Small copies: the stage pictures are 2048 px, 16 MB each once decoded, and the window is a few hundred. */
  private stages = new Map<string, HTMLCanvasElement | null>();
  private snow: HTMLCanvasElement[] = [];
  private frameArt = sheet();
  private frameKey = '';
  private channel: PipChannel | null = null;
  private cast: PipCast = { who: 'neon' };
  private next: { channel: PipChannel; cast: PipCast; from: number } | null = null;
  private spot: PipSpot | null = null;
  private want = false;
  private open = 0;
  private since = 0;
  private atBeat = 0;
  private zap = 0;
  private combo = 0;
  private font = 'Oxanium, sans-serif';
  private look: LookId | null = null;
  private paintedAt = 0;
  private f!: PipFrame;

  constructor(private readonly stageSrc: (id: CharacterId) => string) {
    this.canvas.className = 'pip-window';
    this.canvas.hidden = true;
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  get report(): { channel: PipChannel | null; open: number; spot: PipSpot | null; waiting: PipChannel | null } {
    return { channel: this.channel, open: this.open, spot: this.spot, waiting: this.next?.channel ?? null };
  }

  /** It sits over the numbers above the board, so the ones it covers step aside. */
  get inRow(): boolean {
    return this.want && this.spot !== null && this.spot.y <= 10;
  }

  /** How far the neon dancer beside the board has to make room, and from where down. */
  get ceiling(): { y: number; u: number } | null {
    const { spot } = this;
    return spot && this.channel && spot.y > 10 ? { y: spot.y + spot.h + 10, u: this.open } : null;
  }

  /** Fetch the pictures before they are needed. */
  warm(id: CharacterId, outfit: OutfitId = 'default', rival = false): void {
    this.art.load('cut', id, outfit);
    this.stage(id);
    if (rival) for (const kind of ['shock', 'sulk'] as const) this.art.load(kind, id);
  }

  /** Opens once the spot is free, `delay` seconds from now at the earliest. */
  show(channel: PipChannel, cast: PipCast, delay = 0): void {
    if (!this.enabled) return;
    const now = performance.now();
    const holder = this.want ? this.channel : this.next?.channel ?? null;
    if (holder && RANK[holder] > RANK[channel]) return;
    this.warm(cast.who, cast.outfit, channel === 'call');
    this.next = { channel, cast, from: now + delay * 1000 };
  }

  /** Static's lane and beats, every frame while its warning runs. Null ends it. */
  hijack(cast: PipCast | null): void {
    const on = this.channel === 'static' && this.want;
    if (!cast) {
      if (on) this.want = false;
      if (this.next?.channel === 'static') this.next = null;
      return;
    }
    if (on) this.cast = cast;
    else if (this.next?.channel === 'static') this.next.cast = cast;
    else this.show('static', cast);
  }

  hide(): void {
    this.want = false;
    this.next = null;
  }

  /** Gone at once: the song is over, or was left. */
  stop(): void {
    if (!this.channel && !this.next) return;
    this.hide();
    this.open = 0;
    this.channel = null;
    this.canvas.hidden = true;
  }

  /** The song is paused. The next frame brings it back. */
  rest(): void {
    this.canvas.hidden = true;
  }

  clear(): void {
    this.stop();
    this.art.clear();
    this.stages.clear();
  }

  frame(f: PipFrame): void {
    this.f = f;
    const { next } = this;
    if (f.combo < this.combo && this.channel === 'cam') this.want = false;
    if (f.combo < this.combo && next?.channel === 'cam') this.next = null;
    this.combo = f.combo;
    if (next && f.now > next.from + WAIT_MS && next.channel !== 'static') this.next = null;
    if (this.want && (!this.enabled || f.taken || f.beat - this.atBeat > BEATS[this.channel!])) this.want = false;
    if (this.next && this.enabled && !f.taken && f.now >= this.next.from) this.begin(this.next);
    if (!this.channel) return;
    // Leaves quickly when something louder needs the spot.
    this.open = clamp(this.open + (this.want ? f.dt : -f.dt * (f.taken ? 2.5 : 1)) / (f.still ? 0.2 : OPEN_S));
    if (!this.want && this.open <= 0) {
      this.channel = null;
      this.canvas.hidden = true;
      return;
    }
    this.move();
    this.zap = Math.max(0, this.zap - f.dt * 4);
    if (f.now - this.paintedAt < PAINT_MS) return;
    this.paintedAt = f.now;
    this.paint();
  }

  private begin(next: NonNullable<PipWindow['next']>): void {
    this.next = null;
    const spot = this.f.spot();
    if (!spot) return;
    if (this.channel && this.open > 0.2 && !this.f.still) this.zap = 1;
    this.spot = spot;
    this.channel = next.channel;
    this.cast = next.cast;
    this.want = true;
    this.since = this.f.now;
    this.atBeat = this.f.beat;
    this.paintedAt = 0;
    const { canvas } = this;
    if (!canvas.isConnected) document.body.append(canvas);
    canvas.style.left = `${spot.x - PAD}px`;
    canvas.style.top = `${spot.y - PAD}px`;
    canvas.style.width = `${spot.w + PAD * 2}px`;
    canvas.style.height = `${spot.h + PAD * 2}px`;
  }

  /** Opening, closing and Static's shaking move the whole object. */
  private move(): void {
    const { canvas, open: u, want, f } = this;
    const { big, w, h } = this.spot!;
    canvas.hidden = false;
    let how = '';
    if (!f.still && u < 1) {
      const k = want ? 1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2 : u * u;
      const frame = FRAME[f.look];
      if (frame === 'flip') how = `translateY(${((1 - k) * h) / 2}px) scaleY(${Math.max(0.02, k)})`;
      else if (frame === 'chrome' || frame === 'case') how = big ? `translateX(${(1 - k) * (w + 40)}px)` : `translateY(${(k - 1) * (h + 30)}px)`;
      else {
        // A tube switching on: a line, then a picture.
        const tall = clamp((u - 0.4) / 0.6);
        how = `scale(${clamp(u * 2.2)}, ${Math.max(0.025, tall * tall * (3 - 2 * tall))})`;
      }
    }
    canvas.style.transform = how;
    canvas.style.opacity = String(clamp(u * (f.still ? 1 : 2.4)));
  }

  private paint(): void {
    const { f, canvas } = this;
    const spot = this.spot!;
    const { w, h, big } = spot;
    if (this.look !== f.look) {
      this.look = f.look;
      this.font = getComputedStyle(document.documentElement).getPropertyValue('--display').trim() || this.font;
    }
    const d = Math.min(big ? 1.5 : 2, window.devicePixelRatio || 1);
    const cw = Math.ceil((w + PAD * 2) * d);
    const ch = Math.ceil((h + PAD * 2) * d);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    const bad = this.channel === 'static';
    const meta = characterMeta(this.cast.who);
    const c1 = bad ? RED : meta.primary;
    const c2 = bad ? ACID : meta.accent;
    const frame = FRAME[f.look];
    const key = `${frame}|${cw}|${ch}|${c1}|${c2}|${this.channel}|${this.font}`;
    if (key !== this.frameKey) {
      this.frameKey = key;
      const [fc, fg] = this.frameArt;
      fc.width = cw;
      fc.height = ch;
      fg.setTransform(d, 0, 0, d, PAD * d, PAD * d);
      this[frame]({ g: fg, w, h, big, c1, c2, bad });
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, cw, ch);
    g.drawImage(this.frameArt[0], 0, 0);
    g.setTransform(d, 0, 0, d, PAD * d, PAD * d);
    g.imageSmoothingQuality = 'high';
    const [l, t, r, b] = INSET[frame][big ? 0 : 1] as [number, number, number, number];
    const sw = w - l - r;
    const sh = h - t - b;
    g.save();
    g.beginPath();
    g.roundRect(l, t, sw, sh, ROUND[frame]);
    g.clip();
    g.translate(l, t);
    g.fillStyle = '#05030a';
    g.fillRect(0, 0, sw, sh);
    const shot: Shot = { g, w: sw, h: sh, big, c1, c2, bad };
    if (this.channel === 'cam') this.cam(shot);
    else if (this.channel === 'call') this.call(shot);
    else this.broken(shot);
    this.glass(shot, frame);
    g.restore();
    if (frame === 'case') this.caseShine(g, w, h, big);
    else if (frame === 'chrome') this.glint(g, w, h, big);
    if (bad && !f.still) this.tear(g, cw, ch);
  }

  /** Static pulls strips of the window sideways. */
  private tear(g: G, cw: number, ch: number): void {
    const since = (this.f.now - this.since) / 1000;
    const pull = Math.max(0.12, 1 - since * 1.6);
    const n = 14;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < n; i++) {
      if (Math.random() > 0.14 + pull * 0.5) continue;
      const y = Math.floor((i * ch) / n);
      const tall = Math.ceil(ch / n);
      const by = (Math.random() - 0.5) * 30 * pull;
      g.globalCompositeOperation = 'copy';
      g.save();
      g.beginPath();
      g.rect(0, y, cw, tall);
      g.clip();
      g.drawImage(this.canvas, by, 0);
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  }

  /* ---- channels ---- */

  private stage(id: CharacterId): HTMLCanvasElement | null {
    const kept = this.stages.get(id);
    if (kept !== undefined) return kept;
    this.stages.set(id, null);
    const img = new Image();
    img.decoding = 'async';
    img.src = this.stageSrc(id);
    const shrink = (): void => {
      if (img.naturalWidth && this.stages.has(id)) {
        const [c, g] = sheet();
        c.width = c.height = STAGE_PX;
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, STAGE_PX, STAGE_PX);
        this.stages.set(id, c);
      }
      img.src = '';
    };
    img.decode().then(shrink, () => this.stages.delete(id));
    return null;
  }

  /** Her stage behind her, out of focus because it is drawn large, with slow lights. */
  private room({ g, w, h, c1, c2 }: Shot): void {
    const { f } = this;
    const st = this.stage(this.cast.who);
    if (st) {
      const z = Math.max(w, h) * 1.7;
      g.drawImage(st, w / 2 - z / 2 + (f.still ? 0 : Math.sin(f.beat * 0.2) * 8), h / 2 - z / 2, z, z);
    }
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, `${c1}66`);
    q.addColorStop(0.6, `${c1}22`);
    q.addColorStop(1, '#05030acc');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const long = h * 1.3;
    for (let i = 0; i < 4; i++) {
      const x = w * (0.1 + i * 0.27);
      const a = (f.still ? 0.2 : Math.sin((f.beat * Math.PI) / 4 + i * 1.7)) * 0.5;
      const k = g.createLinearGradient(0, 0, 0, h);
      k.addColorStop(0, `${i % 2 ? c1 : c2}88`);
      k.addColorStop(1, `${c1}00`);
      g.fillStyle = k;
      g.beginPath();
      g.moveTo(x - 2, -4);
      g.lineTo(x + 2, -4);
      g.lineTo(x + Math.sin(a) * long + w * 0.1, long);
      g.lineTo(x + Math.sin(a) * long - w * 0.1, long);
      g.fill();
    }
    g.restore();
  }

  private bounce(h: number): number {
    return this.f.still ? 0 : Math.abs(Math.sin(this.f.beat * Math.PI)) * h * 0.03;
  }

  /** A close-up from her cut-in strip, with her face at (x, y). */
  private closeUp(g: G, x: number, y: number, z: number, step: number): void {
    const { who, outfit } = this.cast;
    const strip = this.art.get('cut', who, outfit);
    if (!strip) return;
    const n = this.f.still ? 1 : [0, 1, 2, 3, 2, 1][Math.floor(this.f.beat / step) % 6]!;
    const cell = strip.naturalWidth / 4;
    const [fx, fy] = FACE[who];
    g.drawImage(strip, n * cell, 0, cell, strip.naturalHeight, x - fx * z, y - fy * z, z, z);
  }

  /** A concert broadcast: a new camera every four beats. */
  private cam(s: Shot): void {
    const { g, w, h, big, c1 } = s;
    const { f } = this;
    const b = f.still ? 0 : Math.max(0, f.beat - this.atBeat);
    const shot = Math.floor(b / 4) % 3;
    const u = (b % 4) / 4;
    this.room(s);
    const pose = shot === 1 ? f.pose() : null;
    if (pose) {
      // From the front row, tilted, in the same step as on stage.
      const z = h * 1.16;
      g.save();
      g.translate(w * 0.5, h * 1.02);
      g.rotate((u - 0.5) * 0.12);
      g.scale(1 + u * 0.06, 1 + u * 0.06);
      g.drawImage(pose, -z / 2, -z * 0.955 - this.bounce(h), z, z);
      g.restore();
    } else {
      const near = shot === 2;
      const z = (near ? Math.max(w * 1.25, h * 1.62) : Math.max(h * 1.34, w * 0.8)) * (1 + u * 0.07);
      this.closeUp(g, w * (near ? 0.5 : 0.56) + (u - 0.5) * w * 0.06, h * (big ? (near ? 0.47 : 0.42) : 0.42) - this.bounce(h), z, 1);
    }
    const cut = f.still ? 0 : Math.exp(-(b % 4) * 9);
    if (b > 1 && cut > 0.03) {
      g.fillStyle = `rgba(255,255,255,${cut * 0.4})`;
      g.fillRect(0, 0, w, h);
    }
    this.live(g, big ? 7 : 4, big ? 7 : 4, big ? 13 : 9);
    if (big) {
      g.font = `700 12px ${this.font}`;
      g.fillStyle = '#ffffff';
      g.textAlign = 'right';
      g.fillText(`CAM ${shot + 1}`, w - 10, 20);
    }
    this.strip(s, c1, `${f.combo} streak`);
  }

  /** The rival rings, picks up, and reacts to where she stands. */
  private call(s: Shot): void {
    const { g, w, h, big, c1 } = s;
    const { f } = this;
    const { who, ahead = true } = this.cast;
    const t = (f.now - this.since) / 1000;
    this.room(s);
    if (t < 0.75 && !f.still) {
      this.ringing(s, t);
      this.strip(s, c1, 'calling');
      return;
    }
    const mood = callMood(ahead, t - 0.75);
    if (mood === 0) this.closeUp(g, w * (big ? 0.5 : 0.62), h * 0.44 - this.bounce(h), Math.max(h * 1.3, w * 0.78), 2);
    else {
      const pic = this.art.get(mood === 1 ? 'shock' : 'sulk', who);
      const [fx, fy] = (mood === 1 ? SHOCK : SULK)[who];
      const z = h * (big ? 2 : 2.3);
      const shake = mood === 1 && !f.still ? Math.exp(-(t - 0.75) * 2.5) * Math.sin(f.now * 0.08) * w * 0.05 : 0;
      if (pic) g.drawImage(pic, w * (big ? 0.5 : 0.62) + shake - fx * z, h * 0.4 - this.bounce(h) - fy * z, z, z);
      if (mood === 2) {
        g.fillStyle = '#1b2a6a38';
        g.fillRect(0, 0, w, h);
      }
    }
    for (let i = 0; i < 4; i++) {
      const q = 3 + i * (big ? 3 : 2);
      g.fillStyle = i < (mood === 2 ? 2 : 4) ? '#7dffb0' : '#ffffff60';
      g.fillRect((big ? 10 : 6) + i * 5, (big ? 20 : 13) - q, 3.4, q);
    }
    this.strip(s, c1, CALL_LINES[who][mood]);
  }

  private ringing({ g, w, h, c1 }: Shot, t: number): void {
    const x = w / 2;
    const y = h * 0.4;
    const r = Math.min(w, h) * 0.2;
    g.fillStyle = '#05030ab0';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = c1;
    g.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const p = (t * 2 + i / 2) % 1;
      g.globalAlpha = 1 - p;
      g.beginPath();
      g.arc(x, y, r * (1 + p), 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    // The handset.
    g.save();
    g.translate(x, y);
    g.rotate(Math.sin(this.f.now * 0.06) * 0.28 - 0.5);
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = r * 0.34;
    g.beginPath();
    g.arc(0, r * 0.55, r * 0.85, Math.PI * 1.2, Math.PI * 1.8);
    g.stroke();
    g.lineWidth = r * 0.5;
    for (const q of [-1, 1]) {
      g.beginPath();
      g.moveTo(q * r * 0.66, r * 0.02);
      g.lineTo(q * r * 0.76, r * 0.2);
      g.stroke();
    }
    g.restore();
  }

  /** Her broken sign, and a tiny board with the lane that goes next. */
  private broken(s: Shot): void {
    const { g, w, h, big } = s;
    const { f } = this;
    const { who, lane = 0, left = 0 } = this.cast;
    g.fillStyle = '#16030a';
    g.fillRect(0, 0, w, h);
    this.noise(g, w, h, 0.2, f.still ? 0 : Math.floor(f.now / 70));
    g.fillStyle = '#4a061490';
    g.fillRect(0, 0, w, h);
    this.figure.paint({ who, take: 'static', hold: 1, beat: f.beat, still: f.still, front: true }, Math.min(760, h * 5), f.now);
    this.figure.face(g, w * (big ? 0.33 : 0.27), h * 0.42, h / (big ? 330 : 240));
    if (!f.still) {
      g.fillStyle = '#ffffff22';
      g.fillRect(0, ((f.now * 0.09) % (h * 1.4)) - h * 0.2, w, h * 0.14);
    }
    const foot = big ? 25 : 15;
    const mw = big ? 96 : 68;
    const mh = h - foot - (big ? 26 : 8);
    const mx = w - mw - (big ? 14 : 6);
    const my = big ? 14 : 4;
    const lw = (mw - 9) / 4;
    const on = f.still || (f.beat * 2) % 1 < 0.6;
    g.fillStyle = '#0a0410e8';
    g.beginPath();
    g.roundRect(mx - 4, my - 4, mw + 8, mh + 8, 6);
    g.fill();
    g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < 4; i++) {
      const me = i === lane;
      const x = mx + i * (lw + 3);
      g.fillStyle = me ? (on ? RED : '#7a1024') : `${LANES[i]}40`;
      g.beginPath();
      g.roundRect(x, my, lw, mh, 4);
      g.fill();
      g.lineWidth = big ? 2.4 : 2;
      g.strokeStyle = me ? '#ffffff' : LANES[i]!;
      const z = lw * 0.8;
      drawChevron(g, i, x + lw / 2 - z / 2, my + mh / 2 - z / 2, z, z);
    }
    g.fillStyle = '#0a0410d8';
    g.fillRect(0, h - foot, w, foot);
    g.font = `700 ${big ? 13 : 10.5}px ${this.font}`;
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.fillText('Signal lost', big ? 9 : 5, h - (big ? 8 : 4), w * 0.6);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i < Math.ceil(left / 2) ? RED : '#ffffff38';
      g.beginPath();
      g.arc(w - (big ? 13 : 8) - i * (big ? 12 : 9), h - foot / 2, big ? 4 : 3, 0, Math.PI * 2);
      g.fill();
    }
  }

  /* ---- on the picture ---- */

  private live(g: G, x: number, y: number, z: number): void {
    g.font = `800 ${z}px ${this.font}`;
    g.textAlign = 'left';
    const w = g.measureText('LIVE').width + z * 1.7;
    g.fillStyle = RED;
    g.beginPath();
    g.roundRect(x, y, w, z + 6, 4);
    g.fill();
    g.fillStyle = '#ffffff';
    g.globalAlpha = this.f.still || this.f.beat % 2 < 1.2 ? 1 : 0.3;
    g.beginPath();
    g.arc(x + z * 0.65, y + z / 2 + 3, z * 0.25, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.fillText('LIVE', x + z * 1.2, y + z + 1);
  }

  /** A slanted strip with her name, as on a music channel. */
  private strip({ g, w, h, big }: Shot, color: string, text: string): void {
    const z = big ? 14 : 10.5;
    const tall = z + (big ? 10 : 6);
    const y = h - tall - (big ? 8 : 2);
    const u = this.f.still ? 1 : clamp((this.f.now - this.since) / 260);
    const name = characterMeta(this.cast.who).name;
    g.save();
    g.translate((u - 1) * w, 0);
    g.textAlign = 'left';
    g.font = `800 ${z}px ${this.font}`;
    const a = Math.min(w * 0.46, g.measureText(name).width + 16);
    g.font = `700 ${z}px ${this.font}`;
    const b = Math.min(w - a - 4, g.measureText(text).width + 18);
    const slant = (x: number, wide: number, fill: string): void => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + wide + 6, y);
      g.lineTo(x + wide, y + tall);
      g.lineTo(x - (x ? 6 : 0), y + tall);
      g.fill();
    };
    slant(a, b, '#0a0614e8');
    slant(0, a - 3, color);
    const base = y + tall / 2 + z * 0.36;
    g.fillStyle = '#ffffff';
    g.fillText(text, a + 6, base, b - 8);
    g.font = `800 ${z}px ${this.font}`;
    const n = parseInt(color.slice(1), 16);
    g.fillStyle = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 105 ? '#0a0614' : '#ffffff';
    g.fillText(name, 6, base, a - 11);
    g.restore();
  }

  private noise(g: G, w: number, h: number, alpha: number, n: number): void {
    if (!this.snow.length) {
      this.snow = [0, 1, 2, 3].map(() => {
        const [c, x] = sheet();
        c.width = 96;
        c.height = 64;
        const d = x.createImageData(96, 64);
        for (let i = 0; i < d.data.length; i += 4) {
          const v = Math.random() ** 1.6 * 255;
          d.data.set([v, v, v, 255], i);
        }
        x.putImageData(d, 0, 0);
        return c;
      });
    }
    g.save();
    g.imageSmoothingEnabled = false;
    g.globalAlpha = alpha;
    g.drawImage(this.snow[n % 4]!, 0, 0, w, h);
    g.restore();
  }

  /** Scan lines, snow between channels, and the shine on the glass. */
  private glass({ g, w, h, c1 }: Shot, frame: Frame): void {
    if (this.zap > 0.02) this.noise(g, w, h, Math.min(1, this.zap * 1.6), Math.floor(this.f.now / 70));
    g.fillStyle = '#00000022';
    g.beginPath();
    for (let y = 0; y < h; y += 3) g.rect(0, y, w, 1);
    g.fill();
    if (frame === 'grid') {
      g.strokeStyle = `${c1}40`;
      g.lineWidth = 1;
      g.beginPath();
      for (let x = w / 8; x < w - 1; x += w / 8) { g.moveTo(x, 0); g.lineTo(x, h); }
      for (let y = h / 6; y < h - 1; y += h / 6) { g.moveTo(0, y); g.lineTo(w, y); }
      g.stroke();
      return;
    }
    g.fillStyle = '#ffffff16';
    g.beginPath();
    g.moveTo(w * 0.58, 0);
    g.lineTo(w * 0.82, 0);
    g.lineTo(w * 0.5, h);
    g.lineTo(w * 0.26, h);
    g.fill();
  }

  /* ---- frames, painted once each time the window changes ---- */

  /** The stage's own border: metal, a bright tube and corner lights. */
  private bezel({ g, w, h, big, c1, c2 }: Shot): void {
    const k = big ? 15 : 8;
    const path = (o: number): void => {
      g.beginPath();
      for (const [x, y] of [[k, o], [w - k, o], [w - o, k], [w - o, h - k], [w - k, h - o], [k, h - o], [o, h - k], [o, k]] as const) g.lineTo(x, y);
      g.closePath();
    };
    g.save();
    g.shadowColor = c1;
    g.shadowBlur = 22;
    const q = g.createLinearGradient(0, 0, w, h);
    q.addColorStop(0, '#d9d2ff');
    q.addColorStop(0.3, '#5b4aa0');
    q.addColorStop(0.6, '#b7aef0');
    q.addColorStop(1, '#3a2f78');
    g.fillStyle = q;
    path(0);
    g.fill();
    g.restore();
    g.fillStyle = '#0a0716';
    path(big ? 5 : 2);
    g.fill();
    g.lineWidth = big ? 2.5 : 1.5;
    g.strokeStyle = c1;
    path(big ? 8 : 3.5);
    g.stroke();
    if (!big) return;
    g.fillStyle = c2;
    for (const [x, y] of [[7, 7], [w - 7, 7], [7, h - 7], [w - 7, h - 7]] as const) {
      g.beginPath();
      g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** A wireframe monitor, with depth. */
  private grid({ g, w, h, big, c1, c2 }: Shot): void {
    const deep = big ? 16 : 3;
    g.lineWidth = big ? 2 : 1.5;
    g.fillStyle = '#05030ae0';
    g.fillRect(0, 0, w, h);
    g.save();
    g.shadowBlur = 14;
    g.shadowColor = g.strokeStyle = c2;
    g.globalAlpha = 0.75;
    g.strokeRect(deep, -deep, w, h);
    g.beginPath();
    for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]] as const) { g.moveTo(x, y); g.lineTo(x + deep, y - deep); }
    g.stroke();
    g.globalAlpha = 1;
    g.shadowColor = g.strokeStyle = c1;
    g.fillRect(0, 0, w, h);
    g.strokeRect(0, 0, w, h);
    g.restore();
    g.fillStyle = '#ffffff';
    for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]] as const) {
      g.beginPath();
      g.arc(x, y, big ? 4 : 2.5, 0, Math.PI * 2);
      g.fill();
    }
  }

  /** A clear jewel case with its ribbed spine. */
  private case({ g, w, h, big, c1 }: Shot): void {
    const spine = big ? 23 : 9;
    g.save();
    g.shadowColor = c1;
    g.shadowBlur = 18;
    const q = g.createLinearGradient(0, 0, w, h);
    q.addColorStop(0, '#e9f1ff');
    q.addColorStop(0.3, '#8e9ab8');
    q.addColorStop(0.6, '#c9d4ea');
    q.addColorStop(1, '#7b86a4');
    g.fillStyle = q;
    g.beginPath();
    g.roundRect(0, 0, w, h, 6);
    g.fill();
    g.restore();
    const s = g.createLinearGradient(0, 0, spine, 0);
    s.addColorStop(0, '#59607a');
    s.addColorStop(0.4, '#10131f');
    s.addColorStop(1, '#333849');
    g.fillStyle = s;
    g.fillRect(2, 2, spine, h - 4);
    g.fillStyle = '#ffffff30';
    for (let y = 8; y < h - 8; y += big ? 6 : 5) g.fillRect(4, y, spine - 5, 1.5);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.2;
    g.beginPath();
    g.roundRect(0.6, 0.6, w - 1.2, h - 1.2, 6);
    g.stroke();
  }

  private caseShine(g: G, w: number, h: number, big: boolean): void {
    const q = g.createLinearGradient(0, 0, w * 0.8, h);
    q.addColorStop(0, '#ffffff40');
    q.addColorStop(0.32, '#ffffff10');
    q.addColorStop(0.33, '#ffffff00');
    g.fillStyle = q;
    g.fillRect(big ? 26 : 12, 2, w - (big ? 28 : 14), h - 4);
  }

  /** A program window, like the player it sits on. */
  private win({ g, w, h, big, c1, bad }: Shot): void {
    const bar = big ? 21 : 12;
    const bevel = (x: number, y: number, W: number, H: number, a: string, b: string, t = 2): void => {
      g.fillStyle = a;
      g.fillRect(x, y, W, t);
      g.fillRect(x, y, t, H);
      g.fillStyle = b;
      g.fillRect(x, y + H - t, W, t);
      g.fillRect(x + W - t, y, t, H);
    };
    g.fillStyle = '#00000070';
    g.fillRect(4, 5, w, h);
    let q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#d6d3ee');
    q.addColorStop(1, '#7a75a8');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    bevel(0, 0, w, h, '#f7f5ff', '#3a3660');
    q = g.createLinearGradient(3, 0, w, 0);
    q.addColorStop(0, bad ? '#5a0a1a' : '#2a1670');
    q.addColorStop(1, bad ? '#a8142e' : c1);
    g.fillStyle = q;
    g.fillRect(3, 3, w - 6, bar - 1);
    g.font = `700 ${big ? 12.5 : 9}px ${this.font}`;
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.fillText({ cam: 'Dancer cam', call: 'Incoming call', static: 'NO SIGNAL' }[this.channel!], 7, big ? 17.5 : 12);
    const s = big ? 14 : 8;
    for (let i = 0; i < (big ? 3 : 2); i++) {
      const x = w - s - 5 - i * (s + 2);
      const y = big ? 6 : 4;
      g.fillStyle = i ? '#cfcbea' : '#ff6b8f';
      g.fillRect(x, y, s, s);
      bevel(x, y, s, s, '#ffffff', '#3a3660', big ? 2 : 1);
    }
  }

  private body(g: G, w: number, h: number, r: number, stops: readonly (readonly [number, string])[], glow: string): void {
    const q = g.createLinearGradient(0, 0, w * 0.25, h);
    for (const [p, c] of stops) q.addColorStop(p, c);
    g.save();
    g.shadowColor = glow;
    g.shadowBlur = 22;
    g.fillStyle = q;
    g.beginPath();
    g.roundRect(0, 0, w, h, r);
    g.fill();
    g.restore();
    g.lineWidth = 1.5;
    g.strokeStyle = '#ffffffc0';
    g.beginPath();
    g.roundRect(0.75, 0.75, w - 1.5, h - 1.5, r);
    g.stroke();
  }

  private well(g: G, w: number, h: number, frame: 'flip' | 'chrome', big: boolean, fill: string): void {
    const [l, t, r, b] = INSET[frame][big ? 0 : 1] as [number, number, number, number];
    const n = big ? 4 : 1.5;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(l - n, t - n, w - l - r + n * 2, h - t - b + n * 2, ROUND[frame] + n);
    g.fill();
  }

  /** A pink clamshell with its hinge and candy keys. */
  private flip({ g, w, h, big }: Shot): void {
    const hinge = h - (big ? 28 : 7);
    this.body(g, w, h, big ? 24 : 12, [[0, '#fff0f8'], [0.12, '#ffb3d9'], [0.55, '#ff6fae'], [1, '#e0438c']], '#ff6faeaa');
    this.well(g, w, h, 'flip', big, '#3a0f2a');
    g.fillStyle = '#c22f76';
    g.fillRect(2, hinge, w - 4, big ? 5 : 2);
    if (!big) return;
    const wide = (w - 40) / 6;
    for (let i = 0; i < 6; i++) {
      const q = g.createLinearGradient(0, hinge + 8, 0, h - 6);
      q.addColorStop(0, '#ffffff');
      q.addColorStop(1, [...LANES, '#ff8fc4', '#ffffff'][i]!);
      g.fillStyle = q;
      g.beginPath();
      g.roundRect(19 + i * wide, hinge + 9, wide - 4, 12, 6);
      g.fill();
    }
  }

  private chrome({ g, w, h, big, c1 }: Shot): void {
    this.body(g, w, h, big ? 18 : 11, [[0, '#ffffff'], [0.2, '#8a8fa3'], [0.42, '#f8f8ff'], [0.62, '#6f7488'], [0.8, '#dfe2ee'], [1, '#8d92a8']], `${c1}aa`);
    this.well(g, w, h, 'chrome', big, '#0b0a14');
    this.star(g, w - 4, 5, big ? 16 : 7, 0.2, '#ffffff');
    this.star(g, w - 4, 5, big ? 12 : 5, 0.2, c1);
  }

  private star(g: G, x: number, y: number, r: number, turn: number, color: string): void {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const q = i % 2 ? r * 0.3 : r;
      g.lineTo(x + Math.cos(turn + (i * Math.PI) / 4) * q, y + Math.sin(turn + (i * Math.PI) / 4) * q);
    }
    g.fill();
  }

  /** A light running round the metal. */
  private glint(g: G, w: number, h: number, big: boolean): void {
    if (this.f.still) return;
    let at = ((this.f.beat / 8) % 1) * 2 * (w + h);
    const n = big ? 6 : 3;
    let x = w - n;
    let y = n;
    if (at < w) x = at;
    else if ((at -= w) < h) y = at;
    else if ((at -= h) < w) { x = w - at; y = h - n; } else { x = n; y = h - (at - w); }
    this.star(g, x, y, big ? 15 : 8, 0, '#ffffff');
  }
}
