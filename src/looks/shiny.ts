import type { JudgementName } from '../rules/types';
import { LookClock, type LookFrame, type LookNote, type LookTarget, type PlayLook } from './index';
import { trackingLoss } from './miss';
import { World, type Tones } from './worlds';
import { MISSED, Sprites, chevron, laneFade } from './sprites';

const TAU = Math.PI * 2;

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  turn: number;
  color: string;
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const q = i % 2 ? r * 0.32 : r;
    ctx.lineTo(x + Math.cos(turn + (i * Math.PI) / 4) * q, y + Math.sin(turn + (i * Math.PI) / 4) * q);
  }
  ctx.fill();
}

/** What Chrome video and Candy phone share: glossy notes on dark lanes over a world of their own. */
abstract class ShinyLook implements PlayLook {
  abstract readonly id: 'chrome' | 'flip';
  readonly board = true;
  readonly ownSparks = true;
  private readonly sprites = new Sprites();
  protected readonly bits: Bit[] = [];
  /** How far the light top of a note reaches down. */
  protected abstract readonly gloss: number;

  protected abstract corner(h: number): number;
  protected abstract arrow(g: CanvasRenderingContext2D, lane: number, h: number): void;
  protected abstract bit(ctx: CanvasRenderingContext2D, b: Bit): void;

  private readonly clock = new LookClock();
  private made: World | null = null;

  private get world(): World {
    return (this.made ??= new World(this.id));
  }

  backdrop(f: LookFrame): void {
    this.world.stage(f.ctx, f.w, f.h, this.clock.read(f), f.tones);
  }

  floor(g: CanvasRenderingContext2D, w: number, h: number, tones: Tones): boolean {
    return this.world.floor(g, w, h, tones);
  }

  shade(g: CanvasRenderingContext2D, w: number, h: number, step: number, playing: number): void {
    this.world.shade(g, w, h, step);
    g.globalAlpha = 0.22 * playing;
    g.fillStyle = '#030206';
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }

  lane(f: LookFrame, _lane: number, x: number, y: number, w: number, h: number, color: string, glow: number): void {
    const { ctx } = f;
    ctx.globalAlpha = 0.36;
    ctx.fillStyle = '#030206';
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = Math.min(0.6, 0.12 + glow * 0.45);
    laneFade(ctx, color, x, y, w, h, f.dpr);
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
    ctx.globalAlpha = 1;
  }

  note(f: LookFrame, n: LookNote): void {
    const { ctx } = f;
    const { w, h } = n;
    const color = n.gone ? MISSED : n.color;
    ctx.save();
    ctx.translate(n.x, n.y);
    this.sprites.stamp(ctx, `n${n.lane}${color}${n.accent ?? ''}${n.double}`, w, h, f.dpr, (g) => {
      const box = (dy: number): void => {
        g.beginPath();
        g.roundRect(-w / 2, -h / 2 + dy, w, h, this.corner(h));
      };
      box(4);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fill();
      if (n.double) {
        box(0);
        g.strokeStyle = 'rgba(255,255,255,.4)';
        g.lineWidth = 9;
        g.stroke();
      }
      const shine = g.createLinearGradient(0, -h / 2, 0, h / 2);
      shine.addColorStop(0, '#ffffff');
      shine.addColorStop(this.gloss, color);
      shine.addColorStop(1, color);
      box(0);
      g.fillStyle = shine;
      g.fill();
      g.lineWidth = n.accent ? 4 : 2.5;
      g.strokeStyle = n.accent ?? '#ffffff';
      g.stroke();
      this.arrow(g, n.lane, h);
    });
    ctx.restore();
  }

  outline(ctx: CanvasRenderingContext2D, _lane: number, x: number, y: number, w: number, h: number): void {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, this.corner(h));
  }

  target(f: LookFrame, t: LookTarget): void {
    const { ctx } = f;
    const { w, h } = t;
    const missed = t.miss > 0.08;
    const color = missed ? MISSED : t.color;
    const lit = missed ? 0 : Math.max(t.glow, t.pressed ? 0.7 : 0);
    ctx.translate(t.x, t.y);
    this.sprites.stamp(ctx, `t${t.lane}${color}`, w, h, f.dpr, (g) => {
      g.beginPath();
      g.roundRect(-w / 2, -h / 2, w, h, this.corner(h));
      g.fillStyle = 'rgba(3,2,6,.6)';
      g.fill();
      g.strokeStyle = color;
      g.globalAlpha = 0.3;
      g.lineWidth = 8;
      g.stroke();
      g.globalAlpha = 1;
      g.lineWidth = 3;
      g.stroke();
      chevron(g, t.lane, h * 0.17);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.6;
      g.stroke();
    });
    if (lit > 0.03) {
      ctx.globalAlpha = Math.min(1, lit);
      this.sprites.stamp(ctx, `g${t.lane}${color}`, w, h, f.dpr, (g) => {
        g.beginPath();
        g.roundRect(-w / 2, -h / 2, w, h, this.corner(h));
        g.fillStyle = color;
        g.globalAlpha = 0.6;
        g.fill();
        g.strokeStyle = '#ffffff';
        g.globalAlpha = 0.9;
        g.lineWidth = 3;
        g.stroke();
        g.strokeStyle = color;
        g.globalAlpha = 0.35;
        g.lineWidth = 14;
        g.stroke();
      });
    }
  }

  hit(_lane: number, x: number, y: number, color: string, judgement: JudgementName, still: boolean): void {
    if (still || judgement === 'miss') return;
    const count = judgement === 'perfect' ? 16 : 9;
    for (let i = 0; i < count && this.bits.length < 160; i++) {
      const a = Math.random() * TAU;
      const v = 90 + 260 * Math.random();
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130, t: 1, turn: a, color: i % 3 ? color : '#ffffff' });
    }
  }

  front(f: LookFrame): void {
    const { ctx, dt } = f;
    const { bits } = this;
    if (!bits.length) return;
    const drag = Math.exp(-2.4 * dt);
    let kept = 0;
    ctx.save();
    for (const p of bits) {
      p.t -= dt * 1.7;
      if (p.t <= 0) continue;
      p.vx *= drag;
      p.vy = p.vy * drag + 620 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      bits[kept++] = p;
      ctx.globalAlpha = Math.min(1, p.t * 1.6);
      ctx.fillStyle = p.color;
      this.bit(ctx, p);
    }
    bits.length = kept;
    ctx.restore();
  }

  sideBack(): void {}

  sideFront(): void {}

  clear(): void {
    this.bits.length = 0;
  }
}

export class ChromeLook extends ShinyLook {
  readonly id = 'chrome';
  protected readonly gloss = 0.45;

  protected corner(h: number): number {
    return h * 0.32;
  }

  protected arrow(g: CanvasRenderingContext2D, lane: number, h: number): void {
    chevron(g, lane, h * 0.2);
    g.strokeStyle = '#120a1c';
    g.lineWidth = 4.5;
    g.stroke();
  }

  protected bit(ctx: CanvasRenderingContext2D, b: Bit): void {
    star(ctx, b.x, b.y, 4 + 8 * b.t, b.turn);
  }

  damage(f: LookFrame): void {
    trackingLoss(f);
  }
}

export class FlipLook extends ShinyLook {
  readonly id = 'flip';
  protected readonly gloss = 0.3;

  protected corner(h: number): number {
    return h / 2;
  }

  protected arrow(g: CanvasRenderingContext2D, lane: number, h: number): void {
    chevron(g, lane, h * 0.2);
    g.strokeStyle = 'rgba(0,0,0,.35)';
    g.lineWidth = 7;
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.stroke();
  }

  /** Square dots that snap to a coarse grid, like an old phone screen. */
  protected bit(ctx: CanvasRenderingContext2D, b: Bit): void {
    ctx.fillRect(Math.round(b.x / 4) * 4, Math.round(b.y / 4) * 4, 7, 7);
  }
}
