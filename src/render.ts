import type { Difficulty, JudgementName, Note } from './types';
import { APPROACH, LANE_COLORS } from './types';
import {
  BREAK_HOLD_MS,
  DANCER_GROUNDED_BASELINE,
  DANCER_SRC_SIZE,
  DANCER_SRCS,
  SHEET_CELL,
  breathBob,
  breathPulse,
  breathSway,
  cheerEnvelope,
  cheerFor,
  dancerPhase,
  dancerPose,
  dancerPresence,
  hitPulse,
  hitZoneAccent,
  hitZoneStops,
  jumpLift,
  jumpSquash,
  nextPerfectStreak,
  motionScaleX,
  motionScaleY,
  sampleMotion,
  sheetIndex,
  streakGlow,
  writeDancerBox,
  writeImpulse,
  writeSheetSample,
  type Cheer,
  type DancerBox,
  type DancerImpulse,
  type DancerMotion,
  type SheetSample,
} from './dancer';
import { blankLook, stepEnergy, writeLook, type TierLook, type VisualTier } from './visual';
import {
  DEFAULT_CHARACTER,
  FRAME_TIERS,
  characterTierFrameSrcs,
  type CharacterId,
} from './characters';
import { buildCrowd, drawCrowdLayer, type CrowdFigure } from './crowd';

const POOL = 168;
const SPARK = 0;
const RING = 1;
const TRAIL = 2;
const FIREWORK = 3;

interface Spark {
  life: number;
  max: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  kind: number;
  gravity: number;
}

const PALETTE = ['#ff3d8a', '#2ee9ff', '#d6ff4a', '#b07cff', '#ff5d7c', '#ffe56a', '#ffffff', '#9ad7ff'];
const RED_FLASH = Array.from({ length: 11 }, (_, index) => `rgba(255, 40, 70, ${((index / 10) * 0.26).toFixed(3)})`);

export interface Frame {
  chartTime: number;
  bpm: number;
  notes: Note[];
  pressed: boolean[];
  difficulty: Difficulty;
  now: number;
  dt: number;
  groove: number;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function makeSprite(color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  roundRect(ctx, 34, 22, 112, 66, 18);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowBlur = 0;
  roundRect(ctx, 42, 28, 96, 28, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.fill();
  return canvas;
}

function makeAurora(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const blobs: Array<[string, number, number]> = [
    ['rgba(255, 61, 138, 0.9)', 48, 70],
    ['rgba(46, 233, 255, 0.75)', 250, 300],
    ['rgba(176, 124, 255, 0.8)', 170, 40],
    ['rgba(214, 255, 74, 0.45)', 70, 250],
  ];
  for (const [color, x, y] of blobs) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 150);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 320, 480);
  }
  return canvas;
}

function makeVignette(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const glow = ctx.createRadialGradient(128, 128, 36, 128, 140, 168);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(1, 'rgba(0,0,0,0.94)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

function drawChevron(ctx: CanvasRenderingContext2D, lane: number, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h) * 0.26;
  ctx.beginPath();
  if (lane === 0) {
    ctx.moveTo(cx + s * 0.75, cy - s);
    ctx.lineTo(cx - s * 0.85, cy);
    ctx.lineTo(cx + s * 0.75, cy + s);
  } else if (lane === 1) {
    ctx.moveTo(cx - s, cy - s * 0.65);
    ctx.lineTo(cx, cy + s * 0.85);
    ctx.lineTo(cx + s, cy - s * 0.65);
  } else if (lane === 2) {
    ctx.moveTo(cx - s, cy + s * 0.65);
    ctx.lineTo(cx, cy - s * 0.85);
    ctx.lineTo(cx + s, cy + s * 0.65);
  } else {
    ctx.moveTo(cx - s * 0.75, cy - s);
    ctx.lineTo(cx + s * 0.85, cy);
    ctx.lineTo(cx - s * 0.75, cy + s);
  }
  ctx.stroke();
}

function unit(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function freshSpark(): Spark {
  return { life: 0, max: 0, x: 0, y: 0, vx: 0, vy: 0, size: 2, color: 0, kind: SPARK, gravity: 0 };
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[];
  private aurora: HTMLCanvasElement;
  private vignette: HTMLCanvasElement;
  private pool: Spark[];
  private cursor = 0;
  private w = 0;
  private h = 0;
  private centers = [0, 0, 0, 0];
  private hitY = 0;
  private laneGlow = [0, 0, 0, 0];
  private missGlow = [0, 0, 0, 0];
  private bounce = [0, 0, 0, 0];
  private perfectBounce = [0, 0, 0, 0];
  private shake = 0;
  private flash = 0;
  private energy = 60;
  private look: TierLook = blankLook();
  private lastBeat = -1;
  private lineGrad: CanvasGradient | null = null;
  private lineW = 0;
  private zoneTier: VisualTier = 'neutral';
  private zonePulse = 0;
  private zoneMiss = 0;
  private dancers: HTMLImageElement[];
  private character: CharacterId = DEFAULT_CHARACTER;
  private frameSets = new Map<Exclude<CharacterId, 'neon'>, HTMLImageElement[][]>();
  private crowd: readonly CrowdFigure[] = buildCrowd();
  private crowdDensityShown = 0;
  private breakUntil = 0;
  private poseShown: VisualTier = 'neutral';
  private stepShown = 0;
  private hitLane = 0;
  private holdImpact = false;
  private perfectStreak = 0;
  private cheer: Cheer = 'none';
  private cheerAt = -1e9;
  private impulse: DancerImpulse = { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0, at: -1e9 };
  private motion: DancerMotion = { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0 };
  private dancerBox: DancerBox = { x: 0, y: 0, size: 0 };
  private sheet: SheetSample = {
    frameA: 0,
    frameB: 0,
    alphaA: 1,
    alphaB: 0,
    sxA: 0,
    syA: 0,
    sxB: 0,
    syB: 0,
  };

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    this.ctx = context;
    this.sprites = LANE_COLORS.map((color) => makeSprite(color));
    this.aurora = makeAurora();
    this.vignette = makeVignette();
    this.pool = Array.from({ length: POOL }, freshSpark);
    this.dancers = preloadDancers();
    const parent = canvas.parentElement;
    if (parent && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.resize());
      observer.observe(parent);
    }
  }

  get energyShown(): number {
    return this.energy;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.w = width;
    this.h = height;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.lineW = 0;
  }

  reactBreak(at: number): void {
    const when = Number.isFinite(at) ? at : 0;
    this.breakUntil = Math.max(this.breakUntil, when + BREAK_HOLD_MS);
  }

  strike(judgement: JudgementName, lane: number, chords: number, at: number): void {
    const safeLane = lane >= 0 && lane < 4 ? lane : 0;
    writeImpulse(this.impulse, judgement, safeLane, chords, Number.isFinite(at) ? at : 0);
    this.hitLane = safeLane;
  }

  noteResult(judgement: JudgementName, broken: number, at: number): void {
    this.perfectStreak = nextPerfectStreak(this.perfectStreak, judgement, broken > 0);
    const cheer = cheerFor(this.perfectStreak);
    if (cheer !== 'none') {
      this.cheer = cheer;
      this.cheerAt = Number.isFinite(at) ? at : 0;
    }
    this.zonePulse = hitPulse(judgement);
    this.zoneMiss = judgement === 'miss' ? 1 : 0;
  }

  showCheer(kind: Cheer): void {
    this.cheer = kind;
    this.cheerAt = performance.now();
    this.perfectStreak = kind === 'jump' ? 100 : kind === 'wink' ? 10 : 0;
  }

  holdDancer(held: boolean): void {
    this.holdImpact = held;
  }

  setCharacter(id: CharacterId): void {
    this.character = id;
    if (id !== 'neon') this.ensureFrameSet(id);
  }

  get characterName(): CharacterId {
    return this.character;
  }

  get crowdDensity(): number {
    return this.crowdDensityShown;
  }

  private ensureFrameSet(id: Exclude<CharacterId, 'neon'>): HTMLImageElement[][] {
    let set = this.frameSets.get(id);
    if (set) return set;
    const base = import.meta.env.BASE_URL || './';
    const root = new URL(base, window.location.href);
    set = FRAME_TIERS.map((tier) =>
      characterTierFrameSrcs(id, tier).map((src) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = new URL(src, root).href;
        return img;
      }),
    );
    this.frameSets.set(id, set);
    return set;
  }

  readyDancers(): number {
    if (this.character !== 'neon') {
      const set = this.ensureFrameSet(this.character);
      let readyTiers = 0;
      for (let t = 0; t < set.length; t++) {
        const frames = set[t];
        if (!frames || frames.length === 0) continue;
        let allOk = true;
        for (let f = 0; f < frames.length; f++) {
          const img = frames[f];
          if (!img || !img.complete || img.naturalWidth <= 0) {
            allOk = false;
            break;
          }
        }
        if (allOk) readyTiers += 1;
      }
      return readyTiers;
    }
    let ready = 0;
    for (let i = 0; i < this.dancers.length; i++) {
      const image = this.dancers[i];
      if (image && image.complete && image.naturalWidth > 0) ready += 1;
    }
    return ready;
  }

  get poseName(): VisualTier {
    return this.poseShown;
  }

  get stepName(): number {
    return this.stepShown;
  }

  get streak(): number {
    return this.perfectStreak;
  }

  get cheerName(): Cheer {
    return this.cheer;
  }

  get popAmp(): number {
    return this.impulse.pop;
  }

  get leanAmp(): number {
    return this.impulse.lean;
  }

  get dropAmp(): number {
    return this.impulse.drop;
  }

  fireworkCount(): number {
    let count = 0;
    for (let i = 0; i < POOL; i++) {
      const spark = this.pool[i];
      if (spark && spark.life > 0 && spark.kind === FIREWORK) count += 1;
    }
    return count;
  }

  impact(lane: number, judgement: JudgementName, groove: number): void {
    const safeLane = lane >= 0 && lane < 4 ? lane : 0;
    this.bounce[safeLane] = 1;
    this.perfectBounce[safeLane] = judgement === 'perfect' ? 1 : 0;
    writeLook(groove, this.look);
    if (judgement === 'miss') {
      this.missGlow[safeLane] = 1;
      this.shake = 1;
      this.flash = 1;
    } else {
      this.laneGlow[safeLane] = judgement === 'perfect' ? 1 : judgement === 'great' ? 0.72 : 0.42;
      this.shake = Math.max(this.shake, judgement === 'perfect' ? 0.22 : 0.08);
    }
    this.burst(safeLane, judgement);
  }

  private take(): Spark | null {
    for (let n = 0; n < POOL; n++) {
      const index = (this.cursor + n) % POOL;
      const spark = this.pool[index];
      if (spark && spark.life <= 0) {
        this.cursor = (index + 1) % POOL;
        return spark;
      }
    }
    return null;
  }

  private burst(lane: number, judgement: JudgementName): void {
    const x = this.centers[lane] || this.w / 2;
    const y = this.hitY || this.h * 0.78;
    const miss = judgement === 'miss';
    const color = miss ? 4 : lane;
    const trails = this.look.trails;
    const count = miss ? 8 : judgement === 'perfect' ? 8 + Math.round(trails * 8) : judgement === 'great' ? 7 : 5;
    const life = judgement === 'perfect' ? 0.42 : 0.3;
    for (let i = 0; i < count; i++) {
      const spark = this.take();
      if (!spark) return;
      const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.2;
      const speed = 60 + (i % 5) * (judgement === 'perfect' ? 28 : 16);
      spark.life = life;
      spark.max = life;
      spark.x = x;
      spark.y = y;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed - (miss ? 8 : 40);
      spark.size = judgement === 'perfect' ? 2.2 + (i % 3) : 1.5 + (i % 3);
      spark.color = color;
      spark.kind = SPARK;
      spark.gravity = miss ? 40 : 220;
    }
    const ring = this.take();
    if (ring) {
      const ringLife = judgement === 'perfect' ? 0.28 : 0.18;
      ring.life = ringLife;
      ring.max = ringLife;
      ring.x = x;
      ring.y = y;
      ring.vx = 0;
      ring.vy = 0;
      ring.size = judgement === 'perfect' ? 16 : 11;
      ring.color = color;
      ring.kind = RING;
      ring.gravity = 0;
    }
    if (miss || trails < 0.08) return;
    const trailCount = judgement === 'perfect' ? 8 : judgement === 'great' ? 5 : 3;
    for (let i = 0; i < trailCount; i++) {
      const spark = this.take();
      if (!spark) return;
      const trailLife = 0.48 + (i % 3) * 0.06;
      spark.life = trailLife;
      spark.max = trailLife;
      spark.x = x + (i - trailCount / 2) * 3;
      spark.y = y;
      spark.vx = (i - trailCount / 2) * 18;
      spark.vy = -160 - i * 28 - trails * 80;
      spark.size = 1.4 + (i % 2);
      spark.color = i % 4 === 0 ? 5 : color;
      spark.kind = TRAIL;
      spark.gravity = -30;
    }
  }

  private spawnFirework(x: number, y: number, seed: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const spark = this.take();
      if (!spark) return;
      const angle = (Math.PI * 2 * i) / count + unit(seed + i) * 0.45;
      const speed = 55 + unit(seed + i * 1.7) * 130;
      const life = 0.62 + unit(seed + i * 2.3) * 0.28;
      spark.life = life;
      spark.max = life;
      spark.x = x;
      spark.y = y;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed;
      spark.size = 2.4 + (i % 4) * 0.7;
      spark.color = i % 5 === 0 ? 5 : i % 4;
      spark.kind = FIREWORK;
      spark.gravity = 70;
    }
    const ring = this.take();
    if (!ring) return;
    ring.life = 0.5;
    ring.max = 0.5;
    ring.x = x;
    ring.y = y;
    ring.vx = 0;
    ring.vy = 0;
    ring.size = 14;
    ring.color = 5;
    ring.kind = FIREWORK;
    ring.gravity = 0;
  }

  render(frame: Frame): void {
    if (this.w < 2 || this.h < 2) this.resize();
    const ctx = this.ctx;
    const { w, h } = this;
    const step = Number.isFinite(frame.dt) ? frame.dt : 0.016;
    this.energy = stepEnergy(this.energy, frame.groove, step);
    const look = writeLook(this.energy, this.look);
    this.shake = Math.max(0, this.shake - step * 4.8);
    this.flash = Math.max(0, this.flash - step * 3.4);
    this.zonePulse = Math.max(0, this.zonePulse - step * 5.5);
    this.zoneMiss = Math.max(0, this.zoneMiss - step * 5.5);
    for (let lane = 0; lane < 4; lane++) {
      this.laneGlow[lane] = Math.max(0, this.laneGlow[lane] - step * 1.8);
      this.missGlow[lane] = Math.max(0, this.missGlow[lane] - step * 2.4);
      this.bounce[lane] = Math.max(0, this.bounce[lane] - step * 5.5);
    }
    this.stepSparks(step);

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (this.shake > 0.04) {
      const amp = this.shake * (look.tier === 'dismal' ? 4.2 : 5.2);
      ctx.translate(Math.sin(frame.now * 0.09) * amp, Math.cos(frame.now * 0.13) * amp * 0.55);
    }

    const beat = 60 / Math.max(1, frame.bpm);
    const beatPos = Math.max(0, frame.chartTime) / beat;
    const phase = ((frame.chartTime % beat) + beat) % beat;
    const pulse = Math.exp((-phase / beat) * 7);
    const beatIndex = Math.floor(beatPos);
    if (beatIndex !== this.lastBeat) {
      this.lastBeat = beatIndex;
      if (look.fireworks > 0.12) {
        const count = 8 + Math.round(look.fireworks * 8);
        this.spawnFirework(w * (beatIndex % 2 === 0 ? 0.22 : 0.78), h * 0.16, beatIndex * 4 + 1, count);
        if (look.fireworks > 0.55) this.spawnFirework(w * 0.5, h * 0.1, beatIndex * 4 + 9, count - 2);
      }
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = look.color < 0.35 ? '#05040c' : '#07060f';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.08 + look.color * 0.42;
    ctx.fillStyle = '#161022';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = (0.04 + look.color * 0.28) * (0.55 + pulse * look.pulse);
    ctx.drawImage(this.aurora, 0, 0, w, h);

    this.drawWaves(w, h, phase / beat, look, pulse);
    this.drawBars(w, phase / beat, look, pulse);

    ctx.globalAlpha = (0.22 + look.vignette * 0.78) * (1 - look.fireworks * 0.55);
    ctx.drawImage(this.vignette, 0, 0, w, h);
    ctx.globalAlpha = 1;

    this.crowdDensityShown = drawCrowdLayer(
      ctx,
      this.crowd,
      w,
      h,
      beatPos,
      look,
      pulse,
      hitZoneAccent(look.tier),
      Math.max(this.zonePulse, this.flash),
    );

    const margin = 12;
    const gap = 8;
    const laneW = (w - margin * 2 - gap * 3) / 4;
    const noteH = Math.max(28, Math.min(54, laneW * 0.62));
    const hitY = h - noteH * 0.55 - 16;
    this.hitY = hitY;
    const approach = APPROACH[frame.difficulty];
    const pxPerSec = (hitY + noteH) / approach;

    for (let lane = 0; lane < 4; lane++) {
      const x = margin + lane * (laneW + gap);
      this.centers[lane] = x + laneW / 2;
      const color = LANE_COLORS[lane] ?? '#ffffff';
      roundRect(ctx, x, 8, laneW, h - 16, 16);
      const miss = this.missGlow[lane] ?? 0;
      if (miss > 0.05) {
        ctx.globalAlpha = 0.08 + miss * 0.4;
        ctx.fillStyle = '#ff2d50';
      } else {
        const glow = Math.max(frame.pressed[lane] ? 0.16 : 0.03, (this.laneGlow[lane] ?? 0) * 0.4);
        ctx.globalAlpha = (0.025 + glow) * (0.35 + look.lane * 0.65);
        ctx.fillStyle = color;
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    this.drawDancer(w, h, beatPos, look.tier, frame.now);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#07060f';
    ctx.fillRect(margin, h * 0.32, w - margin * 2, h * 0.68 - 8);
    ctx.globalAlpha = 1;
    this.drawKind(FIREWORK);

    const first = lowerBound(frame.notes, frame.chartTime - 0.4);
    for (let i = first; i < frame.notes.length; i++) {
      const note = frame.notes[i];
      if (!note || note.time > frame.chartTime + approach + 0.08) break;
      if (note.skipped) continue;
      if (note.judged && note.judgement !== 'miss') continue;
      const age = note.judged && note.judgedAt ? (frame.now - note.judgedAt) / 1000 : 0;
      if (note.judged && age > 0.18) continue;
      const x = margin + note.lane * (laneW + gap);
      const y = hitY - (note.time - frame.chartTime) * pxPerSec - noteH / 2;
      if (y > h + 20 || y < -noteH - 30) continue;
      const sprite = this.sprites[note.lane];
      ctx.globalAlpha = note.judged ? Math.max(0, 1 - age / 0.18) : look.note;
      if (sprite) ctx.drawImage(sprite, x - laneW * 0.08, y - noteH * 0.18, laneW * 1.16, noteH * 1.36);
      ctx.lineWidth = Math.max(2.4, noteH * 0.09);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = note.judged ? '#ffd0da' : '#ffffff';
      drawChevron(ctx, note.lane, x, y, laneW, noteH);
    }
    ctx.globalAlpha = 1;

    for (let lane = 0; lane < 4; lane++) {
      const x = margin + lane * (laneW + gap);
      const color = LANE_COLORS[lane] ?? '#ffffff';
      const y = hitY - noteH / 2;
      const pop = (this.bounce[lane] ?? 0) * ((this.perfectBounce[lane] ?? 0) > 0 ? 0.18 : 0.09);
      const center = this.centers[lane] ?? x;
      ctx.save();
      ctx.translate(center, hitY);
      ctx.scale(1 + pop, 1 - pop * 0.65);
      ctx.translate(-center, -hitY);
      const glow = this.laneGlow[lane] ?? 0;
      ctx.globalAlpha = 0.28 + this.zonePulse * 0.45;
      ctx.lineWidth = 5;
      ctx.strokeStyle = hitZoneAccent(look.tier);
      roundRect(ctx, x + 2, y - 4, laneW - 4, noteH + 8, 16);
      ctx.stroke();
      ctx.globalAlpha = frame.pressed[lane] ? 1 : (0.55 + look.lane * 0.35) + pulse * 0.18 * look.pulse + glow * 0.28;
      ctx.lineWidth = frame.pressed[lane] || (this.bounce[lane] ?? 0) > 0.2 ? 3.5 : 2.4;
      ctx.strokeStyle = (this.missGlow[lane] ?? 0) > 0.2 ? '#ff5d7c' : color;
      roundRect(ctx, x + 4, y - 2, laneW - 8, noteH + 4, 14);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      drawChevron(ctx, lane, x, y, laneW, noteH);
      ctx.restore();
    }

    this.ensureLine(margin, look.tier);
    if (this.lineGrad) {
      const thick = 2.5 + this.zonePulse * 3.5;
      ctx.globalAlpha = 0.55 + this.zonePulse * 0.45 + pulse * 0.12 * look.pulse;
      ctx.fillStyle = this.lineGrad;
      ctx.fillRect(margin, hitY - thick / 2, w - margin * 2, thick);
      const gold = streakGlow(this.perfectStreak);
      if (gold > 0.02) {
        ctx.globalAlpha = gold * (0.28 + this.zonePulse * 0.4);
        ctx.fillStyle = '#ffe56a';
        ctx.fillRect(margin, hitY - 1.5, w - margin * 2, 3);
      }
      if (this.zoneMiss > 0.05) {
        ctx.globalAlpha = this.zoneMiss * 0.85;
        ctx.fillStyle = '#ff5d7c';
        ctx.fillRect(margin, hitY - 1.5, w - margin * 2, 3);
      }
      ctx.globalAlpha = 1;
    }

    if (look.fireworks > 0.08) {
      ctx.globalAlpha = look.fireworks * (0.35 + pulse * 0.5);
      ctx.lineWidth = 3;
      ctx.strokeStyle = pulse > 0.6 ? '#ffe56a' : '#7dfff0';
      roundRect(ctx, 5, 5, w - 10, h - 10, 20);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (this.flash > 0.02) {
      ctx.fillStyle = RED_FLASH[Math.round(this.flash * 10)] ?? RED_FLASH[0] ?? '#ff2846';
      ctx.fillRect(0, 0, w, h);
    }

    this.drawKind(TRAIL);
    this.drawKind(SPARK);
    this.drawKind(RING);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawDancer(w: number, h: number, beatPos: number, tier: VisualTier, now: number): void {
    const pose = dancerPose(tier, now, this.breakUntil);
    const phase = dancerPhase(pose, beatPos);
    const sample = writeSheetSample(phase, this.sheet);
    this.poseShown = pose;
    this.stepShown = sample.frameA;
    sampleMotion(this.impulse, this.holdImpact ? this.impulse.at : now, this.motion);
    const tierIdx = sheetIndex(pose);
    const isSheet = this.character === 'neon';
    const sheetImage = isSheet ? this.dancers[tierIdx] : undefined;
    const frameTier = this.character !== 'neon' ? this.ensureFrameSet(this.character)[tierIdx] : undefined;
    let imgA: HTMLImageElement | undefined;
    let imgB: HTMLImageElement | undefined;
    let frameAlphaA = sample.alphaA;
    let frameAlphaB = sample.alphaB;
    if (isSheet) {
      if (!sheetImage || !sheetImage.complete || sheetImage.naturalWidth < 2) return;
    } else {
      if (!frameTier || frameTier.length < 1) return;
      // Per-tier frame count: the tier's own frame list length (6, or 8 for Ginger HD v4 high/peak).
      const frameCount = frameTier.length;
      const fPhase = (phase * frameCount) / 12;
      const idxA = Math.floor(fPhase) % frameCount;
      const idxB = (idxA + 1) % frameCount;
      const frac = fPhase - Math.floor(fPhase);
      frameAlphaB = frac * frac * (3 - 2 * frac);
      frameAlphaA = 1 - frameAlphaB;
      this.stepShown = idxA;
      imgA = frameTier[idxA];
      imgB = frameTier[idxB];
      if (!imgA || !imgA.complete || imgA.naturalWidth < 2) return;
    }
    const box = writeDancerBox(w, h, this.dancerBox);
    const motion = this.motion;
    const ctx = this.ctx;
    const cheerElapsed = this.cheerElapsed(now);
    const lift = this.cheer === 'jump' ? jumpLift(cheerElapsed) : 0;
    const landing = this.cheer === 'jump' ? jumpSquash(cheerElapsed) : 0;
    const bob = breathBob(pose, beatPos);
    const sway = breathSway(pose, beatPos);
    const pulse = breathPulse(pose, beatPos);
    const scaleX = motionScaleX(motion.squash + landing) * pulse;
    const scaleY = motionScaleY(motion.pop - landing * 0.65) * pulse;
    const foot = DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE;
    const presence = dancerPresence(pose);
    const footX = box.x + box.size / 2 + motion.nudge + sway;
    const footY = box.y + box.size * foot + motion.drop - bob - lift;
    if (motion.glow > 0.04) {
      ctx.beginPath();
      ctx.fillStyle = LANE_COLORS[this.hitLane] ?? '#ffffff';
      ctx.globalAlpha = Math.min(0.16, motion.glow * 0.16);
      ctx.arc(footX, footY - box.size * 0.28, box.size * (0.18 + motion.glow * 0.04), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(0.4, motion.glow * 0.4);
      ctx.lineWidth = 2;
      ctx.strokeStyle = LANE_COLORS[this.hitLane] ?? '#ffffff';
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(footX, footY);
    ctx.rotate(motion.lean);
    ctx.scale(scaleX, scaleY);
    ctx.imageSmoothingEnabled = true;
    if (isSheet && sheetImage) {
      if (sample.alphaA > 0.004) {
        ctx.globalAlpha = presence * sample.alphaA;
        ctx.drawImage(sheetImage, sample.sxA, sample.syA, SHEET_CELL, SHEET_CELL, -box.size / 2, -box.size * foot, box.size, box.size);
      }
      if (sample.alphaB > 0.004) {
        ctx.globalAlpha = presence * sample.alphaB;
        ctx.drawImage(sheetImage, sample.sxB, sample.syB, SHEET_CELL, SHEET_CELL, -box.size / 2, -box.size * foot, box.size, box.size);
      }
    } else if (imgA) {
      if (frameAlphaA > 0.004) {
        ctx.globalAlpha = presence * frameAlphaA;
        ctx.drawImage(imgA, -box.size / 2, -box.size * foot, box.size, box.size);
      }
      if (frameAlphaB > 0.004 && imgB && imgB.complete && imgB.naturalWidth >= 2) {
        ctx.globalAlpha = presence * frameAlphaB;
        ctx.drawImage(imgB, -box.size / 2, -box.size * foot, box.size, box.size);
      }
    }
    ctx.restore();
    this.drawCheer(footX, footY - box.size * foot + box.size * 0.23, box.size, cheerElapsed);
    ctx.globalAlpha = 1;
  }

  private cheerElapsed(now: number): number {
    if (this.cheer === 'none') return 1e9;
    if (this.holdImpact) return this.cheer === 'jump' ? 480 : 260;
    return now - this.cheerAt;
  }

  private drawCheer(faceX: number, faceY: number, size: number, elapsed: number): void {
    const kind = this.cheer;
    const env = cheerEnvelope(elapsed, kind);
    if (env <= 0.02) return;
    const twinkle = 0.82 + 0.18 * Math.sin(elapsed * 0.05);
    if (kind === 'wink') {
      this.drawStar(faceX + size * 0.07, faceY, size * 0.055 * twinkle, env);
      this.drawSparkles(faceX + size * 0.07, faceY, size, env * 0.7);
      return;
    }
    this.drawStar(faceX - size * 0.08, faceY, size * 0.06 * twinkle, env);
    this.drawStar(faceX + size * 0.08, faceY, size * 0.06 * twinkle, env * 0.92);
    this.drawSparkles(faceX, faceY, size * 1.35, env);
  }

  private drawSparkles(x: number, y: number, size: number, alpha: number): void {
    this.drawStar(x + size * 0.12, y - size * 0.08, size * 0.018, alpha * 0.85);
    this.drawStar(x - size * 0.1, y - size * 0.1, size * 0.014, alpha * 0.7);
    this.drawStar(x + size * 0.04, y - size * 0.14, size * 0.012, alpha * 0.6);
    this.drawStar(x - size * 0.14, y + size * 0.02, size * 0.016, alpha * 0.55);
  }

  private drawStar(x: number, y: number, radius: number, alpha: number): void {
    if (alpha <= 0.02 || radius < 0.5) return;
    const ctx = this.ctx;
    const arm = radius * 0.22;
    ctx.beginPath();
    ctx.moveTo(x, y - radius);
    ctx.lineTo(x + arm, y - arm);
    ctx.lineTo(x + radius, y);
    ctx.lineTo(x + arm, y + arm);
    ctx.lineTo(x, y + radius);
    ctx.lineTo(x - arm, y + arm);
    ctx.lineTo(x - radius, y);
    ctx.lineTo(x - arm, y - arm);
    ctx.closePath();
    ctx.globalAlpha = Math.min(0.95, alpha);
    ctx.fillStyle = '#fff6c2';
    ctx.fill();
    ctx.globalAlpha = Math.min(0.55, alpha * 0.6);
    ctx.strokeStyle = '#ffe56a';
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  private ensureLine(margin: number, tier: VisualTier): void {
    if (this.lineW === this.w && this.zoneTier === tier && this.lineGrad) return;
    this.lineW = this.w;
    this.zoneTier = tier;
    const stops = hitZoneStops(tier);
    const gradient = this.ctx.createLinearGradient(margin, 0, this.w - margin, 0);
    gradient.addColorStop(0, hexFade(stops[0], 0));
    gradient.addColorStop(0.18, hexFade(stops[0], 1));
    gradient.addColorStop(0.5, hexFade(stops[1], 1));
    gradient.addColorStop(0.82, hexFade(stops[2], 1));
    gradient.addColorStop(1, hexFade(stops[2], 0));
    this.lineGrad = gradient;
  }

  private drawWaves(w: number, h: number, cycle: number, look: TierLook, pulse: number): void {
    const ctx = this.ctx;
    ctx.globalAlpha = (0.025 + look.color * 0.08) * look.pulse * (0.45 + pulse);
    ctx.lineWidth = 2;
    for (let band = 0; band < 3; band++) {
      ctx.strokeStyle = LANE_COLORS[band] ?? '#ffffff';
      ctx.beginPath();
      const y0 = h * (0.16 + band * 0.14);
      const amp = (4 + look.energy * 0.16) * (0.25 + pulse);
      for (let x = 0; x <= w; x += 14) {
        const y = y0 + Math.sin(x * 0.02 + cycle * Math.PI * 2 + band * 1.4) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawBars(w: number, cycle: number, look: TierLook, pulse: number): void {
    const ctx = this.ctx;
    const count = 12;
    const gap = 6;
    const width = Math.max(4, (w - 24 - gap * (count - 1)) / count);
    ctx.globalAlpha = 0.08 + look.pulse * 0.28 * (0.4 + look.color * 0.6);
    for (let i = 0; i < count; i++) {
      const wave = 0.25 + 0.75 * Math.abs(Math.sin(cycle * Math.PI * 2 + i * 0.7));
      const height = (8 + wave * (10 + look.energy * 0.28)) * (0.35 + pulse * 0.65);
      ctx.fillStyle = LANE_COLORS[i % 4] ?? '#ffffff';
      ctx.fillRect(12 + i * (width + gap), 10, width, height);
    }
    ctx.globalAlpha = 1;
  }

  private stepSparks(dt: number): void {
    for (let i = 0; i < POOL; i++) {
      const spark = this.pool[i];
      if (!spark || spark.life <= 0) continue;
      spark.life -= dt;
      if (spark.life <= 0) {
        spark.life = 0;
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += spark.gravity * dt;
    }
  }

  private drawKind(kind: number): void {
    const ctx = this.ctx;
    for (let i = 0; i < POOL; i++) {
      const spark = this.pool[i];
      if (!spark || spark.life <= 0 || spark.kind !== kind) continue;
      ctx.globalAlpha = Math.max(0, spark.life / spark.max);
      ctx.strokeStyle = PALETTE[spark.color] ?? '#ffffff';
      ctx.fillStyle = PALETTE[spark.color] ?? '#ffffff';
      ctx.beginPath();
      if (spark.kind === RING || spark.size >= 12) {
        const grow = 1 - spark.life / spark.max;
        ctx.lineWidth = 3;
        ctx.arc(spark.x, spark.y, spark.size + grow * 42, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

function hexFade(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function preloadDancers(): HTMLImageElement[] {
  const base = import.meta.env.BASE_URL || './';
  const root = new URL(base, window.location.href);
  const images: HTMLImageElement[] = [];
  for (let i = 0; i < DANCER_SRCS.length; i++) {
    const src = DANCER_SRCS[i] ?? DANCER_SRCS[0];
    const image = new Image();
    image.decoding = 'async';
    image.src = new URL(src, root).href;
    images.push(image);
  }
  return images;
}

function lowerBound(notes: Note[], time: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const note = notes[mid];
    if (note && note.time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
