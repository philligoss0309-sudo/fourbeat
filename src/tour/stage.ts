import { characterMeta, type CharacterId } from '../dancers/characters';
import type { StageAct, StageLanes, StageScene } from '../stage/render';
import { NeonFigure } from './figure';
import type { Fight, FightEvent, LiveFoe } from './fight';
import { drawFoe } from './neon/takes';

const RED = '#ff3048';
const ACID = '#b6ff1a';
/** How long a beaten Static copy takes her bow before she leaves the stage. */
const BOW_MS = 4200;
const WORD_MS = 2200;

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const noise = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const ease = (from: number, to: number, dt: number, rate: number): number => from + (to - from) * Math.min(1, dt * rate);

/** As tall as the painted dancers, but never so tall that raised arms leave the board. */
const standing = (s: StageScene): number => Math.min(s.size, s.footY / 1.09);

/** Everything a tour adds to the stage: the Static boss, her enemies in the lanes, and a lead wearing her sign. */
export class TourStage implements StageAct {
  spread = 0;
  /** Paints on the back wall, over the darkness and behind both dancers. */
  wall: ((scene: StageScene) => void) | null = null;
  private readonly rival = new NeonFigure();
  private readonly self: NeonFigure | null;
  private presence = 0;
  private dark = 0;
  private flinch = 0;
  private restoredAt = -1;
  private bits: Bit[] = [];
  private events: { event: FightEvent; lane: number }[] = [];
  private foeShownAt = 0;
  private foeSeen: LiveFoe | null = null;
  private foeSince = 0;

  constructor(
    private readonly leadId: CharacterId,
    signs: boolean,
    private readonly fight: Fight | null,
  ) {
    this.self = signs ? new NeonFigure() : null;
  }

  /** From the fight, during scoring. Drawn on the next frame. */
  note(event: FightEvent, foe: LiveFoe): void {
    this.events.push({ event, lane: foe.lane });
  }

  /** The pair's shared art needs the middle of the stage, so it waits until the boss has left. */
  get solo(): boolean {
    return this.fight !== null && (this.fight.boss.headliner || this.spread > 0.02 || !this.fight.restored);
  }

  behind(s: StageScene): void {
    const fight = this.fight;
    if (!fight) return this.wall?.(s);
    if (fight.restored && this.restoredAt < 0) this.restoredAt = s.now;
    const gone = !fight.boss.headliner && this.restoredAt >= 0 && s.now - this.restoredAt > BOW_MS;
    this.presence = ease(this.presence, gone ? 0 : 1, s.dt, 4);
    this.spread = ease(this.spread, gone ? 0 : 1, s.dt, 3);
    if (gone && this.spread < 0.01) this.spread = 0;
    this.dark = ease(this.dark, fight.restored ? 0 : 1, s.dt, 5);
    this.flinch = Math.max(0, this.flinch - s.dt * 2.2);
    const { ctx, w, h } = s;
    const x = w * 0.73;
    if (this.dark > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.dark;
      ctx.fillStyle = 'rgba(12,2,12,.44)';
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(x, s.footY - s.size * 0.4, 0, x, s.footY - s.size * 0.4, w * 0.62);
      glow.addColorStop(0, 'rgba(255,48,72,.34)');
      glow.addColorStop(1, 'rgba(255,48,72,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    this.wall?.(s);
    if (this.presence < 0.01 || s.opacity < 0.01) return;
    const tall = standing(s);
    // A headliner is only ever half taken: her own light shows from the start.
    const hold = fight.boss.headliner ? fight.hold * 0.98 : 1;
    this.rival.paint({ who: fight.boss.id, take: fight.restored ? 'signs' : 'static', hold, beat: s.beatPos, still: s.still }, tall * s.dpr, s.now);
    const shake = s.still ? 0 : this.flinch * Math.sin(s.now * 0.09) * 12;
    this.rival.draw(ctx, x + shake, s.footY, tall, this.presence * s.opacity);
  }

  lead(s: StageScene, footX: number, alpha: number): boolean {
    if (!this.self) return false;
    const tall = standing(s);
    this.self.paint({ who: this.leadId, take: 'signs', hold: 0, beat: s.beatPos, still: s.still }, tall * s.dpr, s.now);
    this.self.draw(s.ctx, footX, s.footY, tall, alpha);
    return true;
  }

  lanes(l: StageLanes): void {
    const fight = this.fight;
    if (!fight) return;
    const { ctx, now } = l;
    const cx = (lane: number): number => l.margin + lane * (l.laneW + l.gap) + l.laneW / 2;
    const radius = Math.min(36, l.laneW * 0.4);
    const foeY = l.up ? l.h - radius - 26 : radius + 14;

    for (const { event, lane } of this.events) {
      if (event === 'hit' || event === 'arrive' || event === 'jump') continue;
      this.flinch = 1;
      if (l.still) continue;
      this.burst(cx(lane), foeY, RED, 26);
      this.burst(cx(lane), foeY, ACID, 12);
      if (event === 'restore') for (let i = 0; i < 4; i += 1) this.burst(cx(i), l.h * 0.42, l.colors[i]!, 20);
    }
    this.events.length = 0;

    const foe = fight.foe;
    if (foe && (foe !== this.foeSeen || foe.since !== this.foeSince)) this.foeShownAt = now;
    this.foeSeen = foe;
    this.foeSince = foe?.since ?? 0;
    if (foe) {
      const inn = Math.max(0, Math.min(1, (now - this.foeShownAt) / 350));
      this.tear(l, foe, inn);
      const beat = l.beatPos;
      const kick = l.still ? 0 : Math.exp(-(beat - Math.floor(beat)) * 5);
      const scale = (radius / 64) * (1 + kick * 0.1) * inn;
      const x = cx(foe.lane);
      ctx.save();
      ctx.fillStyle = 'rgba(8,3,14,.86)';
      ctx.beginPath();
      ctx.arc(x, foeY, radius * inn, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = ctx.lineJoin = 'round';
      drawFoe(ctx, foe.name, x, foeY + (l.still ? 0 : Math.sin((beat * Math.PI) / 2) * 3), scale);
      ctx.globalAlpha = 1;
      const step = Math.min(12, (l.laneW - 8) / foe.need);
      for (let i = 0; i < foe.need; i += 1) {
        ctx.fillStyle = i < foe.need - foe.hits ? RED : 'rgba(255,255,255,.28)';
        ctx.beginPath();
        ctx.arc(x + (i - (foe.need - 1) / 2) * step, foeY + (l.up ? -1 : 1) * (radius + 9), 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    this.sparks(l);
    this.word(l);
  }

  /** The claimed lane: a red wash, torn edges, broken lines, and copies peeling off its notes. Notes keep their place and colour. */
  private tear(l: StageLanes, foe: LiveFoe, alpha: number): void {
    const { ctx } = l;
    const x = l.margin + foe.lane * (l.laneW + l.gap);
    const roll = l.still ? 0 : Math.floor(l.beatPos * 4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(255,48,72,.15)';
    ctx.fillRect(x, 8, l.laneW, l.h - 16);
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 3 ? 'rgba(255,48,72,.3)' : 'rgba(182,255,26,.3)';
      ctx.fillRect(x + noise(i * 3 + roll) * l.laneW * 0.5, noise(i * 7 + roll) * l.h, l.laneW * (0.2 + noise(i * 5) * 0.3), 2 + noise(i + roll) * 3);
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = RED;
    for (const side of [0, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 26; i += 1) ctx.lineTo(x + side * l.laneW + (noise(i * 5 + side * 99 + roll) - 0.5) * 9, 8 + ((l.h - 16) * i) / 26);
      ctx.stroke();
    }
    for (const n of l.visible) {
      if (n.lane !== foe.lane || n.judged) continue;
      const y = l.noteY(n) - l.noteH / 2;
      const j = l.still ? 4 : 4 + noise(roll + n.time) * 5;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = alpha * 0.85;
      for (const [dx, color] of [[-j, RED], [j, ACID]] as const) {
        l.trace(x + 3 + dx, y + dx * 0.3, l.laneW - 6, l.noteH, n.lane);
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count && this.bits.length < 220; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 80 + 320 * Math.random();
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 1, color: i % 4 ? color : '#ffffff' });
    }
  }

  private sparks(l: StageLanes): void {
    if (!this.bits.length) return;
    const { ctx, dt } = l;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.6;
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 420 * dt;
      b.life -= dt * 1.6;
      if (b.life <= 0) continue;
      ctx.globalAlpha = b.life;
      ctx.strokeStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05);
      ctx.stroke();
    }
    ctx.restore();
    this.bits = this.bits.filter((b) => b.life > 0);
  }

  private word(l: StageLanes): void {
    const t = this.restoredAt < 0 ? 1 : (l.now - this.restoredAt) / WORD_MS;
    if (t < 0 || t >= 1) return;
    const { ctx } = l;
    const color = characterMeta(this.fight!.boss.id).primary;
    const zoom = l.still || t > 0.1 ? 1 : 1.35 - 3.5 * t;
    ctx.save();
    ctx.translate(l.w / 2, l.h * (l.up ? 0.36 : 0.6));
    ctx.scale(zoom, zoom);
    ctx.globalAlpha = Math.min(1, (1 - t) * 3);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.min(50, l.w * 0.094)}px Oxanium, sans-serif`;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#07050f';
    ctx.lineWidth = 10;
    ctx.strokeText('Signal restored', 0, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.strokeText('Signal restored', 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Signal restored', 0, 0);
    ctx.restore();
  }
}
