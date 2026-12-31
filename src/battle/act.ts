/** Draws what a battle adds to one board: the attack coming in, and the one that got through. Notes keep their place. */
import { SWIPE_KEY_LABELS } from '../rules/swipes';
import type { StageAct, StageLanes } from '../stage/render';
import { drawSwipeNote, type NoteKit } from '../stage/swipe-view';
import { live } from '../tour/neon/cast';
import { drawFoe } from '../tour/neon/takes';
import type { LookId } from '../looks';
import { ATTACKS, THROW, type Battle, type Seat } from './rules';

export const RED = '#ff1f3a';
export const ACID = '#b6ff1a';
/** Kept clear in front of the line whatever lands, as a share of the way from the far edge. */
const COVER = { static: [0.12, 0.74], blackout: [0, 0.82], fog: [0, 0.56] } as const;
/** The key for a downward swipe. The other three are on the notes already. */
export const DOWN_KEY = 'B';

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

function tile(size: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) paint(g);
  return canvas;
}
let snowTile: HTMLCanvasElement | null = null;
const snow = (): HTMLCanvasElement =>
  (snowTile ??= tile(128, (g) => {
    const data = g.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i += 1) {
      const v = Math.random() * 215 + 12;
      const r = Math.random();
      data.data.set(r > 0.985 ? [255, 31, 58, 255] : r > 0.97 ? [182, 255, 26, 255] : [v, v, v, 255], i * 4);
    }
    g.putImageData(data, 0, 0);
  }));
let puffTile: HTMLCanvasElement | null = null;
const puff = (): HTMLCanvasElement =>
  (puffTile ??= tile(192, (g) => {
    // Many soft lobes, so a row of puffs never shows as a row of dots.
    for (let i = 0; i < 9; i += 1) {
      const x = 96 + Math.cos(i * 2.4) * 40;
      const y = 96 + Math.sin(i * 2.4) * 34;
      const glow = g.createRadialGradient(x, y - 8, 0, x, y, 52);
      const light = i % 3 ? '150,142,190' : '118,109,160';
      glow.addColorStop(0, `rgba(${light},.42)`);
      glow.addColorStop(1, `rgba(${light},0)`);
      g.fillStyle = glow;
      g.fillRect(0, 0, 192, 192);
    }
  }));

export class BattleAct implements StageAct {
  readonly solo = true;
  readonly spread = 0;
  beat = 0;
  time = 0;
  /** Name keys on what comes in. */
  keys = false;

  constructor(private readonly battle: Battle, private readonly seat: Seat, private readonly look: LookId) {}

  behind(): void {}
  lead(): boolean {
    return false;
  }

  lanes(l: StageLanes): void {
    const { beat } = this;
    const hitY = l.noteY({ time: this.time, lane: 0, judged: false, skipped: false });
    live.beat = beat;
    const effect = this.battle.players[this.seat].effectAt(beat);
    if (effect) {
      const on = clamp(Math.min((beat - effect.from) * 3, (effect.to - beat) * 3));
      l.ctx.save();
      l.ctx.globalAlpha = on;
      if (effect.attack === 'quake') this.foe(l, 'Hum', 0.16, hitY, 1);
      else this.cover(l, effect.attack, hitY, on);
      l.ctx.restore();
    }
    const coming = this.battle.incoming(this.seat, beat);
    if (coming?.attack && beat >= coming.at + THROW.show) this.coming(l, coming.at, ATTACKS[coming.attack], hitY);
  }

  /** `along` runs from the far edge (0) to the line (1), for notes that fall or rise. */
  private y(l: StageLanes, along: number, hitY: number): number {
    const far = l.up ? l.h : 0;
    return far + (hitY - far) * along;
  }

  private foe(l: StageLanes, name: string, along: number, hitY: number, scale: number, sway = 0): void {
    drawFoe(l.ctx, name, l.w / 2 + (l.still ? 0 : sway), this.y(l, along, hitY), scale * clamp(l.laneW / 90, 0.85, 1.25));
  }

  private cover(l: StageLanes, attack: 'static' | 'blackout' | 'fog', hitY: number, on: number): void {
    const { ctx, w, still, now } = l;
    const [from, to] = COVER[attack];
    const a = this.y(l, from, hitY);
    const b = this.y(l, to, hitY);
    const top = Math.min(a, b);
    const tall = Math.abs(b - a);
    const beat = this.beat;
    if (attack === 'static') {
      const s = still ? 0 : Math.floor(now / 70);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, top);
      for (let i = 0; i <= 12; i += 1) ctx.lineTo((w * i) / 12, top + ((s + i * 7) % 5) * 5);
      for (let i = 12; i >= 0; i -= 1) ctx.lineTo((w * i) / 12, top + tall - ((s * 3 + i * 5) % 6) * 7);
      ctx.closePath();
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      for (let y = top - ((s * 37) % 40); y < top + tall; y += 256) for (let x = -((s * 53) % 256); x < w; x += 256) ctx.drawImage(snow(), x, y, 256, 256);
      ctx.fillStyle = '#0a071299';
      for (let i = 0; i < 3; i += 1) ctx.fillRect(0, top + (((s * 29 + i * 97) % 200) / 200) * tall, w, 12);
      ctx.restore();
      this.foe(l, 'Clip', (from + to) / 2, hitY, 1.2, w * 0.24 * Math.sin(beat * 0.8));
      return;
    }
    if (attack === 'blackout') {
      // Dark, with the notes showing for a blink on every beat.
      const dark = ctx.createLinearGradient(0, a, 0, this.y(l, to + 0.12, hitY));
      dark.addColorStop(0, '#030208');
      dark.addColorStop(to / (to + 0.12), '#030208');
      dark.addColorStop(1, '#03020800');
      ctx.globalAlpha = on * (still ? 0.93 : 0.98 - 0.45 * Math.exp(-(beat - Math.floor(beat)) * 9));
      ctx.fillStyle = dark;
      ctx.fillRect(0, Math.min(a, this.y(l, to + 0.12, hitY)), w, Math.abs(this.y(l, to + 0.12, hitY) - a));
      ctx.globalAlpha = on;
      this.foe(l, 'Mute', 0.4, hitY, 1.2);
      return;
    }
    // A solid bank over the far half, so a note is seen for half the usual time.
    const solid = this.y(l, to - 0.07, hitY);
    const bank = ctx.createLinearGradient(0, a, 0, b);
    bank.addColorStop(0, '#3d3762');
    bank.addColorStop((to - 0.07) / to, '#5a5383');
    bank.addColorStop(1, '#5a538300');
    ctx.fillStyle = bank;
    ctx.fillRect(0, top, w, tall);
    const drift = still ? 0 : now / 9000;
    for (let i = 0; i < 18; i += 1) {
      const row = i % 3;
      const size = Math.max(w * 0.6, 190) * (0.8 + (i % 5) * 0.12);
      const x = (((i * 0.618 + drift * (row === 1 ? -1 : 1) * (0.7 + row * 0.25)) % 1) + 1) % 1;
      const y = this.y(l, [0.1, 0.27, to - 0.1][row]!, hitY) + ((i * 7) % 5) * 6 - 12 + (still ? 0 : Math.sin(now / 900 + i) * 5);
      ctx.drawImage(puff(), x * (w + size) - size, row === 2 ? solid - size * 0.36 : y - size * 0.32, size, size * 0.62);
    }
    this.foe(l, 'Skip', 0.27, hitY, 1.2, w * 0.12 * Math.sin(beat * 0.5));
  }

  /** An enemy first, then it opens into one huge swipe note that lands on the beat. */
  private coming(l: StageLanes, at: number, attack: (typeof ATTACKS)[keyof typeof ATTACKS], hitY: number): void {
    const { ctx, w } = l;
    const u = clamp((this.beat - at - THROW.open) / (THROW.land - THROW.open), 0, 1.06);
    const start = 0.2;
    const y = this.y(l, start + (1 - start) * u, hitY);
    ctx.save();
    if (this.beat < at + THROW.open) {
      this.foe(l, attack.foe, start, hitY, 1.25 * clamp((this.beat - at - THROW.show) * 2), Math.sin(this.beat * 5) * 8);
      ctx.restore();
      return;
    }
    ctx.globalAlpha = 0.35 + 0.3 * (1 - (this.beat - Math.floor(this.beat)));
    ctx.fillStyle = RED;
    ctx.fillRect(0, hitY - 5, w, 10);
    ctx.globalAlpha = 1;
    const ring = 46 + (1 - Math.min(1, u)) * 120;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffffaa';
    ctx.beginPath();
    ctx.ellipse(w / 2, hitY, w * 0.3 + ring * 0.6, ring, 0, 0, 7);
    ctx.stroke();
    const kit: NoteKit = { ctx, material: this.look, now: l.now, still: l.still, outline: (lane, x, top, nw, nh) => l.trace(x, top, nw, nh, lane) };
    const wide = Math.min(w * 0.56, 300);
    const tall = Math.max(64, l.noteH * 1.7);
    ctx.save();
    ctx.translate(w / 2, y);
    if (attack.move === 'down') ctx.rotate(Math.PI);
    drawSwipeNote(kit, attack.move === 'down' ? 'up' : attack.move, 1, 0, 0, wide, tall, RED, false, this.keys && attack.move !== 'down' ? SWIPE_KEY_LABELS : null);
    ctx.restore();
    if (this.keys && attack.move === 'down') {
      ctx.font = '800 16px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0b0714';
      ctx.strokeStyle = RED;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(w / 2 - 15, y - tall / 2 - 34, 30, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(DOWN_KEY, w / 2, y - tall / 2 - 21);
    }
    ctx.restore();
  }
}
