import type { JudgementName } from '../rules/types';
import type { LookFrame, LookNote, LookTarget, PlayLook, Rect } from './index';
import { Mesh } from './mesh';
import { MISSED, Sprites, chevron, laneFade } from './sprites';

const TAU = Math.PI * 2;
const INK = '#02030c';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  fade: number;
  color: string;
}

/** Each lane's own shape, centred on 0,0: diamond, star, square, triangle. */
export function laneShape(g: CanvasRenderingContext2D, lane: number, r: number): void {
  g.beginPath();
  if (lane === 0) for (const [x, y] of [[-r, 0], [0, -r], [r, 0], [0, r]] as const) g.lineTo(x, y);
  else if (lane === 1) {
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      const q = i % 2 ? r * 0.5 : r * 1.05;
      g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
  } else if (lane === 2) g.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
  else for (const [x, y] of [[0, -r], [r, r * 0.72], [-r, r * 0.72]] as const) g.lineTo(x, y);
  g.closePath();
}

const radius = (n: { w: number; h: number }): number => Math.min(n.w, n.h * 1.7) * 0.5;

/** The board is a grid of light that bends with the music. */
export class GridLook implements PlayLook {
  readonly id = 'grid';
  readonly board = true;
  readonly ownSparks = false;
  private readonly mesh = new Mesh();
  private readonly sprites = new Sprites();
  private readonly bits: Bit[] = [];
  /** Notes seen this frame, which drag the grid along: x, y pairs. */
  private pulls: number[] = [];
  private hits: number[] = [];
  private around: { left: number; top: number; w: number; h: number } | null = null;
  private sidesAt = 0;
  private lastBeat = -1;
  private lift = 0;

  backdrop(f: LookFrame, playing: number): void {
    const { ctx, w, h } = f;
    // Wide screens share one grid between the stage and the gutters.
    if (this.around && performance.now() - this.sidesAt > 1000) this.around = null;
    const a = this.around;
    if (a) this.mesh.cover(a.left, a.top, a.w, a.h, 30);
    else this.mesh.cover(0, 0, w, h, 24);
    if (!f.still) {
      const beat = Math.floor(f.beat);
      if (beat !== this.lastBeat) {
        this.lastBeat = beat;
        this.mesh.push(w / 2, h * 0.4, beat % 4 ? 5 : 11, 260);
      }
      const { pulls } = this;
      this.mesh.run(f.dt, () => {
        for (let i = 0; i < pulls.length; i += 2) this.mesh.push(pulls[i]!, pulls[i + 1]!, -0.55, 74);
      });
    }
    this.pulls = [];
    this.lift = f.pulse * 0.25;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    this.mesh.draw(ctx, 0, 0, w, h, this.lift * (0.6 + 0.4 * playing));
    ctx.restore();
  }

  lane(f: LookFrame, lane: number, x: number, y: number, w: number, h: number, color: string, glow: number): void {
    const { ctx } = f;
    ctx.globalAlpha = Math.min(0.62, 0.13 + glow * 0.45);
    ctx.drawImage(laneFade(color), x, y, w, h);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#3b6bff';
    if (lane) ctx.fillRect(x - 4.5, y, 1, h);
    ctx.globalAlpha = 1;
  }

  note(f: LookFrame, n: LookNote): void {
    const { ctx } = f;
    const r = radius(n);
    const color = n.gone ? MISSED : n.color;
    if (!n.gone && !f.still) this.pulls.push(n.x, n.y);
    ctx.save();
    ctx.translate(n.x, n.y);
    if (!f.still) ctx.rotate([0, f.beat * 0.9, f.beat * 0.5, 0][n.lane] ?? 0);
    const size = r * 2.1;
    this.sprites.stamp(ctx, `n${n.lane}${color}${n.accent ?? ''}`, size, size, f.dpr, (g) => {
      laneShape(g, n.lane, r);
      g.fillStyle = INK;
      g.fill();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = color;
      for (const [width, alpha] of [[11, 0.16], [6, 0.35], [2.8, 1]] as const) {
        g.globalAlpha = alpha;
        g.lineWidth = width;
        g.stroke();
      }
      g.lineWidth = 1.2;
      g.strokeStyle = '#ffffff';
      g.stroke();
      laneShape(g, n.lane, r * 0.5);
      g.lineWidth = n.accent ? 3 : 1.5;
      g.strokeStyle = n.accent ?? color;
      g.stroke();
    });
    ctx.restore();
  }

  outline(ctx: CanvasRenderingContext2D, lane: number, x: number, y: number, w: number, h: number): void {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    laneShape(ctx, lane, radius({ w, h }));
    ctx.restore();
  }

  target(f: LookFrame, t: LookTarget): void {
    const { ctx } = f;
    const r = radius(t);
    const lit = t.miss > 0.08 ? 0 : Math.max(t.glow, t.pressed ? 0.7 : 0);
    const color = t.miss > 0.08 ? MISSED : t.color;
    const size = r * 2.1;
    ctx.translate(t.x, t.y);
    this.sprites.stamp(ctx, `t${t.lane}${color}`, size, size, f.dpr, (g) => {
      laneShape(g, t.lane, r);
      g.fillStyle = color;
      g.globalAlpha = 0.12;
      g.fill();
      g.strokeStyle = color;
      for (const [width, alpha] of [[12, 0.12], [6, 0.25], [2.6, 0.9]] as const) {
        g.globalAlpha = alpha;
        g.lineWidth = width;
        g.stroke();
      }
      g.strokeStyle = '#ffffff';
      g.globalAlpha = 0.6;
      g.lineWidth = 1;
      g.stroke();
      chevron(g, t.lane, t.h * 0.17);
      g.globalAlpha = 0.9;
      g.lineWidth = 2.2;
      g.stroke();
    });
    if (lit > 0.03) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, lit);
      this.sprites.stamp(ctx, `g${t.lane}${color}`, size, size, f.dpr, (g) => {
        laneShape(g, t.lane, r);
        g.fillStyle = color;
        g.globalAlpha = 0.45;
        g.fill();
        g.strokeStyle = color;
        g.globalAlpha = 0.3;
        g.lineWidth = 14;
        g.stroke();
        g.lineWidth = 7;
        g.stroke();
        g.strokeStyle = '#ffffff';
        g.globalAlpha = 0.6;
        g.lineWidth = 1.4;
        g.stroke();
      });
    }
  }

  hit(_lane: number, x: number, y: number, color: string, judgement: JudgementName, still: boolean): void {
    if (still) return;
    if (judgement === 'miss') {
      this.mesh.push(x, y, -14, 150);
      return;
    }
    const force = judgement === 'perfect' ? 1 : judgement === 'great' ? 0.75 : 0.5;
    this.mesh.push(x, y, 25 * force, 200);
    this.hits.push(x, y);
    const count = Math.round(24 * force);
    for (let i = 0; i < count && this.bits.length < 200; i++) {
      const a = Math.random() * TAU;
      const v = 160 + 520 * Math.random();
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 1, fade: 1 / (0.45 + 0.5 * Math.random()), color: i % 6 ? color : '#ffffff' });
    }
  }

  /** Long sparks cross the whole board and bounce off its edges. */
  front(f: LookFrame): void {
    const { ctx, w, h, dt } = f;
    // Two lanes at once send one wide wave.
    if (this.hits.length > 2) this.mesh.push(w / 2, this.hits[1]!, 34, 340);
    this.hits = [];
    const { bits } = this;
    if (!bits.length) return;
    const drag = Math.exp(-1.7 * dt);
    let kept = 0;
    for (const p of bits) {
      p.t -= dt * p.fade;
      if (p.t <= 0) continue;
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;
      p.x = Math.max(0, Math.min(w, p.x));
      p.y = Math.max(0, Math.min(h, p.y));
      bits[kept++] = p;
    }
    bits.length = kept;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of bits) {
      ctx.strokeStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.08, p.y - p.vy * 0.08);
      ctx.globalAlpha = p.t * 0.25;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.globalAlpha = p.t;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  sideBack(ctx: CanvasRenderingContext2D, view: { w: number; h: number }, stage: Rect): void {
    // The stage draws the shared grid from its own corner, so the area is kept in its coordinates.
    this.around = { left: -Math.round(stage.left), top: -Math.round(stage.top), w: view.w, h: view.h };
    this.sidesAt = performance.now();
    const x = Math.round(stage.left);
    const y = Math.round(stage.top);
    const edge = Math.round(stage.right);
    ctx.save();
    for (const [from, to] of [[0, x], [edge, view.w]] as const) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(from, 0, to - from, view.h);
      ctx.clip();
      ctx.fillStyle = INK;
      ctx.fillRect(from, 0, to - from, view.h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y);
      this.mesh.draw(ctx, from - x, -y, to - x, view.h - y, this.lift);
      ctx.restore();
    }
    ctx.restore();
  }

  sideFront(): void {}

  clear(): void {
    this.bits.length = 0;
    this.pulls = [];
    this.hits = [];
  }
}
