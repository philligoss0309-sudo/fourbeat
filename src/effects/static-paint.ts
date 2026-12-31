/**
 * The same effects refitted for Tour. Static's panels are torn and red; hers are clean slants.
 * Static is the game's own neon line art, never a repainted dancer.
 */
import type { CharacterId } from '../dancers/characters';
import type { FoeId } from '../tour/fight';
import { FOE_IDS } from '../tour/fight';
import { NeonFigure } from '../tour/figure';
import { drawFoe } from '../tour/neon/takes';
import { ACID, CREAM, EYES, GOLD, INK, PALETTE, RED, TOP } from './art';
import { clamp, easeOut, Fx, headline, mix, scatter, shout, type Box, type CutinLook, type Pen, type Point, type SplashLook, type TypeLook, type Who } from './paint';

const DARK = '#3a0410';
/** Figure height in the drawing's own units, as in tour/figure.ts. */
const TALL = 800;

export interface StopLook {
  win: boolean;
  you: CharacterId;
  /** Whoever Static had at this stop. */
  rival: CharacterId | null;
  /** Her signal came back. */
  saved: boolean;
  stamp: string;
  rows: readonly (readonly [string, number | string])[];
}

export class TourFx extends Fx {
  /** The headliner is only half taken, so half of her is still painted. */
  headliner = false;
  private readonly figure = new NeonFigure();
  private readonly talker = new NeonFigure();
  private readonly foes = new Map<string, HTMLCanvasElement>();
  private darkness: HTMLCanvasElement | null = null;

  /** One enemy on her own small canvas, in her own colours or all in one. */
  private foe(name: FoeId, color = ''): HTMLCanvasElement {
    const key = name + color;
    let c = this.foes.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 260;
    const g = c.getContext('2d')!;
    g.lineCap = g.lineJoin = 'round';
    drawFoe(g, name, 130, 130, 1.75);
    if (color) {
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, 260, 260);
    }
    this.foes.set(key, c);
    return c;
  }

  override field(g: Pen, who: Who, x: number, y: number, w: number, h: number, t: number, dir: 1 | -1): void {
    if (who !== 'static') {
      super.field(g, who, x, y, w, h, t, dir);
      return;
    }
    const wash = g.createLinearGradient(x, y, x + w * 0.25, y + h);
    wash.addColorStop(0, '#8f0a24');
    wash.addColorStop(0.5, '#5a0418');
    wash.addColorStop(1, '#16030b');
    g.fillStyle = wash;
    g.fillRect(x, y, w, h);
    const s = Math.max(54, Math.min(w, h) * 0.24);
    const roll = this.calm ? 0 : Math.floor(t * 9);
    const base = g.globalAlpha;
    g.save();
    g.globalAlpha = base * 0.55;
    const drift = (this.calm ? 0 : t * 26 * dir) % (s * 5.4);
    for (let j = 0; j * s * 1.1 < h + s; j += 1) {
      for (let i = -4; i * s * 1.35 < w + s * 5; i += 1) {
        const px = x + i * s * 1.35 + (j & 1) * s * 0.67 + drift - s * 1.35;
        if (px > x - s && px < x + w) g.drawImage(this.foe(FOE_IDS[(i + j * 3 + 8) & 3]!, '#2a0410'), px, y + j * s * 1.1 - s * 0.2, s, s);
      }
    }
    for (let i = 0; i < 15; i += 1) {
      g.globalAlpha = base * (0.3 + scatter(i) * 0.35);
      g.fillStyle = i % 4 ? RED : ACID;
      const long = w * (0.08 + scatter(i * 5 + roll) * 0.34);
      g.fillRect(x + scatter(i * 3 + roll) * w - long / 2, y + scatter(i * 7 + (roll >> 1)) * h, long, 2 + scatter(i + roll) * (h > 300 ? 7 : 3));
    }
    g.restore();
  }

  /** A panel with torn top and bottom edges. */
  private torn(x: number, y: number, w: number, h: number, lean: number, u: number, k = 0): Point[] {
    const n = Math.max(9, Math.round(w / 24));
    const roll = this.calm ? 0 : Math.floor(u * 11);
    const points: Point[] = [];
    const tooth = (i: number): number => (i % 2 ? (w / n) * 0.5 : 0);
    for (let i = 0; i <= n; i += 1) points.push([x + (w * i) / n + tooth(i), y + lean * (1 - i / n) - k + (scatter(i * 5 + roll) - 0.5) * 9]);
    points.push([x + w + k + 8, y + h * 0.5]);
    for (let i = n; i >= 0; i -= 1) points.push([x + (w * i) / n - tooth(i), y + h - (lean * i) / n + k + (scatter(i * 9 + roll + 40) - 0.5) * 9]);
    points.push([x - k - 8, y + h * 0.5]);
    return points;
  }

  /** Words drawn three times and slipping sideways, for anything Static says. */
  private slip(g: Pen, text: string, x: number, y: number, size: number, o: TypeLook = {}): void {
    const j = this.calm ? 3 : 3 + scatter(Math.floor((o.time ?? 0) * 13)) * size * 0.1;
    this.type(g, text, x - j, y, size, { ...o, fill: RED, edge: 0, alpha: 0.9 });
    this.type(g, text, x + j, y, size, { ...o, fill: ACID, edge: 0, alpha: 0.9 });
    this.type(g, text, x, y, size, o);
  }

  /** A soft dark patch, so thin neon lines read on a busy field. */
  private shadow(g: Pen, x: number, y: number, r: number): void {
    let c = this.darkness;
    if (!c) {
      c = this.darkness = document.createElement('canvas');
      c.width = c.height = 128;
      const pen = c.getContext('2d')!;
      const soft = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
      soft.addColorStop(0, '#0a0206f0');
      soft.addColorStop(0.6, '#0a0206a8');
      soft.addColorStop(1, '#0a020600');
      pen.fillStyle = soft;
      pen.fillRect(0, 0, 128, 128);
    }
    g.drawImage(c, x - r, y - r, r * 2, r * 2);
  }

  private pose(figure: NeonFigure, who: CharacterId, take: 'static' | 'signs', hold: number, height: number, beat: number, front: boolean): void {
    figure.paint({ who, take, hold, beat: this.calm ? 1 : beat, still: this.calm, front }, height, performance.now());
  }

  // ---------------------------------------------------------------- the stop's opening

  override splash(g: Pen, w: number, h: number, t: number, o: SplashLook): void {
    this.pose(this.figure, o.rival, 'static', 1, Math.min(880, (h > w ? w * 1.7 : h) * 1.5), t * 1.7, true);
    super.splash(g, w, h, t, o);
  }

  protected override card(g: Pen, w: number, h: number, u: number, who: CharacterId, side: 0 | 1, slope: number, tall: boolean): void {
    if (!side) {
      super.card(g, w, h, u, who, side, slope, tall);
      return;
    }
    const mid = h * 0.735;
    const half = h * (tall ? 0.165 : 0.2);
    const rise = (w / 2) * slope;
    const n = 26;
    const roll = this.calm ? 0 : Math.floor(u * 11);
    const band = (k: number): Point[] => {
      const points: Point[] = [];
      for (let i = 0; i <= n; i += 1) points.push([-40 + ((w + 80) * i) / n, mid - half - k + rise - (2 * rise * i) / n + (scatter(i * 5 + roll) - 0.5) * 16]);
      for (let i = n; i >= 0; i -= 1) points.push([-40 + ((w + 80) * i) / n, mid + half + k + rise - (2 * rise * i) / n + (scatter(i * 9 + roll) - 0.5) * 16]);
      return points;
    };
    g.save();
    if (!this.calm) g.translate(w * 1.1 * (1 - easeOut(u / 0.16)), 0);
    this.shape(g, band(12));
    g.fillStyle = ACID;
    g.fill();
    this.shape(g, band(6));
    g.fillStyle = RED;
    g.fill();
    this.shape(g, band(0));
    g.clip();
    const top = mid - half - rise;
    const deep = half * 2 + rise * 2;
    this.field(g, 'static', -40, top, w + 80, deep, u, 1);
    const fx = w * (tall ? 0.7 : 0.74);
    const zoom = half / (tall ? 62 : 66);
    if (this.headliner) {
      const bust = this.art.get('bust', who);
      const size = half * (tall ? 3.3 : 3.5);
      const cut = fx - size * 0.015;
      if (bust) g.drawImage(bust, fx - EYES[who][0] * size, mid - EYES[who][1] * size, size, size);
      g.save();
      this.tear(g, cut, top, deep, w, u);
      g.fillStyle = '#12030ad0';
      g.fillRect(0, 0, w, h);
      this.figure.face(g, fx, mid + half * 0.1, zoom);
      g.restore();
      this.rip(g, cut, top, deep, u);
    } else {
      this.shadow(g, fx, mid, half * 2.1);
      this.figure.face(g, fx - (this.calm ? 0 : Math.min(u, 3) * w * 0.02), mid + half * 0.04, zoom);
    }
    const rot = -Math.atan2(rise * 2, w);
    const size = half * (tall ? 0.5 : 0.95);
    const y = mid + half * (tall ? 0.66 : 0.42) + rise * 0.8;
    this.type(g, this.headliner ? 'HEADLINER' : 'STATIC', w * 0.035, y - size * 0.98, size * 0.46, { rot, fill: INK, ink: ACID, edge: size * 0.12 });
    this.slip(g, shout(who), w * 0.03, y, size, { rot, fit: w * (tall ? 0.5 : 0.46), drop: DARK, time: u });
    g.restore();
  }

  private edge(x: number, y: number, h: number, u: number, i: number): Point {
    const roll = this.calm ? 0 : Math.floor(u * 8);
    return [x + (scatter(i * 7 + roll) - 0.5) * 26 - (i / 14 - 0.5) * 22, y + (h * i) / 14];
  }

  /** Keep only what is right of the torn line. */
  private tear(g: Pen, x: number, y: number, h: number, w: number, u: number): void {
    g.beginPath();
    g.moveTo(x + w * 2, y - 40);
    for (let i = 0; i <= 14; i += 1) g.lineTo(...this.edge(x, y, h, u, i));
    g.lineTo(x + w * 2, y + h + 40);
    g.closePath();
    g.clip();
  }

  private rip(g: Pen, x: number, y: number, h: number, u: number): void {
    for (const [dx, color, width] of [[-3, RED, 5], [3, ACID, 3], [0, CREAM, 2.5]] as const) {
      g.beginPath();
      for (let i = 0; i <= 14; i += 1) {
        const [px, py] = this.edge(x, y, h, u, i);
        g.lineTo(px + dx, py);
      }
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
  }

  protected override half(g: Pen, w: number, h: number, u: number, side: 0 | 1, who: CharacterId, tall: boolean): void {
    if (!side) {
      super.half(g, w, h, u, side, who, tall);
      return;
    }
    const top = tall ? h * 0.42 : 0;
    const deep = tall ? h * 0.58 : h;
    this.field(g, 'static', -40, top - 40, w + 80, deep + 80, u, 1);
    const cx = w * (tall ? 0.42 : 0.77) + (this.calm ? 0 : w * 0.16 * (1 - easeOut(u / 0.22)) + Math.min(u, 5) * 7);
    this.shadow(g, cx, top + deep * 0.5, deep * 0.66);
    const zoom = (h * (tall ? 0.72 : 1.12)) / TALL;
    const fy = top + h * (tall ? 0.2 : 0.26);
    if (!this.headliner) {
      this.figure.face(g, cx, fy, zoom);
      return;
    }
    const pose = this.art.sticker('pose', who);
    const size = h * (tall ? 0.82 : 1.42);
    const cut = cx - w * 0.01;
    if (pose) g.drawImage(pose, cx - size / 2, top + h * (tall ? 0.085 : 0.05) - TOP[who] * size, size, size);
    g.save();
    this.tear(g, cut, top - 60, deep + 120, w, u);
    this.field(g, 'static', -40, top - 40, w + 80, deep + 80, u, 1);
    this.shadow(g, cx, top + deep * 0.5, deep * 0.66);
    this.figure.face(g, cx, fy, zoom);
    g.restore();
    this.rip(g, cut, top - 60, deep + 120, u);
  }

  protected override nameType(g: Pen, text: string, size: number, look: TypeLook, side: 0 | 1): void {
    if (side) this.slip(g, text, 0, 0, size, { ...look, drop: DARK });
    else super.nameType(g, text, size, look, side);
  }

  protected override tag(g: Pen, text: string, y: number, side: 0 | 1, tall: boolean, color: string): void {
    super.tag(g, text, y, side, tall, side ? ACID : color);
  }

  // ---------------------------------------------------------------- enemies

  /** An enemy arrives: a torn panel from Static's side with its name and its trick. */
  arrive(g: Pen, r: Box, name: FoeId, trick: string, u: number, len: number, thin: boolean): void {
    const { x, y, w, h } = r;
    const q = this.inOut(u, len);
    const lean = Math.min(22, h * 0.12);
    const left = thin ? x - 20 : x + 6;
    const wide = w + 40;
    g.save();
    if (this.calm) g.globalAlpha = 1 - q;
    g.beginPath();
    g.rect(x - 14, y - 16, w + 80, h + 32);
    g.clip();
    if (!this.calm) g.translate((w + 60) * q, 0);
    this.shape(g, this.torn(left, y, wide, h, lean, u, 6));
    g.fillStyle = ACID;
    g.fill();
    this.shape(g, this.torn(left, y, wide, h, lean, u, 3));
    g.fillStyle = RED;
    g.fill();
    g.save();
    this.shape(g, this.torn(left, y, wide, h, lean, u));
    g.clip();
    this.field(g, 'static', left, y - 8, wide, h + 16, u * 2, 1);
    const s = (thin ? h * 1.12 : Math.min(h * 0.82, w * 0.8)) * (this.calm ? 1 : mix(1.5, 1, easeOut((u - 0.04) / 0.14)));
    const fx = thin ? x + w - h * 0.62 : x + w * 0.52;
    const fy = y + h * (thin ? 0.5 : 0.36);
    const shake = this.calm ? 0 : Math.sin(u * 40) * 3 * Math.max(0, 1 - u * 2);
    g.fillStyle = '#0a0206cc';
    g.beginPath();
    g.arc(fx, fy, s * 0.47, 0, Math.PI * 2);
    g.fill();
    g.drawImage(this.foe(name), fx - s / 2 + shake, fy - s / 2, s, s);
    g.restore();
    if (u > 0.05) {
      const size = thin ? h * 0.46 : Math.min(h * 0.26, w * 0.27);
      const tx = x + (thin ? 18 : 26);
      const ty = y + h * (thin ? 0.58 : 0.8);
      this.slip(g, name.toUpperCase(), tx, ty, size, { zoom: this.calm ? 1 : mix(1.8, 1, easeOut((u - 0.05) / 0.12)), rot: -0.035, drop: DARK, time: u });
      this.type(g, trick, tx, ty + h * (thin ? 0.29 : 0.125), thin ? 17 : 18, { rot: -0.035, fill: INK, ink: ACID, edge: 8, fit: w * (thin ? 0.66 : 0.86), skew: -0.15 });
    }
    g.restore();
  }

  /** The enemy breaks: her cut-in, with the enemy in two halves flying off it. */
  pop(g: Pen, r: Box, who: CharacterId, foe: FoeId, u: number, o: Pick<CutinLook, 'len' | 'thin'>): void {
    this.cutin(g, r, who, u, { ...o, side: 0, close: true, word: 'POP!', small: foe.toUpperCase() });
    const t = clamp(u / 0.6);
    if (this.calm || t >= 1) return;
    const { x, y, w, h } = r;
    const s = o.thin ? h * 1.1 : h * 0.5;
    for (const f of [-1, 1]) {
      g.save();
      g.beginPath();
      g.rect(x - 60, y - 20, w + 80, h + 40);
      g.clip();
      g.translate(x + w * (o.thin ? 0.52 : 0.7) + f * t * s * 0.9, y + h * (o.thin ? 0.4 : 0.22) + t * t * h * 0.7 - t * h * 0.2);
      g.rotate(f * t * 1.6);
      g.globalAlpha = 1 - t * t;
      g.beginPath();
      g.rect(f < 0 ? -s : 0, -s, s, s * 2);
      g.clip();
      g.drawImage(this.foe(foe), -s / 2, -s / 2, s, s);
      g.restore();
    }
  }

  /** One line from the other dancer: from Static, or from herself once she is back. */
  quote(g: Pen, r: Box, who: CharacterId, bad: boolean, text: string, u: number, len: number, beat: number): void {
    const { x, y, w, h } = r;
    const q = this.inOut(u, len);
    g.save();
    if (this.calm) g.globalAlpha = 1 - q;
    g.beginPath();
    g.rect(x - 8, y - 14, w + 60, h + 28);
    g.clip();
    if (!this.calm) g.translate((w + 50) * q, 0);
    const panel = (k: number): Point[] => bad ? this.torn(x + 4, y + 3, w + 30, h - 6, 5, u, k) : [[x + 10 - k * 1.2, y + 4 - k], [x + w + 40, y - k], [x + w + 40, y + h + k], [x - k * 1.2, y + h - 3 + k]];
    this.shape(g, panel(5));
    g.fillStyle = bad ? ACID : PALETTE[who][2];
    g.fill();
    this.shape(g, panel(2.5));
    g.fillStyle = bad ? RED : CREAM;
    g.fill();
    this.shape(g, panel(0));
    g.clip();
    this.field(g, bad ? 'static' : who, x, y - 8, w + 40, h + 16, u, 1);
    const fw = Math.min(h * 1.05, w * 0.33);
    g.save();
    g.beginPath();
    g.rect(x, y - 10, fw + 6, h + 20);
    g.clip();
    if (bad) {
      g.fillStyle = '#0a0206b8';
      g.fillRect(x, y - 8, fw + 6, h + 16);
      this.pose(this.talker, who, 'static', this.headliner ? 0.7 : 1, Math.min(760, h * 6), beat, true);
      this.talker.face(g, x + fw * 0.52, y + h * 0.52, h / 175);
    } else {
      const bust = this.art.get('bust', who);
      const z = h * 1.75;
      if (bust) g.drawImage(bust, x + fw * 0.52 - EYES[who][0] * z, y + h * 0.5 - EYES[who][1] * z, z, z);
    }
    g.restore();
    const tx = x + fw + 14;
    const tw = w - fw - 26;
    g.fillStyle = 'rgba(7,5,15,.72)';
    g.fillRect(x + fw + 4, y - 8, w, h + 16);
    let size = w > 330 ? 19 : 17;
    let lines = this.wrap(g, text, tw, size);
    while (lines.length * size * 1.22 + 24 > h - 12 && size > 13) lines = this.wrap(g, text, tw, --size);
    const ty = y + (h - lines.length * size * 1.22 - 22) / 2 + 14;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = headline(15);
    g.fillStyle = bad ? ACID : GOLD;
    const name = shout(who);
    g.fillText(`${bad && !this.headliner ? 'Static ' : ''}${name[0]}${name.slice(1).toLowerCase()}`, tx, ty);
    g.font = `600 ${size}px Outfit,sans-serif`;
    g.fillStyle = '#fff';
    lines.forEach((line, i) => {
      const jump = bad && !this.calm && scatter(Math.floor(u * 12) * 3 + i) > 0.9 ? 4 : 0;
      g.fillText(line, tx + jump, ty + 8 + size * (1.22 * (i + 1) - 0.22));
    });
    g.restore();
  }

  private wrap(g: Pen, text: string, width: number, size: number): string[] {
    g.font = `600 ${size}px Outfit,sans-serif`;
    const lines = [''];
    for (const word of text.split(' ')) {
      const last = lines[lines.length - 1]!;
      const longer = `${last} ${word}`.trim();
      if (last && g.measureText(longer).width > width) lines.push(word);
      else lines[lines.length - 1] = longer;
    }
    return lines;
  }

  // ---------------------------------------------------------------- the stop's result

  stop(g: Pen, w: number, h: number, t: number, o: StopLook): void {
    const { you, rival, win } = o;
    if (rival) this.pose(this.figure, rival, win ? 'signs' : 'static', 1, Math.min(880, h * 1.2), t * 1.8, false);
    this.resultPage(g, w, h, t, {
      field: win ? you : 'static',
      seal: you,
      good: win,
      edge: win ? CREAM : RED,
      stamp: o.stamp,
      rows: o.rows.map(([label, value], i) => ({ label, value, bar: i ? (win ? PALETTE[you][0] : '#5a0418') : CREAM, ink: i ? CREAM : INK })),
      star: (tall, shift) => {
        if (win) {
          const size = tall ? Math.min(w * 1.62, h * 0.92) : h * 1.16;
          this.cutout(g, 'win', you, w * (tall ? 0.5 : 0.29) + shift, h * (tall ? 0.035 : 0.06) - 0.08 * size, size, -1);
        } else if (rival) {
          const cx = w * (tall ? 0.5 : 0.28) + shift;
          this.shadow(g, cx, h * 0.42, h * 0.55);
          this.figure.draw(g, cx, h * (tall ? 0.8 : 1.04), h * (tall ? 0.72 : 0.95), 1);
        }
      },
      corner: (tall, a) => {
        if (win) {
          if (rival && o.saved) this.figure.draw(g, w * (tall ? 0.845 : 0.955), h * 0.985, h * (tall ? 0.25 : 0.3), a);
          return;
        }
        const sad = this.art.sticker('loss', you);
        const size = tall ? w * 0.5 : h * 0.42;
        g.globalAlpha = a;
        if (sad) g.drawImage(sad, (tall ? w * 1.07 : w * 1.02) - size, h * 0.985 - size * 0.955, size, size);
      },
    });
  }

  protected override stampType(g: Pen, text: string, y: number, size: number, look: TypeLook, good: boolean): void {
    if (good) super.stampType(g, text, y, size, look, good);
    else this.slip(g, text, 0, y, size, look);
  }
}
