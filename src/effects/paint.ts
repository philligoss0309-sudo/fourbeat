/** The versus effects themselves: opening splash, cut-ins, callouts, lead change, last count and the results stamp. */
import type { CharacterId, OutfitId } from '../dancers/characters';
import { characterMeta } from '../dancers/characters';
import { drawChevron, traceNotePath } from '../stage/render';
import { AIM, ArtShelf, CREAM, EYES, FACE, GOLD, INK, LANES, PALETTE, TOP, type Picture } from './art';

export type Pen = CanvasRenderingContext2D;
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Point = readonly [number, number];
export type Who = CharacterId | 'static';

export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
export const easeOut = (u: number): number => 1 - (1 - clamp(u)) ** 4;
export const overshoot = (u: number): number => {
  const v = clamp(u) - 1;
  return 1 + 2.7 * v ** 3 + 1.7 * v ** 2;
};
export const scatter = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
export const headline = (n: number): string => `800 ${n}px Oxanium,"Trebuchet MS",sans-serif`;
export const shout = (id: CharacterId): string => characterMeta(id).name.toUpperCase();

export interface TypeLook {
  align?: CanvasTextAlign;
  /** Widest it may get. */
  fit?: number;
  rot?: number;
  zoom?: number;
  skew?: number;
  alpha?: number;
  /** Width of the ink edge. */
  edge?: number;
  ink?: string;
  /** Colour of the hard shadow. */
  drop?: string;
  fill?: string;
  /** Outline only, in this colour. */
  hollow?: string;
  /** Seconds, for words that slip. */
  time?: number;
}

/** When each beat of the opening lands, in seconds: first card, second card, impact, the halves part, the end. */
export interface SplashTimes {
  first: number;
  second: number;
  impact: number;
  part: number;
  end: number;
}

export interface SplashLook {
  you: CharacterId;
  rival: CharacterId;
  tags: readonly [string, string];
  /** Runs along the seam. */
  tape: string;
  times: SplashTimes;
  /** Room to leave at the bottom. */
  foot: number;
}

export interface ResultRowLook {
  label: string;
  value: number;
  /** Whose colour the bar is in. */
  who: CharacterId;
  first: boolean;
}

export interface ResultsLook {
  /** Good news for whoever holds this screen. */
  win: boolean;
  winner: CharacterId;
  loser: CharacterId | null;
  rows: readonly ResultRowLook[];
  stamp: string;
}

export interface CutinLook {
  /** 0: from the left, 1: from the right. */
  side: 0 | 1;
  /** Seconds it stays. */
  len: number;
  word: string;
  small?: string;
  /** Her eyes up close instead of the cut-in strip. */
  close?: boolean;
  /** The flat band above a phone's lanes. */
  thin: boolean;
  outfit?: OutfitId;
}

const RESULT_FLASH = 0.13;
/** When the stamp lands. The sounds are timed to it. */
export const STAMP_AT = 0.75;

export class Fx {
  /** No sliding, shaking or flicker. */
  calm = false;

  constructor(protected readonly art: ArtShelf) {}

  /** Slanted poster type: a hard shadow, a thick ink edge, then the fill. */
  type(g: Pen, text: string, x: number, y: number, size: number, o: TypeLook = {}): void {
    g.save();
    g.font = headline(size);
    g.textAlign = o.align ?? 'left';
    g.textBaseline = 'alphabetic';
    const k = (o.fit ? Math.min(1, o.fit / Math.max(1, g.measureText(text).width)) : 1) * (o.zoom ?? 1);
    g.translate(x, y);
    g.rotate(o.rot ?? 0);
    g.scale(k, k);
    g.transform(1, 0, o.skew ?? -0.2, 1, 0, 0);
    g.globalAlpha *= o.alpha ?? 1;
    g.lineJoin = 'miter';
    g.miterLimit = 2.5;
    const edge = o.edge ?? size * 0.16;
    if (o.drop) {
      g.strokeStyle = g.fillStyle = o.drop;
      g.lineWidth = edge;
      g.strokeText(text, size * 0.07, size * 0.07);
      g.fillText(text, size * 0.07, size * 0.07);
    }
    if (edge) {
      g.strokeStyle = o.ink ?? INK;
      g.lineWidth = edge;
      g.strokeText(text, 0, 0);
    }
    if (o.hollow) {
      g.strokeStyle = o.hollow;
      g.lineWidth = Math.max(1.5, size * 0.02);
      g.strokeText(text, 0, 0);
    } else {
      g.fillStyle = o.fill ?? CREAM;
      g.fillText(text, 0, 0);
    }
    g.restore();
  }

  protected shape(g: Pen, points: readonly Point[]): void {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  }

  /** A dancer's colour field, tiled with her own note shape and swept by streaks. */
  field(g: Pen, who: Who, x: number, y: number, w: number, h: number, t: number, dir: 1 | -1): void {
    if (who === 'static') return;
    const [flat, shade, accent] = PALETTE[who];
    const s = Math.max(46, Math.min(w, h) * 0.2);
    const wash = g.createLinearGradient(x, y, x + w * 0.3, y + h);
    wash.addColorStop(0, flat);
    wash.addColorStop(0.62, flat);
    wash.addColorStop(1, shade);
    g.fillStyle = wash;
    g.fillRect(x, y, w, h);
    g.save();
    g.strokeStyle = shade;
    g.lineWidth = s * 0.085;
    g.globalAlpha *= 0.42;
    const drift = this.calm ? 0 : (t * s * 0.7 * dir) % (s * 1.7);
    for (let j = -1; j * s * 1.05 < h + s; j += 1) {
      for (let i = -2; i * s * 1.7 < w + s * 3; i += 1) {
        traceNotePath(g, 'character', who, x + i * s * 1.7 + (j & 1) * s * 0.85 + drift, y + j * s * 1.05, s * 1.25, s * 0.72);
        g.stroke();
      }
    }
    g.restore();
    g.save();
    g.fillStyle = accent;
    g.globalAlpha *= 0.5;
    for (let i = 0; i < 9; i += 1) {
      const u = this.calm ? scatter(i) : (scatter(i) + t * (0.9 + scatter(i + 9))) % 1;
      const long = w * (0.18 + scatter(i + 4) * 0.3);
      const yy = y + h * ((i + 0.5) / 9);
      const xx = dir > 0 ? x - long + (w + long * 2) * u : x + w + long - (w + long * 2) * u;
      this.shape(g, [[xx, yy], [xx + long, yy - 1.5], [xx + long, yy + 1.5 + scatter(i) * 3]]);
      g.fill();
    }
    g.restore();
  }

  /** Lane arrows thrown out of a hit. */
  shards(g: Pen, x: number, y: number, t: number, size: number, count: number): void {
    if (this.calm || t > 0.8) return;
    for (let i = 0; i < count; i += 1) {
      const a = scatter(i) * Math.PI * 2;
      const d = size * (0.15 + scatter(i + 50) * 1.15) * easeOut(t / 0.7);
      const s = size * (0.05 + scatter(i + 20) * 0.09) * (1 - t / 0.8);
      g.save();
      g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      g.rotate(a + t * 3);
      g.lineWidth = s * 0.3;
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = LANES[i & 3]!;
      drawChevron(g, i & 3, -s / 2, -s / 2, s, s);
      g.restore();
    }
  }

  // ---------------------------------------------------------------- opening splash

  splash(g: Pen, w: number, h: number, t: number, o: SplashLook): void {
    const { times } = o;
    const tall = h > w;
    g.save();
    if (t < times.impact) {
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
      this.arrows(g, w, h, t);
      const reach = easeOut(t / times.first) * (w + 20) - 10;
      const slope = tall ? 0.2 : 0.17;
      const seam = (x: number): number => h / 2 + (w / 2 - x) * slope;
      g.strokeStyle = GOLD;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-10, seam(-10));
      g.lineTo(reach, seam(reach));
      g.stroke();
      if (t > times.first) this.card(g, w, h, t - times.first, o.you, 0, slope, tall);
      if (t > times.second) this.card(g, w, h, t - times.second, o.rival, 1, slope, tall);
      g.restore();
      return;
    }
    const u = t - times.impact;
    const away = t > times.part ? clamp((t - times.part) / (times.end - times.part)) ** 2.4 : 0;
    const a: Point = tall ? [w + 2, h * 0.42] : [w * 0.59, -2];
    const b: Point = tall ? [-2, h * 0.56] : [w * 0.41, h + 2];
    const slide = Math.max(w, h) * 0.75 * away;
    const jolt = this.calm ? 0 : Math.max(0, 1 - u / 0.32) * 16;
    g.translate(Math.sin(u * 95) * jolt, Math.cos(u * 80) * jolt * 0.7);
    const move = (side: 0 | 1): void => {
      const d = (side ? 1 : -1) * slide;
      g.translate(tall ? 0 : d, tall ? d : 0);
    };
    for (const side of [0, 1] as const) {
      const far = side ? h + 40 : -40;
      const out = side ? w + 40 : -40;
      g.save();
      move(side);
      this.shape(g, tall ? [a, b, [-40, far], [w + 40, far]] : side ? [a, b, [out, h + 40], [out, -40]] : [a, b, [out, h + 40], [out, -40]]);
      g.clip();
      this.half(g, w, h, u, side, side ? o.rival : o.you, tall);
      g.restore();
    }
    for (const side of [0, 1] as const) {
      g.save();
      move(side);
      this.name(g, w, h, u, side, side ? o.rival : o.you, o.tags[side], tall, o.foot);
      g.restore();
    }
    if (!away) {
      this.tape(g, a, b, o.tape, u, tall);
      const cx = tall ? w * 0.78 : w / 2;
      const cy = tall ? mix(b[1], a[1], 0.78) : h * 0.47;
      const zoom = this.calm ? 1 : mix(3.4, 1, easeOut(u / 0.17));
      const size = (tall ? w : h) * 0.25;
      g.save();
      g.translate(cx, cy);
      g.scale(zoom, zoom);
      g.rotate(-0.09);
      this.type(g, 'V', -size * 0.02, size * 0.22, size, { align: 'right', fill: GOLD, drop: PALETTE[o.rival][0], edge: size * 0.2 });
      this.type(g, 'S', -size * 0.02, size * 0.46, size, { fill: GOLD, drop: PALETTE[o.you][0], edge: size * 0.2 });
      g.restore();
      this.shards(g, cx, cy, u, Math.min(w, h) * 0.8, 26);
    }
    if (!this.calm && u < 0.1) {
      g.fillStyle = `rgba(255,250,240,${0.7 * (1 - u / 0.1)})`;
      g.fillRect(-30, -30, w + 60, h + 60);
    }
    g.restore();
  }

  private tape(g: Pen, a: Point, b: Point, text: string, u: number, tall: boolean): void {
    const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const half = tall ? 13 : 17;
    g.save();
    g.translate(b[0], b[1]);
    g.rotate(Math.atan2(a[1] - b[1], a[0] - b[0]));
    g.fillStyle = CREAM;
    g.fillRect(-20, -half - 4, long + 40, half * 2 + 8);
    g.fillStyle = INK;
    g.fillRect(-20, -half, long + 40, half * 2);
    g.font = headline(tall ? 14 : 17);
    g.textBaseline = 'middle';
    g.fillStyle = GOLD;
    const line = `${text}      `;
    const step = Math.max(40, g.measureText(line).width);
    for (let x = -step + (this.calm ? 0 : (u * 60) % step); x < long; x += step) g.fillText(line, x, 1);
    g.restore();
  }

  private arrows(g: Pen, w: number, h: number, t: number): void {
    const s = Math.max(60, Math.min(w, h) * 0.16);
    g.save();
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = s * 0.09;
    g.globalAlpha = 0.13;
    for (let j = 0; j * s * 1.5 < h + s; j += 1) {
      for (let i = -1; i * s * 1.5 < w + s; i += 1) {
        const lane = (i + j + 8) & 3;
        g.strokeStyle = LANES[lane]!;
        drawChevron(g, lane, i * s * 1.5 + ((this.calm ? 0 : t * 120) * (j & 1 ? 1 : -1)) % (s * 1.5), j * s * 1.5, s * 0.6, s * 0.6);
      }
    }
    g.restore();
  }

  /** One dancer's eyes in a slanted band while her name is said. */
  protected card(g: Pen, w: number, h: number, u: number, who: CharacterId, side: 0 | 1, slope: number, tall: boolean): void {
    const [, shade, accent] = PALETTE[who];
    const f = side ? 1 : -1;
    const mid = h * (side ? 0.735 : 0.265);
    const half = h * (tall ? 0.165 : 0.2);
    const rise = (w / 2) * slope;
    g.save();
    if (!this.calm) g.translate(f * w * 1.1 * (1 - easeOut(u / 0.16)), 0);
    const band = (k: number): Point[] => [[-40, mid - half - k + rise], [w + 40, mid - half - k - rise], [w + 40, mid + half + k - rise], [-40, mid + half + k + rise]];
    this.shape(g, band(12));
    g.fillStyle = accent;
    g.fill();
    this.shape(g, band(6));
    g.fillStyle = CREAM;
    g.fill();
    this.shape(g, band(0));
    g.clip();
    this.field(g, who, -40, mid - half - rise, w + 80, half * 2 + rise * 2, u, side ? -1 : 1);
    const bust = this.art.get('bust', who);
    const size = half * (tall ? 3.3 : 3.5);
    if (bust) {
      g.save();
      g.translate(w * (tall ? (side ? 0.68 : 0.32) : side ? 0.74 : 0.26) - (this.calm ? 0 : f * Math.min(u, 3) * w * 0.022), mid);
      if (side) g.scale(-1, 1);
      g.drawImage(bust, -EYES[who][0] * size, -EYES[who][1] * size, size, size);
      g.restore();
    }
    this.type(g, shout(who), side ? w * 0.03 : w * 0.97, mid + half * (tall ? 0.78 : 0.42) + (side ? rise : -rise) * 0.8, half * (tall ? 0.5 : 1.15), {
      align: side ? 'left' : 'right',
      rot: -Math.atan2(rise * 2, w),
      fit: w * (tall ? 0.62 : 0.5),
      drop: tall ? accent : shade,
    });
    g.restore();
  }

  protected half(g: Pen, w: number, h: number, u: number, side: 0 | 1, who: CharacterId, tall: boolean): void {
    const f = side ? 1 : -1;
    const top = tall && side ? h * 0.42 : 0;
    this.field(g, who, -40, top - 40, w + 80, (tall ? h * 0.58 : h) + 80, u, f);
    const size = h * (tall ? 0.82 : 1.42);
    const cx = w * (tall ? (side ? 0.42 : 0.4) : side ? 0.77 : 0.23) + (this.calm ? 0 : f * (w * 0.16 * (1 - easeOut(u / 0.22)) + Math.min(u, 5) * 7));
    const y = top + h * (tall ? (side ? 0.085 : 0.035) : 0.05) - TOP[who] * size;
    this.cutout(g, 'pose', who, cx, y, size, f, AIM[who] === (side ? 1 : -1));
  }

  /** A dancer with two hard shadows behind her. */
  protected cutout(g: Pen, kind: 'pose' | 'win', who: CharacterId, cx: number, y: number, size: number, away: 1 | -1, flip = false): void {
    const [, shade, accent] = PALETTE[who];
    const d = size * 0.022;
    const layers: [Picture | null, number, number][] = [[this.art.tint(kind, who, shade), away * d * 2.3, d * 1.4], [this.art.tint(kind, who, accent), away * d, d * 0.5], [this.art.sticker(kind, who), 0, 0]];
    for (const [picture, dx, dy] of layers) {
      if (!picture) continue;
      g.save();
      g.imageSmoothingQuality = 'high';
      g.translate(cx + dx, y + dy);
      if (flip) g.scale(-1, 1);
      g.drawImage(picture, -size / 2, 0, size, size);
      g.restore();
    }
  }

  protected name(g: Pen, w: number, h: number, u: number, side: 0 | 1, who: CharacterId, tag: string, tall: boolean, foot: number): void {
    if (u < 0.08 && !this.calm) return;
    const k = this.calm ? 1 : overshoot((u - 0.08) / 0.2);
    const size = tall ? Math.min(66, w * 0.16) : h * 0.15;
    g.save();
    g.translate(side ? w - (tall ? 16 : w * 0.03) : tall ? 14 : w * 0.03, tall ? (side ? h * 0.925 - foot : h * 0.56 - 50) : h * 0.9 - foot);
    g.rotate(tall ? -Math.atan2(h * 0.14, w) : -0.07);
    g.scale(k, k);
    this.nameType(g, shout(who), size, { align: side ? 'right' : 'left', drop: PALETTE[who][2], fit: w * (tall ? 0.56 : 0.36), time: u }, side);
    this.tag(g, tag, size * 0.16, side, tall, GOLD);
    g.restore();
  }

  protected nameType(g: Pen, text: string, size: number, look: TypeLook, _side: 0 | 1): void {
    this.type(g, text, 0, 0, size, look);
  }

  protected tag(g: Pen, text: string, y: number, side: 0 | 1, tall: boolean, color: string): void {
    if (!text) return;
    g.font = headline(tall ? 16 : 22);
    const w = g.measureText(text).width + 22;
    const h = tall ? 24 : 32;
    g.transform(1, 0, -0.2, 1, 0, 0);
    g.fillStyle = color;
    g.fillRect(side ? -w : 0, y, w, h);
    g.fillStyle = INK;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(text, (side ? -w : 0) + 11, y + h / 2 + 1);
  }

  // ---------------------------------------------------------------- cut-ins

  /** 1 off screen, 0 in place. */
  protected inOut(u: number, len: number): number {
    return u < 0.1 ? 1 - easeOut(u / 0.1) : u > len - 0.12 ? clamp((u - len + 0.12) / 0.12) ** 2 : 0;
  }

  /** `r` is a box beside the lanes, or the band above them on a phone, never on them. */
  cutin(g: Pen, r: Box, who: CharacterId, u: number, o: CutinLook): void {
    const { x, y, w, h } = r;
    const [, , accent] = PALETTE[who];
    const { side, thin } = o;
    const f = side ? 1 : -1;
    const q = this.inOut(u, o.len);
    const lean = Math.min(26, h * 0.16);
    g.save();
    if (this.calm) g.globalAlpha = 1 - q;
    g.beginPath();
    g.rect(x - (side || thin ? 0 : 60), y - 14, w + (thin ? 0 : 60), h + 28);
    g.clip();
    if (!this.calm) g.translate(f * (w + 60) * q, 0);
    const panel = (k: number): Point[] => side
      ? [[x + lean * 0.4 - k * 1.3, y + lean - k], [x + w + 50, y - k], [x + w + 50, y + h - lean + k], [x + lean * 1.3 - k * 1.3, y + h + k]]
      : [[x - 50, y - k], [x + w - lean * 0.4 + k * 1.3, y + lean - k], [x + w - lean * 1.3 + k * 1.3, y + h + k], [x - 50, y + h - lean + k]];
    g.save();
    g.translate(-4 * f, 0);
    this.shape(g, panel(5));
    g.fillStyle = accent;
    g.fill();
    g.restore();
    this.shape(g, panel(2.5));
    g.fillStyle = CREAM;
    g.fill();
    g.save();
    this.shape(g, panel(-1));
    g.clip();
    this.field(g, who, x - 50, y - 6, w + 100, h + 12, u * 2.2, side ? -1 : 1);
    const cx = x + w * (thin ? (side ? 0.74 : 0.27) : side ? 0.58 : 0.42) - (this.calm ? 0 : f * u * 16);
    g.translate(cx, y + h * (thin ? 0.5 : o.close ? 0.42 : 0.44));
    if (side) g.scale(-1, 1);
    if (o.close) {
      const bust = this.art.get('bust', who);
      const size = thin ? h * 3 : Math.max(h * 1.9, w * 1.5);
      if (bust) g.drawImage(bust, -EYES[who][0] * size, -EYES[who][1] * size, size, size);
    } else {
      const strip = this.art.get('cut', who, o.outfit);
      const frame = this.calm ? 2 : u < 0.1 ? 0 : u < 0.2 ? 1 : 2;
      const size = thin ? h * 2.25 : Math.max(h * 1.42, w * 1.18);
      const cell = strip ? strip.naturalWidth / 4 : 0;
      // The last sixth of each frame is empty floor.
      if (strip) g.drawImage(strip, frame * cell, 0, cell, (strip.naturalHeight * 5) / 6, -FACE[who][0] * size, -FACE[who][1] * size, size, (size * 5) / 6);
    }
    g.restore();
    if (u > 0.05) {
      const zoom = this.calm ? 1 : mix(1.9, 1, easeOut((u - 0.05) / 0.12));
      const size = thin ? h * 0.52 : Math.min(h * 0.36, w * 0.34);
      const tx = thin ? (side ? x + 18 : x + w - 20) : side ? x + 22 : x + w - 24;
      const ty = y + h * (thin ? 0.66 : 0.9);
      const align = side ? 'left' : 'right';
      if (o.small) this.type(g, o.small, tx, ty - size * 0.84, Math.max(15, size * 0.3), { align, fill: INK, ink: GOLD, edge: 9, rot: f * -0.05 });
      this.type(g, o.word, tx, ty, size, { align, zoom, drop: accent, rot: f * -0.05, fill: o.close ? GOLD : CREAM, fit: w * (thin ? 0.5 : 0.82) });
    }
    g.restore();
  }

  /** The same slash carried on behind the lanes, on the stage's back wall. */
  streak(g: Pen, b: Box, who: Who, u: number, len: number, side: 0 | 1, depth: number, alpha: number): void {
    const q = this.inOut(u, len);
    const tilt = b.w * 0.08 * (side ? 1 : -1);
    const y = b.y + b.h * 0.15;
    const h = b.h * depth;
    const x = b.x + (this.calm ? 0 : (side ? 1 : -1) * q * b.w);
    g.save();
    g.globalAlpha *= alpha * (this.calm ? 1 - q : 1);
    this.shape(g, [[x, y - tilt], [x + b.w, y + tilt], [x + b.w, y + tilt + h], [x, y - tilt + h]]);
    g.clip();
    this.field(g, who, b.x, y - Math.abs(tilt), b.w, h + Math.abs(tilt) * 2, u * 2.2, side ? -1 : 1);
    g.restore();
  }

  // ---------------------------------------------------------------- callouts

  /** Huge type on the back wall, behind the dancer. Lines are split by a line break. */
  wall(g: Pen, b: Box, word: string, color: string, u: number, len: number): void {
    const alpha = Math.min(1, u / 0.08) * clamp((len - u) / 0.25);
    if (alpha <= 0) return;
    const zoom = this.calm ? 1 : mix(1.35, 1, easeOut(u / 0.16));
    const lines = word.split('\n');
    const size = b.w * 0.3;
    g.save();
    g.globalAlpha *= alpha;
    g.font = headline(size);
    lines.forEach((line, i) => {
      const fit = Math.min(1, (b.w * 0.92) / g.measureText(line).width);
      const y = b.y + b.h * 0.2 + size * (0.62 * (i + 0.3) + (lines.length > 1 ? 0 : 0.3));
      const look: TypeLook = { align: 'center', rot: -0.06, zoom, edge: 0 };
      this.type(g, line, b.x + b.w / 2, y, size * fit, { ...look, fill: color, alpha: 0.5 });
      this.type(g, line, b.x + b.w / 2, y, size * fit, { ...look, hollow: CREAM, alpha: 0.9 });
    });
    g.restore();
  }

  /** The same words on a plate in the score row, where they can be read at a glance. */
  plate(g: Pen, r: Box, text: string, color: string, u: number, len: number): void {
    const { x, y, w, h } = r;
    const q = this.inOut(u, len);
    g.save();
    if (this.calm) g.globalAlpha = 1 - q;
    else {
      g.beginPath();
      g.rect(x - 8, y - 12, w + 16, h + 24);
      g.clip();
      g.translate((u < len / 2 ? -1 : 1) * (w + 30) * q, 0);
    }
    const panel = (k: number): Point[] => [[x + 14 - k, y - k * 0.7], [x + w + k, y - k], [x + w - 14 + k, y + h + k], [x - k, y + h + k]];
    this.shape(g, panel(3));
    g.fillStyle = CREAM;
    g.fill();
    this.shape(g, panel(0));
    g.fillStyle = color;
    g.fill();
    const size = Math.min(34, h * 0.46);
    this.type(g, text.replace('\n', ' '), x + w / 2, y + h / 2 + size * 0.36, size, { align: 'center', fit: w - 34, edge: 7 });
    g.restore();
  }

  /** The new leader's colour sweeps the whole window from her side. `r` is the part to paint, `w` the window's width. */
  sweep(g: Pen, r: Box, w: number, side: 0 | 1, color: string, u: number, len: number): void {
    if (u > len) return;
    const p = this.calm ? 0.5 : easeOut((u / len) * 0.8);
    const cx = side ? w * (1 - p * 1.15) + w * 0.08 : w * p * 1.15 - w * 0.08;
    const reach = w * 0.34;
    const band = g.createLinearGradient(cx - reach, 0, cx + reach, 0);
    band.addColorStop(0, `${color}00`);
    band.addColorStop(0.5, color);
    band.addColorStop(1, `${color}00`);
    g.save();
    g.beginPath();
    g.rect(r.x, r.y, r.w, r.h);
    g.clip();
    g.transform(1, 0, -0.25, 1, r.h * 0.12, 0);
    g.globalAlpha *= (1 - u / len) * 0.75;
    g.fillStyle = band;
    g.fillRect(r.x - r.w, r.y, r.w * 3, r.h);
    g.restore();
  }

  // ---------------------------------------------------------------- last count

  count(g: Pen, b: Box, n: number, u: number, color: string): void {
    const size = Math.min(b.h * 0.82, b.w * 1.3);
    const y = b.y + b.h * 0.03 + size * 0.78;
    const look: TypeLook = { align: 'center', zoom: this.calm ? 1 : mix(1.5, 1, easeOut(u / 0.22)), edge: 0 };
    g.save();
    g.globalAlpha *= this.calm ? 1 : clamp(1.25 - u);
    this.type(g, String(n), b.x + b.w / 2, y, size, { ...look, fill: color, alpha: 0.7 });
    this.type(g, String(n), b.x + b.w / 2, y, size, { ...look, hollow: CREAM });
    g.restore();
  }

  /** The board's edge burning down. `left` runs from 1 to 0. */
  fuse(g: Pen, b: Box, left: number, color: string, u: number): void {
    const r = Math.min(22, b.w / 8);
    const long = 2 * (b.w + b.h - 4 * r) + 2 * Math.PI * r;
    g.save();
    g.lineWidth = 7 + (this.calm ? 0 : 5 * Math.max(0, 1 - u * 4));
    g.lineCap = 'round';
    g.beginPath();
    g.roundRect(b.x, b.y, b.w, b.h, r);
    g.strokeStyle = INK;
    g.stroke();
    g.setLineDash([long * clamp(left), long]);
    // A wide faint line under the bright one glows for less than a blurred shadow costs.
    const width = g.lineWidth;
    g.strokeStyle = color;
    g.globalAlpha *= 0.28;
    g.lineWidth = width * 2.6;
    g.stroke();
    g.globalAlpha /= 0.28;
    g.lineWidth = width;
    g.stroke();
    g.restore();
  }

  // ---------------------------------------------------------------- results

  /** The winner takes the screen, then the stamp lands. */
  results(g: Pen, w: number, h: number, t: number, o: ResultsLook): void {
    this.resultPage(g, w, h, t, {
      field: o.winner,
      seal: o.winner,
      good: o.win,
      stamp: o.stamp,
      rows: o.rows.map((row) => ({ label: row.label, value: row.value, bar: row.first ? CREAM : PALETTE[row.who][0], ink: row.first ? INK : CREAM })),
      star: (tall, shift) => {
        const size = tall ? Math.min(w * 1.62, h * 0.92) : h * 1.16;
        this.cutout(g, 'win', o.winner, w * (tall ? 0.5 : 0.29) + shift, h * (tall ? 0.035 : 0.06) - 0.08 * size, size, -1);
      },
      corner: (tall, a) => {
        const sad = o.loser && this.art.sticker('loss', o.loser);
        const size = tall ? w * 0.54 : h * (h < 500 ? 0.26 : 0.4);
        if (!sad) return;
        g.globalAlpha = a;
        g.drawImage(sad, (tall ? w * 1.08 : w * 1.02) - size + (1 - a) * 90, h * 0.985 - size * 0.955, size, size);
      },
    });
  }

  protected resultPage(
    g: Pen,
    w: number,
    h: number,
    t: number,
    o: {
      field: Who;
      /** Whose note shape the stamp has. */
      seal: CharacterId;
      good: boolean;
      edge?: string;
      stamp: string;
      rows: { label: string; value: number | string; bar: string; ink: string }[];
      star(tall: boolean, shift: number): void;
      corner(tall: boolean, alpha: number): void;
    },
  ): void {
    const tall = h > w;
    const u = t - RESULT_FLASH;
    g.save();
    if (u < 0) {
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
      g.restore();
      return;
    }
    const landed = t - STAMP_AT;
    const jolt = this.calm || landed < 0 ? 0 : Math.max(0, 1 - landed / 0.3) * 13;
    g.translate(Math.sin(t * 90) * jolt, Math.cos(t * 77) * jolt);
    this.field(g, o.field, -40, -40, w + 80, h + 80, u * 0.6, 1);
    o.star(tall, this.calm ? 0 : -w * 0.5 * (1 - easeOut(u / 0.2)));
    const edge = o.edge ?? CREAM;
    this.shape(g, [[-40, h * (tall ? 0.8 : 0.985)], [w + 40, h * (tall ? 0.74 : 0.9)], [w + 40, h + 40], [-40, h + 40]]);
    g.fillStyle = INK;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 5;
    g.stroke();
    if (u > 0.9) {
      g.save();
      o.corner(tall, easeOut((u - 0.9) / 0.25));
      g.restore();
    }
    const crowd = o.rows.length > 2;
    const rx = w * (tall ? 0.05 : 0.55);
    const rw = w * (tall ? 0.6 : 0.38);
    const ry = h * (tall ? 0.83 : 0.43);
    const rh = tall ? Math.min(44, h * (crowd ? 0.036 : 0.075)) : crowd ? 44 : 58;
    const counted = this.calm ? 1 : easeOut((u - 0.2) / 0.9);
    o.rows.forEach((row, i) => {
      const y = ry + i * (rh + (crowd ? 5 : 8));
      g.save();
      g.transform(1, 0, -0.2, 1, y * 0.2, 0);
      g.globalAlpha = easeOut((u - 0.15 - i * 0.08) / 0.15);
      g.fillStyle = row.bar;
      g.fillRect(rx, y, rw, rh);
      g.fillStyle = row.ink;
      g.textBaseline = 'middle';
      g.font = headline(tall ? Math.min(17, rh * 0.56) : 21);
      const labelFont = g.font;
      const words = (n: number): string => (typeof row.value === 'number' ? Math.floor(row.value * n).toLocaleString('en-US') : row.value);
      g.font = headline(tall ? Math.min(24, rh * 0.7) : Math.min(32, rh * 0.6));
      const room = rw - 44 - g.measureText(words(1)).width;
      g.textAlign = 'right';
      g.fillText(words(counted), rx + rw - 16, y + rh / 2 + 1);
      g.textAlign = 'left';
      g.font = labelFont;
      g.fillText(row.label, rx + 16, y + rh / 2 + 1, room);
      g.restore();
    });
    if (landed > 0) {
      const zoom = this.calm ? 1 : mix(2.7, 1, easeOut(landed / 0.13));
      const sw = w * (tall ? 0.8 : 0.39);
      const sh = sw * 0.33;
      const cx = w * (tall ? 0.47 : 0.735);
      const cy = h * (tall ? 0.64 : 0.24);
      const seal = (d: number): void => traceNotePath(g, 'character', o.seal, -sw / 2 - d, -sh / 2 - d, sw + d * 2, sh + d * 2);
      g.save();
      g.translate(cx, cy);
      g.rotate(tall ? -0.12 : -0.1);
      g.scale(zoom, zoom);
      g.globalAlpha = clamp(landed / 0.06);
      g.fillStyle = CREAM;
      seal(9);
      g.fill();
      g.fillStyle = o.good ? '#d1002f' : INK;
      seal(0);
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 3;
      seal(-9);
      g.stroke();
      this.stampType(g, o.stamp, sh * 0.17, sh * 0.5, { align: 'center', fit: sw * 0.7, edge: 0, time: t }, o.good);
      g.restore();
      this.shards(g, cx, cy, landed + 0.1, sw * 0.8, 18);
    }
    g.restore();
  }

  protected stampType(g: Pen, text: string, y: number, size: number, look: TypeLook, _good: boolean): void {
    this.type(g, text, 0, y, size, look);
  }
}
