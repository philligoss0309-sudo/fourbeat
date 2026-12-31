/**
 * The neon cast behind a normal song: two backup dancers, phone charms, and lights around the lead.
 * They start dim and build with the streak. A break takes them back to dim. The painted dancer never changes.
 * Desktop: the dancers stand in the side gutters. Phone: they stand in the stage, behind the lead.
 */
import { CHARACTERS, type CharacterId } from '../dancers/characters';
import type { StageScene } from './render';
import { GlowSheet, NeonFigure } from '../tour/figure';
import { live } from '../tour/neon/cast';
import { charmHeight, chibi, strapColors } from '../tour/neon/chibi';
import { SIGN, WING, flat, tube, type Take, type Tube } from '../tour/neon/takes';

/** Streaks at which her sign lights up, the crew changes colors, and everything goes to Overdrive. */
export const CREW_STEPS = [25, 50, 100] as const;
const DIM = 0.42;
const CHEST = [300, 330] as const;
const BODY = { hip: [300, 480] as const };
/** Narrower gutters than this have no room for a dancer. */
const MIN_GUTTER = 150;
/** Above this average frame time the neon is repainted half as often, until the next song. The game itself keeps its rate. */
const SLOW_FRAME_S = 0.0195;
/** So does this many missed frames within about a second. */
const LATE_FRAME_S = 0.026;
const LATE_FRAMES = 8;
const CHARM_W = 150;
const CHARM_H = 150;
const CHARM_FOOT = 132;

export function crewTake(combo: number): Take {
  return combo >= CREW_STEPS[2] ? 'over' : combo >= CREW_STEPS[1] ? 'marquee' : 'first';
}

/** 0 to 1: how lit the crew is before the first step. */
export function crewPower(combo: number): number {
  return DIM + (1 - DIM) * Math.min(1, combo / CREW_STEPS[0]);
}

/** Everyone except the lead and her duo partner, starting somewhere new each song. */
export function crewOrder(lead: CharacterId, partner: CharacterId | null, turn: number): CharacterId[] {
  const all = (Object.keys(CHARACTERS) as CharacterId[]).filter((id) => id !== lead);
  const at = turn % all.length;
  const turned = [...all.slice(at), ...all.slice(0, at)];
  return partner ? [...turned.filter((id) => id !== partner), partner] : turned;
}

const ease = (from: number, to: number, dt: number, rate: number): number => from + (to - from) * Math.min(1, dt * rate);

/** A cute one on a strap. Her body is repainted now and then; the swing is drawn live. */
class Charm {
  private readonly sheet = new GlowSheet();
  private key = '';

  paint(who: CharacterId, scale: number, beat: number, still: boolean): void {
    const key = `${who}${scale.toFixed(2)}`;
    if (still && key === this.key) return;
    this.key = key;
    this.sheet.size(Math.ceil(CHARM_W * scale), Math.ceil(CHARM_H * scale));
    const g = this.sheet.clear();
    g.setTransform(scale, 0, 0, scale, (CHARM_W / 2) * scale, CHARM_FOOT * scale);
    chibi(g, who, beat, still);
    this.sheet.light();
  }

  draw(ctx: CanvasRenderingContext2D, who: CharacterId, x: number, top: number, strap: number, s: number, beat: number, still: boolean, alpha: number): void {
    if (!this.key.startsWith(who)) return;
    const c = strapColors(who);
    const L = strap / s;
    const swing = (lag: number): number => (still ? 0 : Math.sin((beat * Math.PI) / 2 + x - lag));
    ctx.save();
    ctx.translate(x, top);
    ctx.scale(s, s);
    ctx.rotate(swing(0) * 0.09);
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha;
    const line = (color: string, path: () => void): void => {
      ctx.beginPath();
      path();
      for (const [w, a, col] of [[7, 0.25, color], [2.6, 1, color], [0.8, 1, '#ffffff']] as const) {
        ctx.globalAlpha = alpha * a;
        ctx.lineWidth = w;
        ctx.strokeStyle = col;
        ctx.stroke();
      }
    };
    line(c[1]!, () => { ctx.moveTo(0, 0); ctx.lineTo(0, L * 0.42); });
    line(c[0]!, () => ctx.arc(0, L * 0.42 + 6, 5, 0, Math.PI * 2));
    line(c[3]!, () => { ctx.moveTo(0, L * 0.42 + 11); ctx.bezierCurveTo(-7, L * 0.6, 7, L * 0.8, 0, L - 8); });
    line(c[2]!, () => ctx.arc(0, L - 3, 5, 0, Math.PI * 2));
    ctx.translate(0, L + charmHeight(who));
    ctx.rotate(swing(0.7) * 0.07);
    this.sheet.draw(ctx, -CHARM_W / 2, -CHARM_FOOT, CHARM_W, CHARM_H, alpha);
    ctx.restore();
  }
}

export interface CrewFrame {
  lead: CharacterId;
  partner: CharacterId | null;
  combo: number;
  beat: number;
  now: number;
  dt: number;
  still: boolean;
  /** 1 while playing, 0 while the stage is the menu. */
  shown: number;
}

export class NeonCrew {
  enabled = true;
  /** The side gutters have room, so the dancers stand there. Set by the side layer each frame. */
  private gutter = false;
  /** Top edges of panels in the left and right gutters, for the dancers to stand on. Null: the ground. */
  floors: readonly [number | null, number | null] = [null, null];
  /** Something hangs in the right gutter down to `y`, so that dancer makes room below it. `u` is how far it has opened. */
  ceiling: { y: number; u: number } | null = null;
  private readonly dancers = [new NeonFigure(), new NeonFigure()] as const;
  private readonly charms = [new Charm(), new Charm(), new Charm(), new Charm()] as const;
  private readonly around = new GlowSheet();
  private cast: CharacterId[] = [];
  private castKey = '';
  private turn = 0;
  private tick = 0;
  private power = 0;
  private sign = 0;
  private wings = 0;
  private f: CrewFrame | null = null;
  private frameTime = 1 / 60;
  private slow = false;
  private late = 0;

  /** A new song brings the next faces forward. */
  nextSong(): void {
    this.turn += 1;
    this.power = 0;
    this.slow = false;
    this.late = 0;
    this.frameTime = 1 / 60;
  }

  get level(): { power: number; sign: number; wings: number; cast: readonly CharacterId[] } {
    return { power: this.power, sign: this.sign, wings: this.wings, cast: this.cast };
  }

  update(f: CrewFrame): void {
    this.f = f;
    this.tick += 1;
    // Long gaps are pauses and hitches, not a slow device.
    if (f.dt > 0 && f.dt < 0.1) this.frameTime += (f.dt - this.frameTime) * 0.02;
    // Moments of stutter count too, though the average hides them.
    this.late = this.late * 0.985 + (f.dt > LATE_FRAME_S && f.dt < 0.1 ? 1 : 0);
    if (this.frameTime > SLOW_FRAME_S || this.late > LATE_FRAMES) this.slow = true;
    const key = `${f.lead}|${f.partner}|${this.turn}`;
    if (key !== this.castKey) {
      this.castKey = key;
      this.cast = crewOrder(f.lead, f.partner, this.turn);
    }
    const go = (from: number, to: number): number => (f.still ? to : ease(from, to, f.dt, to > from ? 4 : 9));
    this.power = go(this.power, crewPower(f.combo) * f.shown);
    this.sign = go(this.sign, f.combo >= CREW_STEPS[0] ? f.shown : 0);
    this.wings = go(this.wings, f.combo >= CREW_STEPS[2] ? f.shown : 0);
    live.beat = f.beat;
    live.kick = f.still ? 0 : (1 - (f.beat - Math.floor(f.beat))) ** 3;
  }

  /** One of the two dancers is repainted each frame, so each moves at half the frame rate for the price of one. */
  private pair(x: readonly [number, number], foot: readonly [number, number], tall: number, dpr: number, ctx: CanvasRenderingContext2D, alpha: number): void {
    const f = this.f!;
    const take = crewTake(f.combo);
    const step = this.slow ? this.tick / 2 : this.tick;
    const turn = Math.floor(step) % 2;
    if (Number.isInteger(step)) this.dancers[turn]!.paint({ who: this.cast[turn]!, take, hold: 0, beat: f.beat, still: f.still }, tall * dpr, f.now);
    // A raised floor leaves less height, so she shrinks to fit above it.
    this.dancers.forEach((d, i) => {
      const full = Math.min(tall, foot[i]! * 0.8);
      const roof = i && this.gutter ? this.ceiling : null;
      const low = roof ? Math.min(full, (foot[i]! - roof.y) * 0.92) : full;
      d.draw(ctx, x[i]!, foot[i]!, Math.max(1, full + (low - full) * (roof?.u ?? 0)), alpha);
    });
  }

  private hang(ctx: CanvasRenderingContext2D, spots: readonly { x: number; strap: number }[], top: number, s: number, dpr: number, alpha: number): void {
    const f = this.f!;
    // On the frames between dancers when the device is slow, so no frame paints two things.
    const every = this.slow ? 4 : 2;
    const turn = Math.floor(this.tick / every) % spots.length;
    if (this.tick % every === 1) this.charms[turn]!.paint(this.cast[(turn + 2) % 5]!, s * dpr, f.beat + turn * 0.7, f.still);
    spots.forEach((p, i) => this.charms[i]!.draw(ctx, this.cast[(i + 2) % 5]!, p.x, top, p.strap, s, f.beat, f.still, alpha));
  }

  /** On the stage, behind the lead. */
  stage(s: StageScene, footX: number): void {
    if (!this.f || this.power < 0.01 || s.opacity < 0.01) return;
    const { ctx, w, h } = s;
    if (!this.gutter) {
      const tall = Math.min(s.size * 0.62, s.footY / 1.25);
      this.pair([w * 0.15, w * 0.85], [s.footY - 4, s.footY - 4], tall, s.dpr, ctx, this.power * s.opacity);
      const z = Math.max(0.36, Math.min(0.6, h / 1150));
      this.hang(ctx, [{ x: w * 0.075, strap: h * 0.045 }, { x: w * 0.925, strap: h * 0.07 }], -4, z, s.dpr, Math.min(1, this.power * 1.15) * s.opacity);
    }
    const lit = Math.max(this.sign, this.wings);
    if (lit < 0.01) return;
    const u = (s.size * 0.9) / 760;
    const wide = 760 * u;
    if (this.tick % (this.slow ? 4 : 3) === (this.slow ? 3 : 0)) this.paintAround(u * s.dpr);
    this.around.draw(ctx, footX - 380 * u, s.footY - 900 * u, wide, 940 * u, s.opacity);
  }

  private paintAround(k: number): void {
    const { lead } = this.f!;
    this.around.size(Math.ceil(760 * k), Math.ceil(940 * k));
    const g = this.around.clear();
    const m = [k, k, 80 * k, 40 * k];
    const lay = (tubes: readonly Tube[], alpha: number): void => {
      if (alpha > 0.01) for (const [d, , color, width] of tubes) tube(g, flat(d), color, width * 1.15, m, k, alpha);
    };
    lay(SIGN[lead](), this.sign * (0.6 + live.kick * 0.35));
    lay(WING[lead](CHEST, live.kick, BODY), this.wings * 0.9);
    this.around.light();
  }

  /** In the side gutters of a wide screen. Returns whether the dancers stood there. */
  sides(ctx: CanvasRenderingContext2D, view: { w: number; h: number }, stage: { left: number; right: number }, dpr: number): boolean {
    const room = Math.min(stage.left, view.w - stage.right);
    this.gutter = room >= MIN_GUTTER;
    if (!this.gutter || !this.enabled || !this.f || this.power < 0.01) return this.gutter;
    const tall = Math.min(view.h * 0.56, room * 1.3);
    const floor = view.h * 0.95;
    const foot = [Math.min(floor, this.floors[0] ?? floor), Math.min(floor, this.floors[1] ?? floor)] as const;
    const x = [stage.left / 2, (view.w + stage.right) / 2] as const;
    for (const [i, cx] of x.entries()) {
      // A soft shadow, so the lines read clearly in front of the clouds and level bars.
      const r = Math.min(view.h * 0.36, room * 0.55);
      const cy = foot[i]! - Math.min(tall, foot[i]! * 0.8) / 2;
      const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      shade.addColorStop(0, 'rgba(7,5,15,.6)');
      shade.addColorStop(0.6, 'rgba(7,5,15,.4)');
      shade.addColorStop(1, 'rgba(7,5,15,0)');
      ctx.fillStyle = shade;
      ctx.globalAlpha = Math.min(1, this.power);
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    this.pair(x, foot, tall, dpr, ctx, this.power);
    const z = Math.min(1.05, room / 330);
    const near = 60 * z;
    const far = 106 * z;
    this.hang(ctx, [
      { x: stage.left - near, strap: view.h * 0.1 },
      { x: stage.right + near, strap: view.h * 0.1 },
      { x: stage.left - far, strap: view.h * 0.24 },
      { x: stage.right + far, strap: view.h * 0.24 },
    ], -4, z * 0.82, dpr, Math.min(1, this.power * 1.15));
    return true;
  }

  noGutter(): void {
    this.gutter = false;
  }

  /** The stage is not being drawn for a song right now. */
  rest(): void {
    this.f = null;
    this.power = this.sign = this.wings = 0;
  }
}
