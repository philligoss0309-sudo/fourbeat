import { traceDrifaIceCrown } from '../dancers/drifa';
import { drawFrostMark, drawIceShatter } from '../dancers/drifa-fx';
import { HOLD_MAX, noteEnd } from '../rules/holds';
import type { Difficulty, Flick, JudgementName, Note } from '../rules/types';
import {
  BREAK_HOLD_MS,
  DANCER_GROUNDED_BASELINE,
  DANCER_SRC_SIZE,
  blockingAmplitudeForMode,

  breathPulse,
  breathSway,
  bounceActive,
  cappedBounceSquash,
  emptyBounce,
  sampleBounce,
  type BounceSample,
  emptyBlocking,
  sampleBlocking,
  cheerEnvelope,
  cheerFor,
  ChoreographyClock,
  dancerPose,
  emptyChoreographySample,
  grooveBeatPos,
  grooveHalfTime,
  sampleChoreographyFrame,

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
  type Cheer,
  type DancerBox,
  type DancerImpulse,
  type DancerMotion,
  type ChoreographySample,
} from '../dancers/dancer';
import { blankLook, stepEnergy, writeLook, type TierLook, type VisualTier } from '../rules/visual';
import {
  DEFAULT_CHARACTER,
  FRAME_TIERS,
  characterAltTierFrameSrcs,
  characterTierFrameSrcs,
  type CharacterId,
  type OutfitId,
} from '../dancers/characters';
import { buildCrowd, drawCrowdLayer, type CrowdFigure } from './crowd';
import { FanCrowd, FAN_CROWD_RIM_CSS_PX, fanCrowdRimAlpha, fanCrowdRimAlphaForTier, fanCrowdSize, fanCrowdWantsMix, settleWithin, type FanCrowdSize } from './fan-crowd';
import { drawStageEdgeFigures } from './venue-sides';

const venueAssetResolver = (src: string): string =>
  new URL(src, new URL(import.meta.env.BASE_URL || './', window.location.href)).href;
import {
  DEFAULT_VISUAL_SETTINGS,
  MISS_SLATE,
  effectiveDancerOpacity,
  findDoubleNotePairs,
  laneColors,
  scrollPxPerSec,
  type NoteStyle,
  type VisualSettings,
} from '../rules/settings';
import { BACKDROP_BAKE_FILTER, MAX_RESIDENT_SOLO_SETS, SoloFrameLruCache, backdropVerticalAnchor, canRunBakedDuo, canvasFilterSupported, computeBackdropBakeRect, liftBackdropPixels, soloCacheKey } from '../versions/v15';
const BACKDROP_VIGNETTE_SCALE = 0.45;
/** One step darkens the darkest corner by less than 2 of 255 levels on the painted stages. */
const VIGNETTE_STEPS = 64;
/** The stage shading joins the plate once it has held still this long. */
const SHADING_REST_S = 0.6;
import { classifyBeatSubdivision, computeHitY, noteYPosition } from '../versions/v11';
import { drawUniqueFx, uniqueFxCharacter } from './unique-fx';
import { BEAM_MS, POP_MS, SHAKE_SCALE, isCenter, popShape, targetDip, type Pop } from './feel';
import { drawNeonBursts, loadNeonBursts, neonBurstActive } from './neon-burst';
import { drawSnowdriftSnow, snowdriftSnowActive } from './snowdrift-snow';
import { SHARD_POOL_CAP, shardTailLength, shardTuning } from '../versions/v13';
import {
  DUO_PAIRS,
  DuoController,
  boardThemeForSkin,
  characterStageIdentity,
  computeStageBackdropVisibility,
  duoPairFrameSrcs,
  activeDuoPair,
  duoPartnerFor,
  placeDuoArt,
  shouldFetchStageBackdrop,
  type BoardSkinId,
  type DuoFsmState,
  type DuoPairId,
  type DuoSample,
  type SyncGhostState,
} from '../versions/v14';
import { FLICK_VECTOR, SWIPE_KEY_LABELS, type SwipeKeyLabels } from '../rules/swipes';
import { SwipeFx, drawMoveCue, drawGlideBand, drawGlideBead, drawSlamNote, drawSwipeNote, type NoteKit } from './swipe-view';
import { createLook, type LookFrame, type PlayLook } from '../looks';
import { song, streakStep } from '../looks/song';
import { tonesOf } from '../looks/worlds';
import { MENU_COLORS } from '../menu/menu-colors';
import type { NeonCrew } from './neon-crew';
import { DuoFlourishTrigger, convexHull, drawDuoHalo, fitHalo, imageHull, type Halo, type Point } from '../dancers/duo-flourish';

const POOL = SHARD_POOL_CAP;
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
  color: string;
  kind: number;
  gravity: number;
  perfect: boolean;
  /** v13: exponential drag (1/s) for Geometry Wars streak shards. */
  drag: number;
}

export interface GhostRenderFrame {
  characterId: CharacterId;
  groove: number;
  ahead: boolean;
}

export interface Frame {
  chartTime: number;
  bpm: number;
  firstBeatOffset?: number;
  notes: Note[];
  pressed: boolean[];
  difficulty: Difficulty;
  now: number;
  dt: number;
  groove: number;
  comboBroken?: boolean;
  /** Current run combo (v14.1 Duo 50+ gate). */
  combo?: number;
  ghost?: GhostRenderFrame | null;
  syncState?: SyncGhostState | null;
  /** Countdown note hold: skip drawing falling notes / double bridges while the lead-in countdown plays. */
  hideNotes?: boolean;
  /** Name the key on each Swipe and Slam note. */
  swipeKeys?: boolean | SwipeKeyLabels;
  /** Light up where a move will land, from one beat before. */
  moveCue?: boolean;
  /** Menu only: how far the board (lanes, grid, receptors) has dropped in. 0 is out of view, 1 (default) is in play. */
  board?: number;
  /** Menu only: where the dancer stands, in canvas px, and how much of that to use over her place in play. */
  spot?: { foot: number; size: number; mix: number } | null;
}

/** Where the dancer stands this frame, for an act sharing her stage. */
export interface StageScene {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Canvas pixels per drawn pixel. */
  dpr: number;
  beatPos: number;
  now: number;
  dt: number;
  /** Calm background or reduced motion: no shaking or flicker. */
  still: boolean;
  /** The player's dancer opacity. 0 in Focus mode. */
  opacity: number;
  footY: number;
  size: number;
}

/** The lanes this frame, after notes and targets are drawn. */
export interface StageLanes {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  beatPos: number;
  now: number;
  dt: number;
  still: boolean;
  up: boolean;
  margin: number;
  laneW: number;
  gap: number;
  noteH: number;
  colors: readonly string[];
  visible: readonly Note[];
  noteY(note: Note): number;
  trace(x: number, y: number, w: number, h: number, lane: number): void;
}

/** A second act on stage (tour mode's Static bosses). It only draws: notes, speed and timing stay the board's own. */
export interface StageAct {
  /** Keeps the baked duo art off while someone else shares the stage. */
  readonly solo: boolean;
  /** 0: the dancer has the middle. 1: she stands left to make room. */
  readonly spread: number;
  behind(scene: StageScene): void;
  /** Draws the lead herself and returns true, or leaves it to her painted frames. */
  lead(scene: StageScene, footX: number, alpha: number): boolean;
  lanes(lanes: StageLanes): void;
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

export function traceNotePath(
  ctx: CanvasRenderingContext2D,
  style: NoteStyle,
  character: CharacterId | 'drifa',
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (style === 'classic') {
    roundRect(ctx, x, y, w, h, Math.min(14, h * 0.36));
    return;
  }
  if (character === 'neon') {
    // Faceted Diamond / Chamfered Hexagon
    const cut = Math.min(w * 0.2, h * 0.48);
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h * 0.5);
    ctx.closePath();
    return;
  }
  if (character === 'ginger') {
    // Sporty Goggle-Capsule (full pill)
    roundRect(ctx, x, y, w, h, h * 0.5);
    return;
  }
  if ((character as string) === 'drifa') {
    // Drífa (staged): three-spike ice crown. Unreachable until Drífa is wired into CharacterId.
    traceDrifaIceCrown(ctx, x, y, w, h);
    return;
  }
  if (character === 'cadence') {
    // Taped-Knuckle Plate: three shallow rounded lobes across the top, chamfered lower corners
    const lobe = Math.min(8, h * 0.20);
    const top = y + lobe;
    const c = Math.min(w * 0.10, h * 0.30);
    const r = Math.min(5, h * 0.12);
    ctx.beginPath();
    ctx.moveTo(x + r, top);
    for (let i = 0; i < 3; i++) {
      const a = x + (w / 3) * i;
      const b = x + (w / 3) * (i + 1);
      ctx.quadraticCurveTo((a + b) / 2, y - lobe * 0.9, b - (i === 2 ? r : 0), top);
    }
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.closePath();
    return;
  }
  if (character === 'cherry') {
    // Beveled Heart-Gem
    const cx = x + w * 0.5;
    const topDip = y + h * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx, y + h);
    ctx.bezierCurveTo(x + w * 0.14, y + h * 0.84, x, y + h * 0.58, x, y + h * 0.34);
    ctx.bezierCurveTo(x, y + h * 0.04, x + w * 0.36, y - h * 0.02, cx, topDip);
    ctx.bezierCurveTo(x + w * 0.64, y - h * 0.02, x + w, y + h * 0.04, x + w, y + h * 0.34);
    ctx.bezierCurveTo(x + w, y + h * 0.58, x + w * 0.86, y + h * 0.84, cx, y + h);
    ctx.closePath();
    return;
  }
  // Sage: Cat-Ear Badge
  const earH = Math.min(11, h * 0.26);
  const bodyTop = y + earH * 0.55;
  const r = Math.min(14, (h - earH * 0.4) * 0.46);
  ctx.beginPath();
  ctx.moveTo(x + r, bodyTop);
  // Left cat ear
  ctx.lineTo(x + w * 0.18, y - earH * 0.22);
  ctx.lineTo(x + w * 0.34, bodyTop);
  // Flat crown between ears
  ctx.lineTo(x + w * 0.66, bodyTop);
  // Right cat ear
  ctx.lineTo(x + w * 0.82, y - earH * 0.22);
  ctx.lineTo(x + w - r, bodyTop);
  // Right side, bottom, left side
  ctx.arcTo(x + w, bodyTop, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, bodyTop, r);
  ctx.arcTo(x, bodyTop, x + r, bodyTop, r);
  ctx.closePath();
}

function makeAurora(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const blobs: Array<[string, number, number]> = [
    ['rgba(46, 233, 255, 0.78)', 56, 76],
    ['rgba(224, 64, 251, 0.72)', 248, 290],
    ['rgba(176, 124, 255, 0.75)', 170, 44],
    ['rgba(56, 242, 168, 0.45)', 76, 260],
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

export function drawChevron(ctx: CanvasRenderingContext2D, lane: number, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h) * 0.25;
  ctx.beginPath();
  if (lane === 0) {
    ctx.moveTo(cx + s * 0.72, cy - s);
    ctx.lineTo(cx - s * 0.82, cy);
    ctx.lineTo(cx + s * 0.72, cy + s);
  } else if (lane === 1) {
    ctx.moveTo(cx - s, cy - s * 0.62);
    ctx.lineTo(cx, cy + s * 0.82);
    ctx.lineTo(cx + s, cy - s * 0.62);
  } else if (lane === 2) {
    ctx.moveTo(cx - s, cy + s * 0.62);
    ctx.lineTo(cx, cy - s * 0.82);
    ctx.lineTo(cx + s, cy + s * 0.62);
  } else {
    ctx.moveTo(cx - s * 0.72, cy - s);
    ctx.lineTo(cx + s * 0.82, cy);
    ctx.lineTo(cx - s * 0.72, cy + s);
  }
  ctx.stroke();
}

function unit(seed: number): number {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function freshSpark(): Spark {
  return { life: 0, max: 0, x: 0, y: 0, vx: 0, vy: 0, size: 2, color: '#ffffff', kind: SPARK, gravity: 0, perfect: false, drag: 0 };
}

export class Renderer {
  /** The dancer's picture on stage this frame, for the picture-in-picture camera. */
  poseNow: HTMLImageElement | null = null;
  private ctx: CanvasRenderingContext2D;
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
  /** The last note opened in each lane, for the Snappy and Heavy feels. */
  private readonly pops: Pop[] = [0, 1, 2, 3].map(() => ({ at: -1e9, judgement: 'miss', center: false }));
  /** Seconds since a note was missed. */
  private missClock = 1e9;
  private bounce = [0, 0, 0, 0];
  private perfectBounce = [0, 0, 0, 0];
  private energy = 60;
  private look: TierLook = blankLook();
  private lastBeat = -1;
  private lineGrad: CanvasGradient | null = null;
  private lineW = 0;
  private cssW = 0;
  private stagePlateKey = '';
  private stagePlate: HTMLCanvasElement | null = null;
  private veil: HTMLCanvasElement | null = null;
  private veilKey = '';
  private readonly edgeSprites = new Map<string, HTMLCanvasElement>();
  /** The stage shading as last asked for, and for how long it has stayed the same. */
  private shading = -1;
  private shadingStill = 0;
  private zoneTier: VisualTier = 'neutral';
  private zonePulse = 0;
  private zoneMiss = 0;
  private character: CharacterId = DEFAULT_CHARACTER;
  private settings: VisualSettings = { ...DEFAULT_VISUAL_SETTINGS };

  /** The player's Note Style setting. Character Unique draws Cadence's taped-knuckle plate. */
  private get noteStyle(): VisualSettings['noteStyle'] {
    return this.settings.noteStyle;
  }
  private soloFrameLru = new SoloFrameLruCache<HTMLImageElement>(MAX_RESIDENT_SOLO_SETS);
  private outfit: OutfitId = 'default';
  private partnerOutfit: OutfitId = 'default';
  private reducedMotionQuery: MediaQueryList | null = null;
  private duoFrameSets = new Map<DuoPairId, { in: HTMLImageElement[]; loop: HTMLImageElement[]; out: HTMLImageElement[] }>();
  private duo = new DuoController();
  /** Online versus: no duo partner (an opponent could be the partner). */
  duoDisabled = false;
  /** Set while a tour song is on stage. */
  stageAct: StageAct | null = null;
  /** Paints on the stage's back wall, behind the dancer and the lanes (versus effects). */
  backWall: ((scene: StageScene) => void) | null = null;
  /** Neon backup dancers and charms behind the lead. Null on boards that do without. */
  crew: NeonCrew | null = null;
  /** How the board is drawn. Null is the game's own look. */
  playLook: PlayLook | null = null;
  private frameDt = 0.016;
  private lastDuoSample: DuoSample | null = null;
  private lastDuoState: DuoFsmState = 'SOLO';
  private lastDuoExitBeat = -10;
  private blocking = emptyBlocking();
  private boardSkin: BoardSkinId = 'arcade-default';
  private ghostScratch: HTMLCanvasElement | null = null;
  private stageBackdrops = new Map<CharacterId, HTMLImageElement>();
  private venue: CharacterId | null = null;
  private bakedBackdrop: { char: CharacterId; canvas: HTMLCanvasElement; w: number; h: number } | null = null;
  onDuoLinkUp: ((pairId: DuoPairId) => void) | null = null;
  private crowd: readonly CrowdFigure[] = buildCrowd();
  private fanCrowd = new FanCrowd((src) => venueAssetResolver(src));
  /** Unique per-character effect clock (seconds), advanced by frame dt. */
  private uniqueFxClock = 0;
  /** Neon burst clock (seconds), advanced by frame dt while the peak band is active. */
  private neonBurstClock = 0;
  /** Snow clock (seconds), advanced by frame dt. */
  private snowClock = 0;
  private crowdDensityShown = 0;
  /** Staged visual-feedback: milestone crowd jump in CSS px (negative = up), set by main each frame. */
  crowdJumpCssPx = 0;
  private breakUntil = 0;
  private choreo = new ChoreographyClock();
  private choreoSample: ChoreographySample = emptyChoreographySample();
  private ghostChoreo = new ChoreographyClock();
  private ghostSample: ChoreographySample = emptyChoreographySample();
  private lastBpm = 120;
  private lastFrameCount = 12;
  private poseShown: VisualTier = 'neutral';
  private stepShown = 0;
  private hitLane = 0;
  private holdImpact = false;
  private perfectStreak = 0;
  private cheer: Cheer = 'none';
  private cheerAt = -1e9;
  private tierBounce: BounceSample = emptyBounce();
  private impulse: DancerImpulse = { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0, at: -1e9 };
  private motion: DancerMotion = { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0 };
  private dancerBox: DancerBox = { x: 0, y: 0, size: 0 };

  constructor(private canvas: HTMLCanvasElement) {
    // Every frame covers the whole canvas, so the browser never has to blend it with the page under it.
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas is unavailable');
    this.ctx = context;
    this.fanCrowd.held = true;
    this.aurora = makeAurora();
    this.vignette = makeVignette();
    this.pool = Array.from({ length: POOL }, freshSpark);
    const parent = canvas.parentElement;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    }
    if (parent && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.resize());
      observer.observe(parent);
    }
  }

  setSettings(next: VisualSettings): void {
    if ((this.playLook?.id ?? 'stage') !== next.look) this.playLook = createLook(next.look);
    this.settings = { ...next };
  }

  getSettings(): VisualSettings {
    return { ...this.settings };
  }

  /** Clear transient run state (sparks, glows, dancer energy/cheer) on clean Restart Track. */
  resetRun(): void {
    this.playLook?.clear();
    this.swipeFx.reset();
    for (let i = 0; i < POOL; i++) {
      const spark = this.pool[i];
      if (spark) spark.life = 0;
    }
    this.laneGlow = [0, 0, 0, 0];
    this.missGlow = [0, 0, 0, 0];
    for (const pop of this.pops) pop.at = -1e9;
    this.missClock = 1e9;
    this.bounce = [0, 0, 0, 0];
    this.perfectBounce = [0, 0, 0, 0];
    this.energy = 60;
    this.lastBeat = -1;
    this.zonePulse = 0;
    this.zoneMiss = 0;
    this.duo.reset();
    this.lastDuoSample = null;
    this.choreo.reset();
    this.ghostChoreo.reset();
    this.breakUntil = 0;
    this.perfectStreak = 0;
    this.cheer = 'none';
    this.cheerAt = -1e9;
    this.impulse = { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0, at: -1e9 };
  }

  get energyShown(): number {
    return this.energy;
  }

  get choreographyTelemetry(): {
    pose: VisualTier;
    step: number;
    frameCount: number;
    posesPerSec: number;
    halfTime: number;
    bpm: number;
  } {
    return {
      pose: this.poseShown,
      step: this.stepShown,
      frameCount: this.lastFrameCount,
      posesPerSec: this.choreoSample.posesPerSec,
      halfTime: grooveHalfTime(this.lastBpm),
      bpm: this.lastBpm,
    };
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.w = width;
    this.h = height;
    this.cssW = width;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.lineW = 0;
  }

  reactBreak(at: number): void {
    const when = Number.isFinite(at) ? at : 0;
    this.breakUntil = Math.max(this.breakUntil, when + BREAK_HOLD_MS);
  }

  private readonly swipeFx = new SwipeFx();
  private swipeMove = '';
  private swipeHitY = 0;
  private swipeColors: readonly string[] = [];

  strike(judgement: JudgementName, lane: number, chords: number, at: number): void {
    const safeLane = lane >= 0 && lane < 4 ? lane : 0;
    writeImpulse(this.impulse, judgement, safeLane, chords, Number.isFinite(at) ? at : 0);
    this.hitLane = safeLane;
  }

  /** A Swipe or Slam was hit. */
  flick(flick: Flick, lane: number, now: number): void {
    const still = this.settings.calmBackground || this.settings.focusMode || Boolean(this.reducedMotionQuery?.matches);
    this.swipeFx.hit(flick, lane, this.centers, this.swipeHitY, this.swipeColors, now, still);
    if (still) return;
    // The usual shards, thrown the way of the move. A slam throws them in every lane.
    const [dx, dy] = FLICK_VECTOR[flick];
    const lanes = flick === 'slam' ? [0, 1, 2, 3] : [lane];
    for (const at of lanes) {
      const x = this.centers[at] ?? 0;
      const color = this.swipeColors[at] ?? '#2EE9FF';
      if (flick === 'slam' && at !== lane) this.playLook?.hit(at, x, this.swipeHitY, color, 'perfect', false);
      if (this.playLook?.ownSparks) continue;
      for (let i = 0; i < 14; i++) {
        const spark = this.take();
        if (!spark) return;
        const angle = Math.atan2(dy, dx) + (unit(i * 3.1 + at * 7.7 + now) - 0.5) * 0.9;
        const speed = 260 + unit(i * 5.3 + at + now) * 620;
        Object.assign(spark, { life: 0.34 + unit(i * 1.9) * 0.2, x, y: this.swipeHitY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 2.6, color, kind: SPARK, gravity: 60, drag: 2.2, perfect: true });
        spark.max = spark.life;
      }
    }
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

  /** False until the player first interacts: the menu only needs the idle dancer. */
  private assetsArmed = false;
  private spot: Frame['spot'] = null;
  /** Menu only: drawn on the stage just behind the dancer. x is her middle, y her feet, mix fades with the menu. */
  behindDancer: ((ctx: CanvasRenderingContext2D, x: number, y: number, size: number, mix: number) => void) | null = null;
  menuWash = '#e040fb';

  /** Where the receptors sit, in canvas CSS px. The menu drops its buttons onto this line. */
  get hitLine(): number {
    return this.hitY;
  }

  /** The menu shows the picked dancer's venue before the first tap; the rest of her art still waits. */
  showVenue(): void {
    if (shouldFetchStageBackdrop() && !(this.bakedBackdrop?.char === this.hall)) this.ensureStageBackdrop(this.hall);
  }

  private heldSrcs: Array<[HTMLImageElement, string]> = [];

  /** Start loading everything a song needs. Safe to call repeatedly. */
  armAssets(): void {
    if (this.assetsArmed) return;
    this.assetsArmed = true;
    this.fanCrowd.held = false;
    for (const [img, src] of this.heldSrcs) img.src = src;
    this.heldSrcs = [];
    this.setCharacter(this.character);
  }

  holdDancer(held: boolean): void {
    this.holdImpact = held;
  }

  /** Whose hall this is: the lead's own, unless she is on tour in someone else's. */
  get hall(): CharacterId {
    return this.venue ?? this.character;
  }

  setVenue(id: CharacterId | null): void {
    if (this.venue === id) return;
    this.venue = id;
    this.openHall();
  }

  private openHall(): void {
    if (this.bakedBackdrop && this.bakedBackdrop.char !== this.hall) this.bakedBackdrop = null;
    if (this.assetsArmed && shouldFetchStageBackdrop()) this.ensureStageBackdrop(this.hall);
  }

  setCharacter(id: CharacterId): void {
    this.character = id;
    this.ensureSoloFrameSet(id, this.outfit);
    this.openHall();
    const pair = this.duoPairFor(id);
    if (this.assetsArmed && pair && canRunBakedDuo(pair, this.leadOutfitIn(pair), this.partnerOutfit)) {
      // v15.1.4: pre-warm Duo frames (staggered) at character select / song setup, well before combo 50.
      this.ensureDuoFrameSet(pair);
    } else if (!canRunBakedDuo(pair, this.leadOutfitIn(pair), this.partnerOutfit)) {
      this.releaseDuoFrames();
    }
    void this.preloadSessionAssets();
  }

  setOutfit(outfit: OutfitId): void {
    const prev = this.outfit;
    this.outfit = outfit;
    if (prev !== outfit) {
      // Spec §3.2 #1: evict unequipped outfit on switch
      this.soloFrameLru.evict(soloCacheKey(this.character, prev));
    }
    this.ensureSoloFrameSet(this.character, outfit);
    const pair = this.duoPairFor(this.character);
    if (!canRunBakedDuo(pair, this.leadOutfitIn(pair), this.partnerOutfit)) {
      this.releaseDuoFrames();
      this.duo.reset();
      this.lastDuoSample = null;
    }
  }

  setPartnerOutfit(outfit: OutfitId): void {
    this.partnerOutfit = outfit;
    const pair = this.duoPairFor(this.character);
    if (!canRunBakedDuo(pair, this.leadOutfitIn(pair), this.partnerOutfit)) {
      this.releaseDuoFrames();
      this.duo.reset();
      this.lastDuoSample = null;
    }
  }

  private duoPick: DuoPairId | null = null;

  /** The equipped outfit only matters to a pairing its dancer is in. */
  private leadOutfitIn(pair: DuoPairId | null): OutfitId {
    return pair && duoPartnerFor(pair, this.character) ? this.outfit : 'default';
  }

  private duoPairFor(id: CharacterId): DuoPairId | null {
    return activeDuoPair(id, this.duoPick);
  }

  /** Player's duo picker choice. Cosmetic only. */
  setDuoPick(pick: DuoPairId | null): void {
    if (pick === this.duoPick) return;
    this.duoPick = pick;
    this.releaseDuoFrames();
    this.duo.reset();
    this.lastDuoSample = null;
    this.lastDuoState = 'SOLO';
    void this.preloadSessionAssets();
  }

  /** Same condition the duo controller uses to allow a partner on stage. */
  private duoCanAppear(): boolean {
    const pair = this.duoPairFor(this.character);
    return Boolean(pair) && !this.duoDisabled && this.settings.duoMode !== 'solo'
      && canRunBakedDuo(pair, this.leadOutfitIn(pair), this.partnerOutfit);
  }

  private warmedImages = new WeakSet<HTMLImageElement>();
  private preloadWarmTimer = 0;

  /** Stage shape the fan crowd uses: the canvas box when laid out, else the window. */
  private sessionFanSize(): FanCrowdSize {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 1 && rect.height > 1) return fanCrowdSize(rect.width, rect.height);
    if (this.w > 1 && this.h > 1) return fanCrowdSize(this.w, this.h);
    return fanCrowdSize(window.innerWidth || 1280, window.innerHeight || 800);
  }

  /**
   * Before play: load and decode the selected lead's crowd atlases for this stage shape, the duo
   * partner's crowd mix and the duo dance frames, then draw each once offscreen so the first
   * visible draw does not upload a large texture mid-song. Only the selected lead and the duo
   * partner that can appear are loaded. Resolves when done or after timeoutMs; never rejects,
   * and never blocks the start: callers do not await it before playing.
   */
  preloadSessionAssets(timeoutMs = 6000): Promise<void> {
    if (typeof document === 'undefined' || !this.assetsArmed) return Promise.resolve();
    const calm = this.settings.calmBackground || this.settings.focusMode;
    const size = this.sessionFanSize();
    const duoPair = this.duoCanAppear() ? this.duoPairFor(this.character) : null;
    if (!calm && [this.character, duoPair ? duoPartnerFor(duoPair, this.character) : null].some((c) => c && neonBurstActive(c))) loadNeonBursts();
    if (!calm) this.fanCrowd.preload(this.character, size, duoPair);
    let duoSet: { in: HTMLImageElement[]; loop: HTMLImageElement[]; out: HTMLImageElement[] } | null = null;
    if (duoPair && !this.settings.focusMode) duoSet = this.ensureDuoFrameSet(duoPair);
    const duoImgs = duoSet ? [...duoSet.in, ...duoSet.loop, ...duoSet.out] : [];
    const duoSettled = duoImgs.map((img) => imageSettled(img));
    const crowdSettled = calm ? Promise.resolve() : this.fanCrowd.whenSettled(timeoutMs);
    return settleWithin([crowdSettled, ...duoSettled], timeoutMs).then(() => {
      this.warmSessionAssets(size);
      // Duo frames decode one per animation frame; warm any that finish after the timeout window.
      this.scheduleLateWarm(size, 0);
    }).catch(() => undefined);
  }

  private scheduleLateWarm(size: FanCrowdSize, tries: number): void {
    if (tries > 40 || typeof window === 'undefined') return;
    if (this.preloadWarmTimer) window.clearTimeout(this.preloadWarmTimer);
    this.preloadWarmTimer = window.setTimeout(() => {
      this.preloadWarmTimer = 0;
      this.warmSessionAssets(size);
      const pending = [...this.duoFrameSets.values()].some((set) =>
        [...set.in, ...set.loop, ...set.out].some((img) => img.src && !(img.complete && img.naturalWidth >= 2)));
      if (pending) this.scheduleLateWarm(size, tries + 1);
    }, 250);
  }

  private warmSessionAssets(size: FanCrowdSize): void {
    this.fanCrowd.warm(size);
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalAlpha = 0.01;
    for (const set of this.duoFrameSets.values()) {
      for (const img of [...set.in, ...set.loop, ...set.out]) {
        if (!img.complete || img.naturalWidth < 2 || this.warmedImages.has(img)) continue;
        try {
          ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, 4, 4);
          this.warmedImages.add(img);
        } catch {
          /* first draw uploads as before */
        }
      }
    }
  }

  /** Holds as little as possible while another screen plays over this stage. */
  rest(on: boolean): void {
    this.fanCrowd.rest(on);
    if (!on || !this.stagePlateKey) return;
    this.stagePlate = this.veil = null;
    this.stagePlateKey = '';
    this.edgeSprites.clear();
  }

  /** The end of a stage that will not draw again: gives its pictures back now instead of whenever the browser gets to it. */
  dispose(): void {
    if (this.preloadWarmTimer) window.clearTimeout(this.preloadWarmTimer);
    this.fanCrowd.dispose();
    this.releaseDuoFrames();
    this.stagePlate = this.veil = this.bakedBackdrop = null;
    this.edgeSprites.clear();
    this.canvas.width = this.canvas.height = 0;
  }

  releaseDuoFrames(): void {
    for (const [oldId, oldSet] of this.duoFrameSets.entries()) {
      for (const img of [...oldSet.in, ...oldSet.loop, ...oldSet.out]) img.src = '';
      this.duoFrameSets.delete(oldId);
    }
  }

  get outfitName(): OutfitId {
    return this.outfit;
  }

  get residentSoloSetCount(): number {
    return this.soloFrameLru.size;
  }

  stageBackdropReady(id: CharacterId = this.character): boolean {
    if (this.bakedBackdrop && this.bakedBackdrop.char === id) return true;
    const img = this.stageBackdrops.get(id);
    return Boolean(img && img.complete && img.naturalWidth >= 2);
  }

  setBoardSkin(skin: BoardSkinId): void {
    this.boardSkin = skin;
  }

  get boardSkinId(): BoardSkinId {
    return this.boardSkin;
  }

  get duoState(): DuoFsmState {
    return this.duo.currentState;
  }

  /** Optional Phase 2 hook: inject or trigger lazy fetch of a character's 2048x2048 WebP backdrop. */
  setStageBackdrop(id: CharacterId, img: HTMLImageElement): void {
    this.stageBackdrops.set(id, img);
  }

  private ensureStageBackdrop(id: CharacterId): HTMLImageElement | null {
    const existing = this.stageBackdrops.get(id);
    if (existing) return existing;
    if (!shouldFetchStageBackdrop()) return null;
    const base = import.meta.env.BASE_URL || './';
    const root = new URL(base, window.location.href);
    const img = new Image();
    img.decoding = 'async';
    img.src = new URL(characterStageIdentity(id).backdropSrc, root).href;
    this.stageBackdrops.set(id, img);
    return img;
  }

  /** Lazy async pair preload (LRU cap = 1 active Duo pair, never in SW SHELL precache). */
  ensureDuoFrameSet(pairId: DuoPairId): { in: HTMLImageElement[]; loop: HTMLImageElement[]; out: HTMLImageElement[] } {
    const existing = this.duoFrameSets.get(pairId);
    if (existing) return existing;
    // LRU eviction: release any prior pair so WebKit GPU texture memory stays well under budget
    for (const [oldId, oldSet] of this.duoFrameSets.entries()) {
      if (oldId !== pairId) {
        for (const img of [...oldSet.in, ...oldSet.loop, ...oldSet.out]) img.src = '';
        this.duoFrameSets.delete(oldId);
      }
    }
    const base = import.meta.env.BASE_URL || './';
    const root = new URL(base, window.location.href);
    const urls = duoPairFrameSrcs(pairId);
    // v15.1.4: create all 16 <img> slots up front but fetch + decode ONE per animation frame,
    // so Duo never causes a burst of 16 decodes on the combo-50 ARMED/LOAD_IN frame.
    const loadList = (list: string[]) =>
      list.map(() => {
        const img = new Image();
        img.decoding = 'async';
        return img;
      });
    const set = { in: loadList(urls.in), loop: loadList(urls.loop), out: loadList(urls.out) };
    const queue: Array<[HTMLImageElement, string]> = [];
    const allSrcs = [...urls.in, ...urls.loop, ...urls.out];
    [...set.in, ...set.loop, ...set.out].forEach((img, i) => queue.push([img, new URL(allSrcs[i]!, root).href]));
    const step = () => {
      if (this.duoFrameSets.get(pairId) !== set) return; // released meanwhile
      const next = queue.shift();
      if (!next) return;
      const [img, href] = next;
      img.src = href;
      const advance = () => scheduleDuoDecodeStep(step);
      if (typeof img.decode === 'function') img.decode().then(advance, advance);
      else advance();
    };
    scheduleDuoDecodeStep(step);
    this.duoFrameSets.set(pairId, set);
    return set;
  }

  readyDuoFrames(pairId: DuoPairId): number {
    const set = this.duoFrameSets.get(pairId);
    if (!set) return 0;
    let count = 0;
    for (const img of [...set.in, ...set.loop, ...set.out]) {
      if (img && img.complete && img.naturalWidth >= 2) count += 1;
    }
    return count;
  }

  get characterName(): CharacterId {
    return this.character;
  }

  get crowdDensity(): number {
    return this.crowdDensityShown;
  }

  private ensureSoloFrameSet(id: CharacterId, outfit: OutfitId = 'default'): HTMLImageElement[][] {
    const key = soloCacheKey(id, outfit);
    const existing = this.soloFrameLru.get(key);
    if (existing) return existing;
    const base = import.meta.env.BASE_URL || './';
    const root = new URL(base, window.location.href);
    const set = FRAME_TIERS.map((tier) =>
      (outfit === 'alt' ? characterAltTierFrameSrcs(id, tier) : characterTierFrameSrcs(id, tier)).map((src) => {
        const img = new Image();
        img.decoding = 'async';
        const href = new URL(src, root).href;
        if (this.assetsArmed || tier === 'neutral') img.src = href;
        else this.heldSrcs.push([img, href]);
        return img;
      }),
    );
    this.soloFrameLru.set(key, set);
    return set;
  }

  private ensureFrameSet(id: CharacterId): HTMLImageElement[][] {
    return this.ensureSoloFrameSet(id, 'default');
  }


  readyDancers(): number {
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

  impact(lane: number, judgement: JudgementName, groove: number, timingDelta = 1): void {
    const safeLane = lane >= 0 && lane < 4 ? lane : 0;
    Object.assign(this.pops[safeLane]!, { at: performance.now(), judgement, center: isCenter(judgement, timingDelta) });
    this.bounce[safeLane] = 1;
    this.perfectBounce[safeLane] = judgement === 'perfect' ? 1 : 0;
    writeLook(groove, this.look);
    if (judgement === 'miss') {
      if (this.settings.missFeedback !== 'off') {
        this.missGlow[safeLane] = 1;
        // A run of misses breaks the picture once, not over and over while the player finds her feet again.
        if (this.missClock > 2.4) this.missClock = 0;
      }
    } else {
      this.laneGlow[safeLane] = judgement === 'perfect' ? 1 : judgement === 'great' ? 0.72 : 0.42;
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
    const miss = judgement === 'miss';
    if (miss && this.settings.missFeedback === 'off') return;
    const x = this.centers[lane] || this.w / 2;
    const y = this.hitY || this.h * 0.78;
    const colors = laneColors(this.settings);
    const laneColor = colors[lane] ?? '#2EE9FF';
    const color = miss ? MISS_SLATE : laneColor;
    const calmFx = this.settings.calmBackground || this.settings.focusMode;
    const tune = shardTuning(judgement, calmFx);
    this.playLook?.hit(lane, x, y, color, judgement, calmFx || Boolean(this.reducedMotionQuery?.matches));
    const trails = calmFx ? 0 : this.look.trails;
    const count = this.playLook?.ownSparks ? 0 : miss ? tune.count : tune.count + Math.round(trails * (judgement === 'perfect' ? 4 : 2));
    for (let i = 0; i < count; i++) {
      const spark = this.take();
      if (!spark) return;
      // Radial GW2 burst with slight per-shard jitter so streaks fan organically
      const angle = (Math.PI * 2 * i) / count + (unit(i * 3.1 + lane * 7.7 + Math.floor(y)) - 0.5) * 0.42;
      const speed = tune.speedMin + unit(i * 5.3 + lane * 2.9 + 1) * (tune.speedMax - tune.speedMin);
      spark.life = tune.life * (0.82 + unit(i * 1.9 + 3) * 0.3);
      spark.max = spark.life;
      spark.x = x;
      spark.y = y;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed - (miss ? 6 : 30);
      spark.size = judgement === 'perfect' ? 2.6 : 2.0;
      spark.color = color;
      spark.kind = SPARK;
      spark.gravity = tune.gravity;
      spark.drag = tune.drag;
      spark.perfect = judgement === 'perfect';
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
      ring.drag = 0;
      ring.perfect = judgement === 'perfect';
    }
    if (miss || trails < 0.08) return;
    const trailCount = judgement === 'perfect' ? 7 : judgement === 'great' ? 5 : 3;
    for (let i = 0; i < trailCount; i++) {
      const spark = this.take();
      if (!spark) return;
      const trailLife = 0.46 + (i % 3) * 0.06;
      spark.life = trailLife;
      spark.max = trailLife;
      spark.x = x + (i - trailCount / 2) * 3;
      spark.y = y;
      spark.vx = (i - trailCount / 2) * 18;
      spark.vy = -150 - i * 26 - trails * 75;
      spark.size = 1.4 + (i % 2);
      spark.color = i % 4 === 0 ? '#ffe56a' : color;
      spark.kind = TRAIL;
      spark.gravity = -30;
      spark.drag = 0;
      spark.perfect = judgement === 'perfect';
    }
  }

  private spawnFirework(x: number, y: number, seed: number, count: number): void {
    const colors = laneColors(this.settings);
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
      spark.color = i % 5 === 0 ? '#ffe56a' : colors[i % 4] ?? '#ffffff';
      spark.kind = FIREWORK;
      spark.gravity = 70;
      spark.drag = 0;
      spark.perfect = false;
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
    ring.color = '#ffe56a';
    ring.kind = FIREWORK;
    ring.gravity = 0;
    ring.drag = 0;
    ring.perfect = false;
  }

  render(frame: Frame): void {
    if (this.w < 2 || this.h < 2) this.resize();
    const ctx = this.ctx;
    const { w, h } = this;
    const step = Number.isFinite(frame.dt) ? frame.dt : 0.016;
    this.frameDt = step;
    const colors = laneColors(this.settings);
    const focus = this.settings.focusMode;
    const calm = this.settings.calmBackground || focus;

    this.energy = stepEnergy(this.energy, frame.groove, step);
    const look = writeLook(this.energy, this.look);
    this.zonePulse = Math.max(0, this.zonePulse - step * 5.5);
    this.zoneMiss = Math.max(0, this.zoneMiss - step * 5.5);
    for (let lane = 0; lane < 4; lane++) {
      this.laneGlow[lane] = Math.max(0, this.laneGlow[lane] - step * 1.8);
      this.missGlow[lane] = Math.max(0, this.missGlow[lane] - step * 2.4);
      this.bounce[lane] = Math.max(0, this.bounce[lane] - step * 5.5);
    }
    this.stepSparks(step);

    ctx.save();

    const beat = 60 / Math.max(1, frame.bpm);
    const firstBeat = frame.firstBeatOffset ?? 0;
    const beatPos = Math.max(0, frame.chartTime - firstBeat) / beat;
    const phase = (((frame.chartTime - firstBeat) % beat) + beat) % beat;
    const pulse = calm ? 0.15 : Math.exp((-phase / beat) * 7);
    const beatIndex = Math.floor(beatPos);
    const grooveBeatPos = beatPos * grooveHalfTime(frame.bpm);
    if (beatIndex !== this.lastBeat) {
      this.lastBeat = beatIndex;
      if (!calm && look.fireworks > 0.12) {
        const count = 8 + Math.round(look.fireworks * 8);
        this.spawnFirework(w * (beatIndex % 2 === 0 ? 0.22 : 0.78), h * 0.16, beatIndex * 4 + 1, count);
        if (look.fireworks > 0.55) this.spawnFirework(w * 0.5, h * 0.1, beatIndex * 4 + 9, count - 2);
      }
    }

    // Board skins belong to the game's own look.
    const dressed = this.playLook;
    // Some looks change only what is around the board and leave its lanes and notes alone.
    const skinned = dressed?.board ? dressed : null;
    const skin: BoardSkinId = dressed ? 'arcade-default' : this.boardSkin;
    const skinTokens = boardThemeForSkin(skin);
    const charStage = characterStageIdentity(this.hall);
    const duoPartnerRimMix = this.lastDuoSample?.partnerRimMix ?? 0;

    // Z0a–Z0b: Base anchor + Character Stage Backdrop Hook (graceful procedural venue wash in Phase 1; zero 404s)
    // Opaque and covers everything, so nothing needs clearing first.
    const baseColor = focus ? '#07060f' : (look.color < 0.35 ? charStage.deepAnchor : '#07060f');

    const reducedMotion = Boolean(this.reducedMotionQuery?.matches);
    const backdropImg = !focus ? this.stageBackdrops.get(this.hall) : undefined;
    const masterReady = Boolean(backdropImg && backdropImg.complete && backdropImg.naturalWidth >= 2);
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const targetBakeW = Math.max(2, Math.round(w * dpr));
    const targetBakeH = Math.max(2, Math.round(h * dpr));

    // Viewport-bake 2048x2048 master into a single DPR-sized offscreen canvas, then release master (saves ~12.3 MiB on iPhone)
    if (
      !focus &&
      masterReady &&
      backdropImg &&
      typeof document !== 'undefined' &&
      (!this.bakedBackdrop ||
        this.bakedBackdrop.char !== this.hall ||
        Math.abs(this.bakedBackdrop.w - targetBakeW) > 16 ||
        Math.abs(this.bakedBackdrop.h - targetBakeH) > 16)
    ) {
      const rect = computeBackdropBakeRect(backdropImg.naturalWidth, backdropImg.naturalHeight, w, h, dpr);
      const off = document.createElement('canvas');
      off.width = rect.bakeWidth;
      off.height = rect.bakeHeight;
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingEnabled = true;
        // v15.1.1: one-time brightness/saturation lift baked into the offscreen canvas (zero per-frame cost).
        const canFilter = typeof octx.filter === 'string';
        if (canFilter) octx.filter = BACKDROP_BAKE_FILTER;
        octx.drawImage(backdropImg, rect.dx, rect.dy, rect.dw, rect.dh);
        if (canFilter) octx.filter = 'none';
        if (!canFilter || !canvasFilterSupported(octx)) liftBackdropPixels(octx, off.width, off.height);
        this.bakedBackdrop = { char: this.hall, canvas: off, w: rect.bakeWidth, h: rect.bakeHeight };
        // Release 16 MiB 2048x2048 master texture
        backdropImg.src = '';
        this.stageBackdrops.delete(this.hall);
      }
    }

    const bakedReady = Boolean(this.bakedBackdrop && this.bakedBackdrop.char === this.hall);
    const hasLoadedBackdrop = bakedReady || masterReady;
    const vis = computeStageBackdropVisibility({
      focusMode: focus,
      calmBackground: this.settings.calmBackground,
      reducedMotion,
      backdropReady: hasLoadedBackdrop,
      skinCenterDarken: skinTokens.backdropCenterDarken,
    });
    const backdropSrc = bakedReady && this.bakedBackdrop ? this.bakedBackdrop.canvas : backdropImg;
    const vignetteAlpha = (0.22 + look.vignette * 0.78) * (1 - (calm ? 0 : look.fireworks * 0.55)) * (vis.drawBackdrop ? BACKDROP_VIGNETTE_SCALE : 1);
    // Nothing but the edge sheen comes between the plate and the vignette on the plain stage, so the vignette is
    // painted into the plate, in steps too small to see, instead of being blended over the whole stage every frame.
    // While groove moves it, it is blended after all: painting the plate anew at every step made songs stutter.
    const plainStage = Boolean(vis.drawBackdrop && backdropSrc && !dressed && skin !== 'beat-synced' && skin !== 'neon-mode');
    const shading = Math.round(vignetteAlpha * VIGNETTE_STEPS) / VIGNETTE_STEPS;
    this.shadingStill = shading === this.shading ? this.shadingStill + step : 0;
    this.shading = shading;
    const plateVignette = plainStage && this.shadingStill > SHADING_REST_S ? shading : 0;
    // A look with a world of its own covers the painted stage, so the plate holds that world's floor instead, or nothing.
    const world = dressed?.floor && !focus ? dressed : null;
    if (world) {
      const tones = tonesOf(...MENU_COLORS[this.hall]);
      const plateKey = `${world.id}|${tones.join('')}|${this.canvas.width}x${this.canvas.height}|${w}x${h}`;
      if (this.stagePlateKey !== plateKey) {
        this.stagePlateKey = plateKey;
        const plate = (this.stagePlate ||= document.createElement('canvas'));
        plate.width = this.canvas.width;
        plate.height = this.canvas.height;
        const g = plate.getContext('2d', { alpha: false });
        g?.setTransform(ctx.getTransform());
        if (!g || !world.floor!(g, w, h, tones)) this.stagePlate = null;
      }
      ctx.globalAlpha = 1;
      if (this.stagePlate) this.copy(this.stagePlate);
    } else if (vis.drawBackdrop && backdropSrc) {
      // Base color, backdrop and center shade never move, so they are painted once into a plate
      // and copied 1:1 each frame instead of blending the whole stage three times.
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const plateKey = `${this.hall}|${bakedReady}|${cw}x${ch}|${w}x${h}|${baseColor}|${vis.alpha}|${vis.centerDarken}|${plateVignette}`;
      if (this.stagePlateKey !== plateKey) {
        const plate = (this.stagePlate ||= document.createElement('canvas'));
        plate.width = cw;
        plate.height = ch;
        const g = plate.getContext('2d', { alpha: false });
        if (g) {
          g.setTransform(ctx.getTransform());
          g.fillStyle = baseColor;
          g.fillRect(0, 0, w, h);
          g.globalAlpha = vis.alpha;
          if (backdropSrc !== backdropImg) {
            g.drawImage(backdropSrc, 0, 0, w, h);
          } else {
            const iw = backdropImg.naturalWidth;
            const ih = backdropImg.naturalHeight;
            const scale = Math.max(w / iw, h / ih);
            const dw = iw * scale;
            const dh = ih * scale;
            g.drawImage(backdropImg, (w - dw) * 0.5, (h - dh) * backdropVerticalAnchor(w, h), dw, dh);
          }
          // Center-weighted darkening safety pass (enforces <= 12% center luminance cap)
          const shade = g.createRadialGradient(w * 0.5, h * 0.44, Math.min(w, h) * 0.06, w * 0.5, h * 0.44, Math.max(w, h) * 0.58);
          shade.addColorStop(0, hexFade('#07060f', vis.centerDarken));
          shade.addColorStop(1, 'rgba(7,6,15,0)');
          g.globalAlpha = 1;
          g.fillStyle = shade;
          g.fillRect(0, 0, w, h);
          if (plateVignette > 0) {
            g.globalAlpha = plateVignette;
            g.drawImage(this.vignette, 0, 0, w, h);
          }
          this.stagePlateKey = plateKey;
          this.edgeSprites.clear();
        }
      }
      ctx.globalAlpha = 1;
      if (this.stagePlate) this.copy(this.stagePlate);
      // Z0c: Beat-locked peripheral edge sheen (suppressed in calmBackground & prefers-reduced-motion)
      // + 210 ms partner rim-light edge crossfade during Duo choreography (§1.7)
      const partnerId = duoPartnerFor(this.duoPairFor(this.character), this.character);
      if (duoPartnerRimMix > 0.01 && partnerId) {
        const partnerRim = characterStageIdentity(partnerId).rimAccent;
        const mixAlpha = (vis.animateMotion ? 0.16 + pulse * 0.05 : 0.13) * duoPartnerRimMix;
        this.drawEdgeLight('left', partnerRim, mixAlpha, plateVignette);
        this.drawEdgeLight('right', partnerRim, mixAlpha, plateVignette);
      } else if (vis.animateMotion && pulse > 0.05) {
        this.drawEdgeLight('top', charStage.rimAccent, 0.05 + pulse * 0.04, plateVignette);
      }
    } else {
      ctx.globalAlpha = 1;
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = focus ? 0.08 : 0.14 + look.color * 0.36;
      ctx.fillStyle = focus ? '#140f22' : charStage.depthWash;
      ctx.fillRect(0, 0, w, h);
      if (!focus) {
        // Peripheral character venue rim glow (strictly edges & top/floor bands, keeping center corridor dark)
        const rimAlpha = calm ? 0.07 : 0.12 + pulse * 0.04;
        const leftRim = ctx.createLinearGradient(0, 0, w * 0.24, 0);
        leftRim.addColorStop(0, hexFade(charStage.rimAccent, rimAlpha));
        leftRim.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = leftRim;
        ctx.globalAlpha = 1;
        ctx.fillRect(0, 0, w * 0.24, h);
        const rightRim = ctx.createLinearGradient(w, 0, w * 0.76, 0);
        const partnerId = duoPartnerFor(this.duoPairFor(this.character), this.character);
        const rightColor = duoPartnerRimMix > 0.05 && partnerId ? characterStageIdentity(partnerId).rimAccent : charStage.rimAccent;
        rightRim.addColorStop(0, hexFade(rightColor, rimAlpha * (1 + duoPartnerRimMix * 0.35)));
        rightRim.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rightRim;
        ctx.fillRect(w * 0.76, 0, w * 0.24, h);
      }
      ctx.globalAlpha = calm ? 0.08 : (0.04 + look.color * 0.24) * (0.55 + pulse * look.pulse);
      ctx.drawImage(this.aurora, 0, 0, w, h);
    }

    if (!calm && !hasLoadedBackdrop) {
      this.drawWaves(w, h, phase / beat, look, pulse, colors);
      this.drawBars(w, phase / beat, look, pulse, colors);
    }

    // Board Skin Z0 additions: Beat-Synced Stage Floor EQ or Neon Overdrive Perspective Grid
    if (skin === 'beat-synced' && !calm) {
      this.drawBeatSyncedFloorEq(w, h, phase / beat, pulse, hitZoneAccent(look.tier));
    } else if (skin === 'neon-mode' && !focus) {
      this.drawNeonPerspectiveGrid(w, h, calm ? 0 : beatPos);
    }

    const quiet = calm || reducedMotion;
    this.missClock += step;
    const lf: LookFrame | null = dressed
      ? { ctx, w, h, dpr, dt: step, beat: beatPos, pulse, still: quiet, tones: tonesOf(...MENU_COLORS[this.hall]), combo: frame.combo ?? 0, miss: this.missClock }
      : null;
    if (dressed && lf && !focus) {
      song.tick(performance.now(), beatPos, quiet);
      dressed.backdrop(lf, frame.board ?? 1);
    }

    ctx.globalAlpha = 1;
    if (plateVignette > 0) this.veil = null;
    else if (plainStage) {
      this.veil = null;
      ctx.globalAlpha = vignetteAlpha;
      ctx.drawImage(this.vignette, 0, 0, w, h);
      ctx.globalAlpha = 1;
    } else this.drawVeil(w, h, vignetteAlpha, world, streakStep(frame.combo ?? 0), frame.board ?? 1);
    // Approved background effects behind crowd, dancer, notes and receptors.
    // Solo: only the lead character's own effect. Duo on stage (previous frame's duo mix > 0):
    // both partners' effects together. Existing ring-and-dot fireworks are unchanged.
    {
      const onStage: string[] = [this.character as string];
      const duoOnStage = Boolean(this.lastDuoSample && this.lastDuoSample.duoMix > 0.01);
      if (duoOnStage) {
        const partner = duoPartnerFor(this.duoPairFor(this.character), this.character);
        if (partner && !onStage.includes(partner as string)) onStage.push(partner as string);
      }
      const dt = Math.max(0, Math.min(0.1, step));
      if (!calm && onStage.some((c) => snowdriftSnowActive(c))) {
        this.snowClock += dt;
        drawSnowdriftSnow(ctx, w, h, this.snowClock);
      }
      const uniqueChars = onStage.map((c) => uniqueFxCharacter(c)).filter((c): c is NonNullable<typeof c> => c !== null);
      if (!calm && uniqueChars.length) {
        this.uniqueFxClock += dt;
        for (const c of uniqueChars) drawUniqueFx(ctx, w, h, c, this.uniqueFxClock);
      }
      if (!calm && look.fireworks > 0.12 && onStage.some((c) => neonBurstActive(c))) {
        this.neonBurstClock += dt;
        drawNeonBursts(ctx, w, h, this.neonBurstClock);
      }
    }

    const board = frame.board ?? 1;
    this.spot = frame.spot ?? null;
    if (board < 1 && !focus) this.drawMenuLights(w, h, beatPos, pulse, calm || reducedMotion, 1 - board, colors);

    // The lead's fan-item loop replaces the procedural figures, solo and duo; they stand in until
    // its atlases load. A duo in play swaps to the pair's mix on a 50 streak.
    const fanSize = fanCrowdSize(w, h);
    const fanCrowdOn = !calm && this.fanCrowd.prepare(this.character, fanSize);
    const duoNow = this.lastDuoSample;
    // Keep the pair's mix resident for the whole session whenever a duo can appear, so it is not
    // loaded and decoded at the combo-50 join or dropped when the duo leaves the stage.
    if (this.duoCanAppear()) this.fanCrowd.prepareDuo(this.duoPairFor(this.character), fanSize);
    else if (!duoNow) this.fanCrowd.prepareDuo(null, fanSize);
    else if (this.settings.duoMode === 'always' || look.tier === 'high' || look.tier === 'peak') {
      this.fanCrowd.prepareDuo(this.duoPairFor(this.character), fanSize);
    }
    if (!calm) {
      this.crowdDensityShown = drawCrowdLayer(
        ctx,
        // The plain stand-in figures belong to the painted stage.
        dressed && dressed.id !== 'grid' ? [] : fanCrowdOn ? [] : this.crowd,
        w,
        h,
        beatPos,
        look,
        pulse,
        hitZoneAccent(look.tier),
        this.zonePulse,
        this.crowdJumpCssPx * (this.w / Math.max(1, (this.cssW || this.w))),
      );
      if (fanCrowdOn) {
        const fanTier = this.crowdDensityShown > 0.01 && look.tier !== 'dismal' ? look.tier : null;
        this.fanCrowd.keep(fanTier, frame.combo ?? 0, performance.now());
        const mix = fanCrowdWantsMix(frame.combo ?? 0, Boolean(duoNow && duoNow.phase !== null), fanTier);
        // Milestone jump and flash rim on the fan-item crowd, same offset and strength as the old figures.
        const fanScale = this.w / Math.max(1, (this.cssW || this.w));
        this.fanCrowd.draw(ctx, w, h, beatPos, fanTier, fanSize, performance.now(), mix, {
          jumpY: this.crowdJumpCssPx * fanScale,
          rimAlpha: fanCrowdRimAlphaForTier(fanTier ? fanCrowdRimAlpha(pulse, look.pulse, look.fireworks, this.zonePulse, this.crowdDensityShown) : 0, fanTier),
          rimColor: hitZoneAccent(look.tier),
          rimOffsetPx: FAN_CROWD_RIM_CSS_PX * fanScale,
        });
      }
      // Review build: small character venue figures at the backdrop edges, in the crowd band (behind notes).
      drawStageEdgeFigures({
        ctx,
        w,
        h,
        character: this.character,
        resolveAsset: venueAssetResolver,
        tier: look.tier,
        groovePhase: grooveBeatPos - Math.floor(grooveBeatPos),
        still: reducedMotion,
        hitPulse: this.zonePulse,
        crowdJumpCanvasPx: this.crowdJumpCssPx * (this.w / Math.max(1, (this.cssW || this.w))),
        upscroll: this.settings.scrollDirection === 'upscroll',
        cssPerCanvasPx: ((this.cssW || this.w)) / Math.max(1, this.w),
      });
    } else {
      this.crowdDensityShown = 0;
    }

    // Widened desktop highway: 20px box gutters on desktop (>=540px), 8px on mobile
    const wide = w >= 540;
    const margin = wide ? 16 : 10;
    const gap = wide ? 20 : 8;
    const laneW = (w - margin * 2 - gap * 3) / 4;
    const noteH = Math.max(28, Math.min(54, laneW * 0.56));
    const scrollDir = this.settings.scrollDirection;
    const hitY = computeHitY(h, noteH, scrollDir, this.settings.lift);
    this.hitY = hitY;

    // Constant scroll speed decoupled from canvas height & difficulty
    const pxPerSec = scrollPxPerSec(this.settings.scrollSpeed);
    const travelSpan = scrollDir === 'upscroll' ? h - hitY + noteH + 28 : hitY + noteH + 28;
    const lookahead = travelSpan / pxPerSec;

    // Z4–Z7: Highway Glass, Grid, Notes, Receptors & Sparks
    // Split-Res 16-Bit Pixel Cabinet: imageSmoothingEnabled = false is scoped STRICTLY inside Z4-Z7!
    const pixelBoard = skinTokens.pixelCrispBoard;
    ctx.save();
    if (pixelBoard) {
      ctx.imageSmoothingEnabled = false;
    }

    // On the menu the whole board waits above the stage; Play slides it down in front of the dancer.
    const lifted = (1 - board) * (h + 12);
    // Fully lifted, none of it can be seen, so the menu skips drawing it. Lane centers still update.
    const boardShown = board > 0;
    if (lifted > 0) ctx.translate(0, -lifted);

    // Lane Dim scrim (0–90%, default 70%; boosted gently in Focus Mode) so notes pop cleanly.
    const effectiveDim = focus ? Math.max(this.settings.laneDim, 82) : this.settings.laneDim;
    const dimAlpha = Math.max(0, Math.min(0.85, (effectiveDim / 100) * 0.72 * skinTokens.laneGlassAlphaScale));
    const laneRad = skinTokens.laneCornerRadius;
    if (boardShown && dimAlpha > 0.01) {
      ctx.globalAlpha = dimAlpha;
      ctx.fillStyle = skinTokens.laneGlassHex;
      for (let lane = 0; lane < 4; lane++) {
        const lx = pixelBoard ? Math.round(margin + lane * (laneW + gap)) : margin + lane * (laneW + gap);
        const lw = pixelBoard ? Math.round(laneW) : laneW;
        if (pixelBoard) ctx.fillRect(lx, 8, lw, Math.round(h - 16));
        else {
          roundRect(ctx, lx, 8, lw, h - 16, laneRad);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    // 4 Lane boxes with Board-Skin-styled rails and localized non-red slate dim on miss
    const beatRailPulse = skin === 'beat-synced' && !calm ? pulse * skinTokens.railPulseAlphaMax : 0;
    const downbeatBoost = skin === 'beat-synced' && !calm && beatIndex % 4 === 0 ? 0.08 : 0;
    for (let lane = 0; lane < 4; lane++) {
      const x = pixelBoard ? Math.round(margin + lane * (laneW + gap)) : margin + lane * (laneW + gap);
      const lw = pixelBoard ? Math.round(laneW) : laneW;
      this.centers[lane] = x + lw / 2;
      if (!boardShown) continue;
      const color = colors[lane] ?? '#ffffff';
      const miss = this.missGlow[lane] ?? 0;
      if (skinned && lf) {
        const missed = miss > 0.05 && this.settings.missFeedback !== 'off';
        skinned.lane(lf, lane, x, 0, lw, h, missed ? MISS_SLATE : color, missed ? miss * 0.5 : Math.max(frame.pressed[lane] ? 0.3 : 0, this.laneGlow[lane] ?? 0));
        continue;
      }

      if (pixelBoard) {
        if (miss > 0.05 && this.settings.missFeedback !== 'off') {
          ctx.globalAlpha = 0.1 + miss * 0.24;
          ctx.fillStyle = MISS_SLATE;
          ctx.fillRect(x, 8, lw, Math.round(h - 16));
        } else {
          const glow = Math.max(frame.pressed[lane] ? 0.16 : 0.025, (this.laneGlow[lane] ?? 0) * 0.34);
          ctx.globalAlpha = (0.025 + glow) * (0.35 + look.lane * 0.65);
          ctx.fillStyle = color;
          ctx.fillRect(x, 8, lw, Math.round(h - 16));
        }
        // Chunky 2px double-bevel 16-bit pixel cabinet borders
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0b0916';
        ctx.strokeRect(x + 1, 9, lw - 2, Math.round(h - 18));
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = color;
        ctx.strokeRect(x + 3, 11, lw - 6, Math.round(h - 22));
      } else {
        roundRect(ctx, x, 8, lw, h - 16, laneRad);
        if (miss > 0.05 && this.settings.missFeedback !== 'off') {
          ctx.globalAlpha = 0.06 + miss * 0.22;
          ctx.fillStyle = MISS_SLATE;
        } else {
          const glow = Math.max(frame.pressed[lane] ? 0.14 : 0.025, (this.laneGlow[lane] ?? 0) * 0.34);
          ctx.globalAlpha = (0.025 + glow) * (0.35 + look.lane * 0.65);
          ctx.fillStyle = color;
        }
        ctx.fill();

        if (skin === 'neon-mode') {
          const prevOp = ctx.globalCompositeOperation;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = calm ? 0.18 : 0.30;
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = color;
          ctx.stroke();
          ctx.globalCompositeOperation = prevOp;
          ctx.globalAlpha = 0.22;
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        } else {
          ctx.globalAlpha = 0.16 + beatRailPulse + downbeatBoost;
          ctx.lineWidth = skinTokens.laneBorderWidth;
          ctx.strokeStyle = downbeatBoost > 0 ? hitZoneAccent(look.tier) : color;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    if (!calm && boardShown) this.drawKind(FIREWORK);

    // Scrolling Beat Grid (measure bars + dashed half-beat ticks synced to BPM & firstBeatOffset)
    if (boardShown && this.settings.beatGrid !== 'off') {
      this.drawBeatGrid(w, h, margin, hitY, pxPerSec, frame.chartTime, beat, firstBeat, lookahead);
    }

    if (lifted > 0) ctx.translate(0, lifted);
    // Z3 (v15.1 §6.3): Idol Stage — Solo + Matched-Entity Duo + Holographic Ghost & Sync Dance —
    // IN FRONT of lane glass / lane fills / rails / beat grid, strictly BEHIND Z4 falling notes,
    // double-note bridges, receptors, hit VFX and the DOM touch pads.
    this.drawDancer(w, h, beatPos, frame.bpm, look.tier, frame.now, colors, focus, calm, Boolean(frame.comboBroken), frame.ghost ?? null, frame.syncState ?? null, frame.combo ?? 0);
    if (lf && boardShown && !focus) dressed?.damage?.(lf);
    ctx.globalAlpha = 1;
    // Split-Res Retro Pixel Board safety: the HD idol draws smooth; re-assert crisp pixels for Z4 notes/receptors/sparks.
    ctx.imageSmoothingEnabled = !pixelBoard;

    if (lifted > 0) ctx.translate(0, -lifted);
    // Visible notes & double-note bridges
    const first = lowerBound(frame.notes, frame.chartTime - 0.4);
    const drawnNotes = frame.hideNotes ? [] : frame.notes;
    const maxTime = frame.chartTime + lookahead + 0.08;
    const doublePairs = findDoubleNotePairs(drawnNotes, first, maxTime, frame.now);
    const doubleSet = new Set<Note>();
    for (const [left, right] of doublePairs) {
      doubleSet.add(left);
      doubleSet.add(right);
      const y = noteYPosition(hitY, left.time - frame.chartTime, pxPerSec, scrollDir);
      if (y > h + 20 || y < -noteH - 20) continue;
      const x1 = (this.centers[left.lane] ?? 0) + (laneW - 6) * 0.44;
      const x2 = (this.centers[right.lane] ?? 0) - (laneW - 6) * 0.44;
      if (x2 > x1) {
        this.drawDoubleBridge(x1, x2, y, colors[left.lane] ?? '#2EE9FF', colors[right.lane] ?? '#FFD23F');
      }
    }

    // Hold bodies, under every note: a lane-colored beam from the start of the hold to its end.
    for (let i = lowerBound(frame.notes, frame.chartTime - HOLD_MAX - 0.5); i < drawnNotes.length; i++) {
      const note = drawnNotes[i];
      if (!note || note.time > maxTime) break;
      if (!note.hold || note.skipped || note.held === 'done') continue;
      const end = noteEnd(note);
      const on = note.held === 'on';
      const lost = note.held === 'dropped' || (note.judged && note.judgement === 'miss');
      // While held, the part that already passed the target is gone.
      const from = on ? Math.max(note.time, frame.chartTime) : note.time;
      if (end <= from) continue;
      const y1 = noteYPosition(hitY, from - frame.chartTime, pxPerSec, scrollDir);
      const y2 = noteYPosition(hitY, end - frame.chartTime, pxPerSec, scrollDir);
      const top = Math.max(-40, Math.min(y1, y2));
      const bottom = Math.min(h + 40, Math.max(y1, y2));
      if (bottom <= top) continue;
      this.drawHold(this.centers[note.lane] ?? 0, laneW - 6, top, bottom, y2, lost ? MISS_SLATE : colors[note.lane] ?? '#2EE9FF', on, lost, look.note, pulse, pixelBoard);
    }

    const kit: NoteKit = {
      ctx, now: frame.now, still: calm || reducedMotion, material: skinned ? skinned.id : pixelBoard ? 'pixel' : 'stage',
      outline: (lane, x, y, nw, nh) => {
        if (skinned) skinned.outline(ctx, lane, x, y, nw, nh);
        else if (pixelBoard) {
          ctx.beginPath();
          ctx.rect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, Math.round(nw / 2) * 2, Math.round(nh / 2) * 2);
        } else traceNotePath(ctx, this.noteStyle, this.character, x, y, nw, nh);
      },
    };
    const swipeCaps = frame.swipeKeys === true ? SWIPE_KEY_LABELS : frame.swipeKeys || null;
    if (frame.moveCue) {
      const beat = 60 / Math.max(1, frame.bpm);
      for (let i = first; i < drawnNotes.length; i++) {
        const note = drawnNotes[i];
        if (!note || note.time > frame.chartTime + beat) break;
        if (note.judged || note.skipped || note.time < frame.chartTime || !(note.flick || note.glide?.i === 0)) continue;
        drawMoveCue(kit, note, 1 - (note.time - frame.chartTime) / beat, this.centers, hitY, laneW - 6, noteH - 2, colors);
      }
    }

    // Glide bands, under their beads.
    for (let i = first; i < drawnNotes.length; i++) {
      const head = drawnNotes[i];
      if (!head || head.time > maxTime) break;
      // Start from the first bead still to play, so the band runs out as the finger crosses.
      if (!head.glide || head.judged || head.skipped || (head.glide.i > 0 && !drawnNotes[i - 1]?.judged)) continue;
      const run = drawnNotes.slice(i, i + head.glide.n - head.glide.i).filter((bead) => bead.glide?.from === head.glide!.from);
      ctx.globalAlpha = look.note;
      drawGlideBand(kit, run.map((bead) => ({ x: this.centers[bead.lane] ?? 0, y: noteYPosition(hitY, bead.time - frame.chartTime, pxPerSec, scrollDir), color: colors[bead.lane] ?? '#2EE9FF' })), noteH - 2);
      ctx.globalAlpha = 1;
    }

    // Render individual notes tightly inside lane boxes (zero 116% bleed)
    for (let i = first; i < drawnNotes.length; i++) {
      const note = drawnNotes[i];
      if (!note || note.time > maxTime) break;
      if (note.skipped) continue;
      if (note.judged && note.judgement !== 'miss') continue;
      const age = note.judged && note.judgedAt ? (frame.now - note.judgedAt) / 1000 : 0;
      if (note.judged && age > 0.18) continue;
      const x = margin + note.lane * (laneW + gap);
      const y = noteYPosition(hitY, note.time - frame.chartTime, pxPerSec, scrollDir) - noteH / 2;
      if (y > h + 20 || y < -noteH - 30) continue;
      const color = colors[note.lane] ?? '#2EE9FF';
      if (note.glide) {
        ctx.globalAlpha = note.judged ? Math.max(0, 1 - age / 0.18) : look.note;
        drawGlideBead(kit, note.lane, x + laneW / 2, y + noteH / 2, laneW - 6, noteH - 2, color, note.judged, note.glide.i === 0, note.glide.dir);
        continue;
      }
      if (note.flick) {
        ctx.globalAlpha = note.judged ? Math.max(0, 1 - age / 0.18) : look.note;
        if (note.flick === 'slam') drawSlamNote(kit, this.centers, y + noteH / 2, laneW - 6, noteH - 2, colors, note.judged, swipeCaps);
        else drawSwipeNote(kit, note.flick, note.lane, x + laneW / 2, y + noteH / 2, laneW - 6, noteH - 2, color, note.judged, swipeCaps);
        continue;
      }
      const nx = x + 3;
      const ny = y + 1;
      const nw = laneW - 6;
      const nh = noteH - 2;
      const isDouble = doubleSet.has(note);
      if (skinned && lf) {
        const sub = this.settings.beatSnap && !note.judged ? classifyBeatSubdivision(note.time, frame.bpm, firstBeat) : null;
        ctx.globalAlpha = note.judged ? Math.max(0, 1 - age / 0.18) : look.note;
        skinned.note(lf, {
          lane: note.lane, x: x + laneW / 2, y: y + noteH / 2, w: nw, h: nh, color, gone: note.judged, double: isDouble,
          accent: sub === 'eighth' ? '#ffffff' : sub === 'sixteenth' ? '#ffe880' : null,
        });
        continue;
      }

      ctx.save();
      ctx.globalAlpha = note.judged ? Math.max(0, 1 - age / 0.18) : look.note;

      const bodyColor = note.judged ? MISS_SLATE : color;
      const calmFx = this.settings.calmBackground || this.settings.focusMode;
      const prevOp = ctx.globalCompositeOperation;

      if (pixelBoard) {
        // Crisp 16-bit Pixel Cabinet note: 2px stepped grid, dark pixel outline, top-left specular pip
        const px = Math.round(nx / 2) * 2;
        const py = Math.round(ny / 2) * 2;
        const pw = Math.max(8, Math.round(nw / 2) * 2);
        const ph = Math.max(12, Math.round(nh / 2) * 2);
        ctx.fillStyle = '#090714';
        ctx.fillRect(px - 2, py - 2, pw + 4, ph + 4);
        ctx.fillStyle = bodyColor;
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = 'rgba(7, 6, 15, 0.55)';
        ctx.fillRect(px + 4, py + 4, pw - 8, ph - 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 2, py + 2, 6, 2);
        ctx.fillRect(px + 2, py + 2, 2, 6);
        if (isDouble) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(px - 3, py - 3, pw + 6, ph + 6);
        }
        ctx.lineWidth = 2;
        ctx.strokeStyle = note.judged ? '#dce4f5' : '#ffffff';
        drawChevron(ctx, note.lane, px, py, pw, ph);
        ctx.restore();
        continue;
      }

      // Geometry Wars 2 multi-layered additive neon outer bloom halos (lane color)
      if (!note.judged) {
        ctx.globalCompositeOperation = 'lighter';
        const baseA = ctx.globalAlpha;
        const overdrive = skin === 'neon-mode';
        const layers: Array<[number, number, number]> = calmFx
          ? [[7, 7, 0.10], [3.5, 4, 0.18]]
          : overdrive
            ? [[13, 10, 0.09], [8, 7, 0.16], [4, 4, 0.28]]
            : [[11, 9, 0.07], [7, 6, 0.12], [3.5, 3.5, 0.22]];
        for (const [pad, lw, a] of layers) {
          traceNotePath(ctx, this.noteStyle, this.character, nx - pad, ny - pad, nw + pad * 2, nh + pad * 2);
          ctx.strokeStyle = bodyColor;
          ctx.lineWidth = lw;
          ctx.globalAlpha = baseA * a * (isDouble ? 1.25 : 1);
          ctx.stroke();
        }
        ctx.globalAlpha = baseA;
      }

      // Twin white outer rim halo for simultaneous double notes
      if (isDouble) {
        ctx.globalCompositeOperation = 'lighter';
        traceNotePath(ctx, this.noteStyle, this.character, nx - 2.5, ny - 2.5, nw + 5, nh + 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.globalCompositeOperation = prevOp;
      }

      // Dark glass body tinted with lane color (GW2 vector look, not flat fill)
      traceNotePath(ctx, this.noteStyle, this.character, nx, ny, nw, nh);
      ctx.fillStyle = note.judged ? 'rgba(30, 34, 52, 0.85)' : '#07060f';
      ctx.fill();
      if (!note.judged) {
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = ctx.globalAlpha * 0.42;
        ctx.fillStyle = bodyColor;
        ctx.fillRect(nx - 2, ny - 2, nw + 4, nh + 4);
        ctx.restore();
      }

      // Cadence taped-knuckle plate: two faint diagonal tape stripes, clipped to the note shape.
      // Skipped on judged (dimmed) notes so they do not clutter that state.
      if (this.character === 'cadence' && this.noteStyle === 'character' && !note.judged) {
        ctx.save();
        traceNotePath(ctx, this.noteStyle, this.character, nx, ny, nw, nh);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = Math.max(1.5, nh * 0.06);
        for (const f of [0.40, 0.60]) {
          ctx.beginPath();
          ctx.moveTo(nx + nw * f - nh * 0.25, ny + nh);
          ctx.lineTo(nx + nw * f + nh * 0.25, ny);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Electric outer vector wireframe rim (bright lane color)
      ctx.globalCompositeOperation = note.judged ? prevOp : 'lighter';
      traceNotePath(ctx, this.noteStyle, this.character, nx, ny, nw, nh);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = bodyColor;
      ctx.stroke();

      // Inner double-rim shimmer
      traceNotePath(ctx, this.noteStyle, this.character, nx + 3, ny + 3, nw - 6, nh - 6);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = note.judged
        ? 'rgba(220, 228, 245, 0.6)'
        : this.character === 'cherry' && this.noteStyle === 'character'
          ? 'rgba(255, 224, 170, 0.85)'
          : hexFade(bodyColor, 0.8);
      ctx.stroke();

      // Hot-white luminous laser-tube core along the outer rim
      if (!note.judged) {
        traceNotePath(ctx, this.noteStyle, this.character, nx, ny, nw, nh);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.stroke();
      }
      ctx.globalCompositeOperation = prevOp;

      // Optional Beat-Snap Note Accenting (§3.10, default OFF)
      if (this.settings.beatSnap && !note.judged) {
        const sub = classifyBeatSubdivision(note.time, frame.bpm, firstBeat);
        if (sub === 'eighth') {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.lineWidth = 2.2;
          traceNotePath(ctx, this.noteStyle, this.character, nx + 3.5, ny + 3.5, nw - 7, nh - 7);
          ctx.stroke();
        } else if (sub === 'sixteenth') {
          ctx.strokeStyle = 'rgba(255, 232, 128, 0.95)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          traceNotePath(ctx, this.noteStyle, this.character, nx + 3.5, ny + 3.5, nw - 7, nh - 7);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Directional chevron
      ctx.lineWidth = Math.max(2.4, noteH * 0.085);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Luminous direction chevron: lane-color glow + hot-white core
      if (!note.judged) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineWidth = Math.max(4.2, noteH * 0.14);
        ctx.strokeStyle = hexFade(color, 0.75);
        drawChevron(ctx, note.lane, nx, ny, nw, nh);
        ctx.globalCompositeOperation = prevOp;
      }
      ctx.lineWidth = Math.max(2.2, noteH * 0.075);
      ctx.strokeStyle = note.judged ? '#dce4f5' : '#ffffff';
      drawChevron(ctx, note.lane, nx, ny, nw, nh);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Receptors + Character-unique press glow + Cool Slate Dim-Crack miss feedback
    for (let lane = 0; boardShown && lane < 4; lane++) {
      const x = margin + lane * (laneW + gap);
      const color = colors[lane] ?? '#ffffff';
      const y = hitY - noteH / 2;
      const pop = (this.bounce[lane] ?? 0) * ((this.perfectBounce[lane] ?? 0) > 0 ? 0.16 : 0.08);
      const center = this.centers[lane] ?? x;
      const miss = this.missGlow[lane] ?? 0;
      const glow = this.laneGlow[lane] ?? 0;
      const isPressed = Boolean(frame.pressed[lane]);
      const dip = calm || reducedMotion ? 0 : targetDip(this.settings.feel, this.pops[lane]!, frame.now) * (scrollDir === 'upscroll' ? -1 : 1);
      const rx = x + 3;
      const ry = y + 1;
      const rw = laneW - 6;
      const rh = noteH - 2;
      if (skinned && lf) {
        ctx.save();
        ctx.translate(center, hitY + dip);
        ctx.scale(1 + pop, 1 + pop);
        skinned.target(lf, { lane, x: 0, y: 0, w: rw, h: rh, color, gone: false, double: false, accent: null, glow, pressed: isPressed, miss: this.settings.missFeedback === 'off' ? 0 : miss });
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.translate(center, hitY + dip);
      ctx.scale(1 + pop, 1 - pop * 0.65);
      ctx.translate(-center, -hitY);

      // Receptor press glow (GW2 plasma bloom for both note styles; character motifs on top)
      if ((isPressed || glow > 0.12)) {
        this.drawReceptorGlow(center, hitY, rw, rh, color, Math.max(isPressed ? 0.85 : 0, glow));
      }

      if (miss > 0.08 && this.settings.missFeedback !== 'off') {
        // Non-red Cool Slate/Indigo Dim-Crack (#7A8BB0)
        traceNotePath(ctx, this.noteStyle, this.character, rx, ry, rw, rh);
        ctx.fillStyle = 'rgba(122, 139, 176, 0.14)';
        ctx.fill();
        ctx.globalAlpha = 0.45 + miss * 0.55;
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = MISS_SLATE;
        if (this.settings.missFeedback === 'slate') ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        if (this.settings.missFeedback === 'slate') {
          // Localized diagonal receptor shatter crack
          ctx.beginPath();
          ctx.moveTo(center - rw * 0.22, hitY - rh * 0.34);
          ctx.lineTo(center - rw * 0.04, hitY - rh * 0.04);
          ctx.lineTo(center + rw * 0.1, hitY + rh * 0.06);
          ctx.lineTo(center + rw * 0.24, hitY + rh * 0.36);
          ctx.moveTo(center - rw * 0.04, hitY - rh * 0.04);
          ctx.lineTo(center - rw * 0.18, hitY + rh * 0.22);
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#a5b6d8';
          ctx.stroke();
        }
      } else {
        // GW2 neon vector receptor: dark glass body, additive lane-color rim, hot-white core
        const calmRx = this.settings.calmBackground || focus;
        traceNotePath(ctx, this.noteStyle, this.character, rx, ry, rw, rh);
        ctx.fillStyle = '#07060f';
        ctx.globalAlpha = 0.7;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = isPressed ? 0.5 : 0.16 + glow * 0.3;
        ctx.fillStyle = color;
        ctx.fillRect(rx - 2, ry - 2, rw + 4, rh + 4);
        ctx.restore();

        const rimA = isPressed ? 1 : 0.55 + look.lane * 0.35 + pulse * 0.14 * look.pulse + glow * 0.28;
        ctx.globalCompositeOperation = 'lighter';
        if (!calmRx) {
          ctx.globalAlpha = rimA * 0.16;
          ctx.lineWidth = 8;
          ctx.strokeStyle = color;
          traceNotePath(ctx, this.noteStyle, this.character, rx - 1, ry - 1, rw + 2, rh + 2);
          ctx.stroke();
        }
        ctx.globalAlpha = rimA * 0.3;
        ctx.lineWidth = 5;
        ctx.strokeStyle = color;
        traceNotePath(ctx, this.noteStyle, this.character, rx, ry, rw, rh);
        ctx.stroke();
        ctx.globalAlpha = rimA;
        ctx.lineWidth = isPressed || (this.bounce[lane] ?? 0) > 0.2 ? 2.8 : 2.0;
        ctx.strokeStyle = color;
        traceNotePath(ctx, this.noteStyle, this.character, rx, ry, rw, rh);
        ctx.stroke();
        ctx.globalAlpha = rimA * 0.85;
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = '#ffffff';
        traceNotePath(ctx, this.noteStyle, this.character, rx, ry, rw, rh);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';

        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        drawChevron(ctx, lane, rx, ry, rw, rh);
      }
      ctx.restore();
    }

    // Hit zone horizontal line (no red flash on miss!)
    this.ensureLine(margin, look.tier);
    if (this.lineGrad && boardShown) {
      const thick = 2.4 + this.zonePulse * 3.0;
      ctx.globalAlpha = 0.52 + this.zonePulse * 0.42 + pulse * 0.1 * look.pulse;
      ctx.fillStyle = this.lineGrad;
      ctx.fillRect(margin, hitY - thick / 2, w - margin * 2, thick);
      const gold = streakGlow(this.perfectStreak);
      if (gold > 0.02) {
        ctx.globalAlpha = gold * (0.28 + this.zonePulse * 0.4);
        ctx.fillStyle = '#ffe56a';
        ctx.fillRect(margin, hitY - 1.5, w - margin * 2, 3);
      }
      ctx.globalAlpha = 1;
    }

    if (boardShown && !skinned && !calm && look.fireworks > 0.08) {
      ctx.globalAlpha = look.fireworks * (0.3 + pulse * 0.45);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = pulse > 0.6 ? '#ffe56a' : '#7dfff0';
      roundRect(ctx, 5, 5, w - 10, h - 10, 20);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (boardShown && skin === 'beat-synced' && !calm && pulse > 0.12) {
      const ringExpand = (1 - pulse) * 10;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = 2;
      for (let lane = 0; lane < 4; lane++) {
        const cx = this.centers[lane] ?? 0;
        ctx.strokeStyle = colors[lane] ?? '#2EE9FF';
        ctx.globalAlpha = pulse * 0.28;
        ctx.beginPath();
        ctx.arc(cx, hitY, noteH * 0.42 + ringExpand, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.stageAct) {
      const visible: Note[] = [];
      for (let i = first; i < drawnNotes.length && drawnNotes[i]!.time <= maxTime; i++) if (!drawnNotes[i]!.skipped) visible.push(drawnNotes[i]!);
      this.stageAct.lanes({
        ctx, w, h, beatPos, now: frame.now, dt: step, still: calm || reducedMotion, up: scrollDir === 'upscroll', margin, laneW, gap, noteH, colors, visible,
        noteY: (note) => noteYPosition(hitY, note.time - frame.chartTime, pxPerSec, scrollDir),
        trace: (x, y, nw, nh, lane) => (skinned ? skinned.outline(ctx, lane, x, y, nw, nh) : traceNotePath(ctx, this.noteStyle, this.character, x, y, nw, nh)),
      });
    }

    if (boardShown && this.settings.feel !== 'classic') this.drawPops(frame.now, laneW, noteH, hitY, scrollDir === 'upscroll', colors, calm || reducedMotion);
    this.swipeHitY = hitY;
    this.swipeColors = colors;
    if (boardShown) {
      this.swipeFx.draw(kit, w, h, hitY, this.centers, laneW, colors);
      const shove = this.swipeFx.shove(step);
      const much = SHAKE_SCALE[this.settings.shake];
      shove.x *= much;
      shove.y *= much;
      const move = shove.x || shove.y ? `translate(${shove.x.toFixed(1)}px, ${shove.y.toFixed(1)}px)` : '';
      if (move !== this.swipeMove) this.canvas.style.transform = this.swipeMove = move;
    }

    if (lifted > 0) ctx.translate(0, lifted);
    this.drawKind(TRAIL);
    this.drawKind(SPARK);
    this.drawKind(RING);
    if (skinned && lf) skinned.front(lf);
    ctx.globalAlpha = 1;
    ctx.restore(); // closes Z4–Z7 split-res scope
    ctx.restore(); // closes root render() save
  }

  /** A canvas the size of the stage's own, pixel for pixel. */
  private copy(sheet: HTMLCanvasElement): void {
    const { ctx } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sheet, 0, 0);
    ctx.restore();
  }

  /** The vignette over a backdrop that moves, with the look's own shade under it, painted again only when either changes. */
  private drawVeil(w: number, h: number, alpha: number, world: PlayLook | null, streak: number, playing: number): void {
    const { width, height } = this.canvas;
    const edge = Math.round(alpha * VIGNETTE_STEPS) / VIGNETTE_STEPS;
    const board = Math.round(playing * 32) / 32;
    const key = `${width}x${height}|${w}x${h}|${edge}${world ? `|${world.id}|${streak}|${board}` : ''}`;
    if (!this.veil || this.veilKey !== key) {
      const veil = (this.veil ??= document.createElement('canvas'));
      veil.width = width;
      veil.height = height;
      const g = veil.getContext('2d');
      if (!g) return;
      g.setTransform(this.ctx.getTransform());
      world?.shade?.(g, w, h, streak, board);
      g.globalAlpha = edge;
      g.drawImage(this.vignette, 0, 0, w, h);
      this.veilKey = key;
    }
    this.copy(this.veil);
  }

  /** Soft light along one edge of the stage. Painted once per plate, already darkened by the plate's own vignette. */
  private drawEdgeLight(edge: 'left' | 'right' | 'top', color: string, alpha: number, vignette: number): void {
    const { ctx, w, h } = this;
    const bw = edge === 'top' ? w : w * 0.22;
    const bh = edge === 'top' ? h * 0.16 : h;
    const x = edge === 'right' ? w - bw : 0;
    const key = `${edge}|${color}`;
    let sprite = this.edgeSprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      const px = this.canvas.width / w;
      const py = this.canvas.height / h;
      sprite.width = Math.ceil(bw * px);
      sprite.height = Math.ceil(bh * py);
      const g = sprite.getContext('2d');
      if (!g) return;
      g.setTransform(px, 0, 0, py, edge === 'right' ? sprite.width - this.canvas.width : 0, 0);
      const light = edge === 'top' ? g.createLinearGradient(0, 0, 0, bh) : g.createLinearGradient(edge === 'left' ? 0 : w, 0, edge === 'left' ? bw : x, 0);
      light.addColorStop(0, hexFade(color, 1));
      light.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = light;
      g.fillRect(0, 0, w, h);
      if (vignette > 0) {
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = vignette;
        g.drawImage(this.vignette, 0, 0, w, h);
      }
      this.edgeSprites.set(key, sprite);
    }
    // Pixel for pixel, against the edge it belongs to.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, edge === 'right' ? this.canvas.width - sprite.width : 0, 0);
    ctx.restore();
  }

  /** Four lane-colored beams and a wash in the dancer's color. They fade as the board drops in. */
  private drawMenuLights(w: number, h: number, beatPos: number, pulse: number, still: boolean, level: number, colors: readonly string[]): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const reach = h * 0.8;
    for (let i = 0; i < 4; i++) {
      const x = w * (0.14 + i * 0.24);
      const tip = x + Math.sin((still ? 0.1 : Math.sin((beatPos * Math.PI) / 8 + i * 1.3)) * 0.34) * reach;
      const beam = ctx.createLinearGradient(0, 0, 0, reach);
      beam.addColorStop(0, hexFade(colors[i] ?? '#ffffff', 0.4));
      beam.addColorStop(1, hexFade(colors[i] ?? '#ffffff', 0));
      ctx.globalAlpha = level * (0.55 + (still ? 0 : pulse) * 0.45);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x - 5, -4);
      ctx.lineTo(x + 5, -4);
      ctx.lineTo(tip + 46, reach);
      ctx.lineTo(tip - 46, reach);
      ctx.fill();
    }
    const wash = ctx.createLinearGradient(0, h * 0.22, 0, h * 0.82);
    wash.addColorStop(0, hexFade(this.menuWash, 0));
    wash.addColorStop(0.6, hexFade(this.menuWash, still ? 0.38 : 0.36 + pulse * 0.18));
    wash.addColorStop(1, hexFade(this.menuWash, 0));
    ctx.globalAlpha = level;
    ctx.fillStyle = wash;
    ctx.fillRect(0, h * 0.22, w, h * 0.6);
    ctx.restore();
  }

  private drawBeatGrid(
    w: number,
    h: number,
    margin: number,
    hitY: number,
    pxPerSec: number,
    chartTime: number,
    beat: number,
    firstBeatOffset: number,
    lookahead: number,
  ): void {
    const ctx = this.ctx;
    const halfBeat = beat * 0.5;
    if (halfBeat <= 0.05) return;
    const bright = this.settings.beatGrid === 'bright';
    const measureAlpha = bright ? 0.42 : 0.24;
    const subAlpha = bright ? 0.18 : 0.09;

    const minT = Math.max(firstBeatOffset, chartTime - 0.35);
    const maxT = chartTime + lookahead;
    const startIdx = Math.max(0, Math.floor((minT - firstBeatOffset) / halfBeat));
    const endIdx = Math.ceil((maxT - firstBeatOffset) / halfBeat);

    ctx.save();
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const t = firstBeatOffset + idx * halfBeat;
      const y = noteYPosition(hitY, t - chartTime, pxPerSec, this.settings.scrollDirection);
      if (y < 8 || y > h - 8) continue;
      const isMeasure = idx % 8 === 0;
      if (isMeasure) {
        ctx.setLineDash([]);
        ctx.globalAlpha = measureAlpha;
        ctx.strokeStyle = '#c8dcff';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(margin, y);
        ctx.lineTo(w - margin, y);
        ctx.stroke();

        const barNum = Math.floor(idx / 8) + 1;
        ctx.globalAlpha = measureAlpha * 0.85;
        ctx.fillStyle = '#c8dcff';
        ctx.font = '600 9px "Oxanium", monospace';
        ctx.fillText(`BAR ${barNum}`, margin + 6, y - 4);
      } else {
        ctx.setLineDash([5, 6]);
        ctx.globalAlpha = subAlpha;
        ctx.strokeStyle = '#b4c6ee';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(margin, y);
        ctx.lineTo(w - margin, y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  /** `tail` is where the hold ends. Kept simple on purpose: a few fills per hold, no blur. */
  private drawHold(cx: number, noteW: number, top: number, bottom: number, tail: number, color: string, on: boolean, lost: boolean, alpha: number, pulse: number, pixel: boolean): void {
    const ctx = this.ctx;
    const bw = noteW * (on ? 0.5 : 0.42);
    const snap = (v: number): number => (pixel ? Math.round(v / 2) * 2 : v);
    const x = snap(cx - bw / 2);
    ctx.save();
    ctx.globalAlpha = alpha * (lost ? 0.45 : 1);
    ctx.fillStyle = 'rgba(7, 6, 15, 0.72)';
    ctx.fillRect(x, top, bw, bottom - top);
    ctx.fillStyle = hexFade(color, on ? 0.5 + pulse * 0.2 : 0.3);
    ctx.fillRect(x, top, bw, bottom - top);
    if (on) {
      ctx.fillStyle = hexFade(color, 0.16);
      ctx.fillRect(x - noteW * 0.12, top, bw + noteW * 0.24, bottom - top);
    }
    ctx.fillStyle = color;
    ctx.fillRect(x, top, 2.4, bottom - top);
    ctx.fillRect(x + bw - 2.4, top, 2.4, bottom - top);
    if (!lost) {
      ctx.fillStyle = `rgba(255, 255, 255, ${on ? 0.9 : 0.45})`;
      ctx.fillRect(snap(cx - 1.5), top, 3, bottom - top);
    }
    // The end is a bar across the lane, so it reads as "let go here" and not as another note.
    const capW = noteW * 0.72;
    ctx.fillStyle = lost ? color : '#ffffff';
    ctx.fillRect(snap(cx - capW / 2), snap(tail - 2.5), capW, 5);
    ctx.restore();
  }

  private drawDoubleBridge(x1: number, x2: number, y: number, colorLeft: string, colorRight: string): void {
    const ctx = this.ctx;
    const midX = (x1 + x2) * 0.5;
    const calmFx = this.settings.calmBackground || this.settings.focusMode;
    ctx.save();
    const grad = ctx.createLinearGradient(x1, y, x2, y);
    grad.addColorStop(0, colorLeft);
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, colorRight);
    const arc = this.noteStyle === 'character' && this.character === 'sage';
    const traceBridge = () => {
      ctx.beginPath();
      ctx.moveTo(x1, y);
      if (arc) ctx.quadraticCurveTo(midX, y - 10, x2, y);
      else ctx.lineTo(x2, y);
    };

    ctx.lineCap = 'round';
    // GW2 additive neon plasma bloom under the bridge
    ctx.globalCompositeOperation = 'lighter';
    const bloom: Array<[number, number]> = calmFx ? [[9, 0.16]] : [[14, 0.10], [9, 0.18], [5.5, 0.26]];
    for (const [lw, a] of bloom) {
      ctx.globalAlpha = a;
      ctx.strokeStyle = grad;
      ctx.lineWidth = lw;
      traceBridge();
      ctx.stroke();
    }
    // Colored neon tube
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = grad;
    ctx.lineWidth = this.noteStyle === 'character' && this.character === 'ginger' ? 4.5 : 3.6;
    traceBridge();
    ctx.stroke();
    // Hot-white laser core
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    if (this.noteStyle === 'character' && this.character === 'ginger') ctx.setLineDash([8, 6]);
    traceBridge();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';

    // Per-character bridge motifs (kept, now lit with neon bloom)
    if (this.noteStyle === 'character') {
      if (this.character === 'neon') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#E040FB';
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(midX, y - 9);
        ctx.lineTo(midX + 9, y);
        ctx.lineTo(midX, y + 9);
        ctx.lineTo(midX - 9, y);
        ctx.closePath();
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#E040FB';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.moveTo(midX, y - 6);
        ctx.lineTo(midX + 6, y);
        ctx.lineTo(midX, y + 6);
        ctx.lineTo(midX - 6, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (this.character === 'cherry') {
        this.drawStar(midX, y, 7, 0.98);
      } else if (this.character === 'sage') {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(midX, y - 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawReceptorGlow(
    cx: number,
    cy: number,
    rw: number,
    rh: number,
    color: string,
    alpha: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    // GW2 receptor plasma bloom ring + hot-white core on press/hit
    const calmFx = this.settings.calmBackground || this.settings.focusMode;
    ctx.globalCompositeOperation = 'lighter';
    const rings: Array<[number, number]> = calmFx ? [[6, 0.22]] : [[12, 0.14], [7, 0.24], [3.5, 0.4]];
    for (const [lw, a] of rings) {
      ctx.globalAlpha = Math.min(0.9, alpha * a * 1.6);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      traceNotePath(ctx, this.noteStyle, this.character, cx - rw / 2 - 1, cy - rh / 2 - 1, rw + 2, rh + 2);
      ctx.stroke();
    }
    ctx.globalAlpha = Math.min(0.95, alpha * 0.9);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1.2;
    traceNotePath(ctx, this.noteStyle, this.character, cx - rw / 2, cy - rh / 2, rw, rh);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    if (this.noteStyle !== 'character') {
      ctx.restore();
      return;
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.95, alpha * 0.85);
    if (this.character === 'neon') {

      // Prism Cross-Flare
      ctx.strokeStyle = '#2EE9FF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.68, cy);
      ctx.lineTo(cx + rw * 0.68, cy);
      ctx.moveTo(cx, cy - rh * 0.62);
      ctx.lineTo(cx, cy + rh * 0.62);
      ctx.stroke();
    } else if (this.character === 'ginger') {
      // Kinetic Speed-Lines flanking receptor
      ctx.strokeStyle = '#ff9d3b';
      ctx.lineWidth = 2;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * (rw * 0.54), cy - 5);
        ctx.lineTo(cx + dir * (rw * 0.72), cy - 8);
        ctx.moveTo(cx + dir * (rw * 0.56), cy + 5);
        ctx.lineTo(cx + dir * (rw * 0.72), cy + 8);
        ctx.stroke();
      }
    } else if (this.character === 'cherry') {
      // Flashbulb Twinkle
      this.drawStar(cx - rw * 0.58, cy, 5.5, alpha);
      this.drawStar(cx + rw * 0.58, cy, 5.5, alpha);
    } else if ((this.character as string) === 'drifa') {
      // Drífa (staged): six-spoke frost mark instead of Sage's arc.
      drawFrostMark(ctx, cx, cy, Math.min(rw, rh) * 0.55);
    } else {
      // Sage: Capoeira Arc-Slash
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy + rh * 0.35, rw * 0.62, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDancer(
    w: number,
    h: number,
    beatPos: number,
    bpm: number,
    tier: VisualTier,
    now: number,
    colors: readonly [string, string, string, string],
    focusMode = false,
    calm = false,
    comboBroken = false,
    ghost: GhostRenderFrame | null = null,
    syncState: SyncGhostState | null = null,
    combo = 0,
  ): void {
    const rawPose = dancerPose(tier, now, this.breakUntil);
    const inBreak = Number.isFinite(this.breakUntil) && Number.isFinite(now) && now < this.breakUntil;
    const choreoState = this.choreo.update(rawPose, beatPos, bpm);
    const pose: VisualTier = inBreak ? 'dismal' : choreoState.tier;
    const elapsedBeats = inBreak ? Math.max(0, beatPos) : choreoState.elapsedBeats;
    this.poseShown = pose;
    this.lastBpm = bpm;
    sampleMotion(this.impulse, this.holdImpact ? this.impulse.at : now, this.motion);
    const tierIdx = sheetIndex(pose);
    const activeTier = this.ensureSoloFrameSet(this.character, this.outfit)[tierIdx];
    if (!activeTier || activeTier.length < 1) return;
    const frameCount = activeTier.length;
    this.lastFrameCount = frameCount;
    const cs = sampleChoreographyFrame(pose, elapsedBeats, frameCount, bpm, this.choreoSample);
    const phase = cs.phase01 * 12;
    this.stepShown = cs.frameA;
    const frameAlphaA = cs.alphaA;
    const frameAlphaB = cs.alphaB;
    const imgA = activeTier[cs.frameA];
    this.poseNow = imgA?.complete && imgA.naturalWidth > 1 ? imgA : null;
    const imgB = activeTier[cs.frameB];
    if (!imgA || !imgA.complete || imgA.naturalWidth < 2) return;

    // A selected duo takes priority over alternate outfits and plays its existing duo art.
    const duoPair = this.duoPairFor(this.character);
    // Solo Only: the duo controller never arms, so no partner, ribbons, phase ring or link-up tag.
    const duoAllowed = !this.duoDisabled && !this.stageAct?.solo && this.settings.duoMode !== 'solo' && canRunBakedDuo(duoPair, this.leadOutfitIn(duoPair), this.partnerOutfit);
    let duoSample: DuoSample | null = null;
    if (duoPair && duoAllowed) {
      const wantPreload = this.settings.duoMode === 'always' || tier === 'high' || tier === 'peak' || Boolean(syncState?.celebrating);
      if (wantPreload && !focusMode) {
        this.ensureDuoFrameSet(duoPair);
      }
      const readyCount = this.readyDuoFrames(duoPair);
      const prevState = this.lastDuoState;
      duoSample = this.duo.update({
        beatPos,
        bpm,
        now,
        tier,
        comboBroken,
        focusMode,
        duoShowcase: this.settings.duoMode === 'always',
        assetsReady: readyCount >= 16,
        syncTriggered: Boolean(syncState?.celebrating),
        combo,
        milestoneLinkUp: this.duoFlourish.reaches(combo),
      });
      this.lastDuoState = duoSample.state;
      if (prevState !== 'LOAD_IN' && duoSample.state === 'LOAD_IN') {
        this.onDuoLinkUp?.(duoPair);
      }
      if (prevState === 'LOAD_OUT' && duoSample.state === 'SOLO') {
        this.lastDuoExitBeat = beatPos;
      }
      this.lastDuoSample = duoSample;
    } else {
      this.duo.reset();
      this.lastDuoState = 'SOLO';
      this.lastDuoSample = null;
    }

    const box = writeDancerBox(w, h, this.dancerBox);
    if (this.spot) {
      const { foot: spotFoot, size: spotSize, mix } = this.spot;
      const ground = DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE;
      const footNow = box.y + box.size * ground;
      box.size += (spotSize - box.size) * mix;
      box.x = (w - box.size) / 2;
      box.y = footNow + (spotFoot - footNow) * mix - box.size * ground;
      this.behindDancer?.(this.ctx, box.x + box.size / 2, box.y + box.size * ground, box.size, mix);
    }
    const act = this.stageAct;
    if (act && act.spread > 0) {
      // Room for two: she steps left and a little back, feet on the same line.
      const size = box.size * (1 - 0.1 * act.spread);
      box.y += (box.size - size) * (DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE);
      box.x = w / 2 - size / 2 - w * 0.22 * act.spread;
      box.size = size;
    }
    const motion = this.motion;
    const ctx = this.ctx;
    const reducedMotion = Boolean(this.reducedMotionQuery?.matches);
    const idolOpacity = effectiveDancerOpacity(this.settings.dancerOpacity, focusMode);
    const cheerElapsed = this.cheerElapsed(now);
    const syncFlourish = Boolean(syncState?.celebrating) && !focusMode;
    const lift = this.cheer === 'jump' ? jumpLift(cheerElapsed) : syncFlourish ? Math.abs(Math.sin(beatPos * Math.PI)) * 10 : 0;
    const landing = this.cheer === 'jump' ? jumpSquash(cheerElapsed) : 0;
    const gBeat = grooveBeatPos(beatPos, bpm);
    // Staged low-tier bounce: hop + landing squash on the groove clock; Calm/Focus/reduced motion keep breath.
    const bounceOn = bounceActive(pose, { calm, reducedMotion });
    const bounce = sampleBounce(pose, gBeat, bounceOn, this.tierBounce);
    const bob = bounce.lift;
    const sway = breathSway(pose, gBeat);
    const pulse = breathPulse(pose, gBeat);
    const duoActive = Boolean(duoSample && duoSample.duoMix > 0.01);
    const massScale = duoActive ? 0.65 : 1;
    const hitSquash = (motion.squash + landing) * massScale;
    const scaleX = motionScaleX(hitSquash) * pulse;
    const scaleY = motionScaleY((motion.pop - landing * 0.65) * massScale) * pulse;
    // Landing squash q, mass-scaled (0.65 in Duo), added to hit squash under the 0.08 combined cap.
    const bounceQ = cappedBounceSquash(hitSquash, bounce.squash * massScale);
    const foot = DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE;
    // v15.1 §6.3: Solo & Duo base presence is true 1.0 (Focus Mode hides via idolOpacity = 0).
    const presence = focusMode ? 0 : 1.0;

    // Hybrid 2D Beat-Locked Stage Blocking with smooth ARMED convergence into Duo center (Spec §1.2–1.4)
    const blockingAmp = blockingAmplitudeForMode({
      focusMode,
      reducedMotion,
      calmBackground: calm,
    });
    const postExitRamp =
      beatPos >= this.lastDuoExitBeat && beatPos - this.lastDuoExitBeat < 1
        ? 1 - (beatPos - this.lastDuoExitBeat)
        : 0;
    const converge01 = duoSample && duoSample.armedProgress > 0 ? duoSample.armedProgress : postExitRamp;
    sampleBlocking(pose, phase, w, box.size, blockingAmp, this.blocking, converge01);

    const showGhostDancer = Boolean(ghost && this.settings.showGhost && !focusMode && !duoActive);
    const ghostBaseX = w * (syncFlourish ? 0.45 : 0.41);
    const centerBaseX = box.x + box.size / 2;
    const playerBaseX = showGhostDancer
      ? ghostBaseX + (centerBaseX - ghostBaseX) * (duoSample?.armedProgress ?? 0)
      : centerBaseX;
    const footX = playerBaseX + this.blocking.dx + motion.nudge * massScale + sway;
    const footY = box.y + box.size * foot + this.blocking.dy + motion.drop * massScale - bob - lift;

    const crew = !act && this.crew?.enabled && !focusMode ? this.crew : null;
    const scene: StageScene | null = act || crew || this.backWall
      ? { ctx, w, h, dpr: this.canvas.width / Math.max(1, w), beatPos, now, dt: this.frameDt, still: calm || reducedMotion, opacity: idolOpacity, footY: box.y + box.size * foot, size: box.size }
      : null;
    if (act && scene) act.behind(scene);
    if (scene) this.backWall?.(scene);
    if (crew && scene) {
      const partner = duoAllowed && duoPair ? duoPartnerFor(duoPair, this.character) : null;
      crew.update({ lead: this.character, partner, combo, beat: beatPos, now, dt: this.frameDt, still: scene.still, shown: 1 - (this.spot?.mix ?? 0) });
      crew.stage(scene, footX);
    } else this.crew?.rest();

    // Z2: Duo Transition VFX (Sleek & Subtle 210ms GW2 convergence ribbons + harmonic phase-ring)
    if (duoSample && !focusMode && (duoSample.ribbonProgress > 0.01 || duoSample.ringProgress > 0.01 || duoSample.exitTintAlpha > 0.01)) {
      this.drawDuoTransitionVfx(w, footY, box.size, duoSample, calm);
    }

    // Z2: Sync-Lock Resonance Arc & Holographic Ghost Dancer (§1.4, Part 6 Dancer Opacity)
    if (showGhostDancer && ghost) {
      const ghostFootX = w * (syncFlourish ? 0.55 : 0.59);
      // Stable floor: the ghost does not copy the player's hop, hit recoil or landing.
      const ghostFootY = box.y + box.size * foot - 4;
      if (syncState && (syncState.syncMeter >= 0.5 || syncState.celebrating || syncState.desyncFlash > 0.05)) {
        this.drawSyncResonanceVfx(footX, footY, ghostFootX, ghostFootY, box.size, syncState, beatPos, calm);
      }
      if (idolOpacity > 0.001) {
        this.drawGhostDancer(ghost, ghostFootX, ghostFootY, box.size * 0.92, beatPos, bpm, presence, syncFlourish, focusMode, idolOpacity);
      }
    }

    if (motion.glow > 0.04 && idolOpacity > 0.001) {
      const hitColor = colors[this.hitLane] ?? '#ffffff';
      ctx.beginPath();
      ctx.fillStyle = hitColor;
      ctx.globalAlpha = Math.min(0.16, motion.glow * 0.16) * idolOpacity;
      ctx.arc(footX, footY - box.size * 0.28, box.size * (0.18 + motion.glow * 0.04), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(0.4, motion.glow * 0.4) * idolOpacity;
      ctx.lineWidth = 2;
      ctx.strokeStyle = hitColor;
      ctx.stroke();
    }

    // Z2: Grounded contact shadow ellipse under solo dancer (Spec §1.2, skipped at 0% opacity)
    const soloMix = duoSample ? duoSample.soloMix : 1;
    if (idolOpacity > 0.001 && soloMix > 0.005 && this.blocking.shadowAlpha > 0.005 && lift < 6) {
      const shadowW = 0.42 * box.size * this.blocking.scale * 0.5;
      const shadowH = 0.07 * box.size * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = this.blocking.shadowAlpha * soloMix * idolOpacity;
      ctx.ellipse(footX, footY, shadowW, shadowH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Z3: Solo dancer (fades smoothly via equal-power soloMix during Duo handoff; skipped at 0% opacity)
    const drawnByAct = Boolean(act && scene && soloMix > 0.005 && idolOpacity > 0.001 && act.lead(scene, footX, presence * soloMix * idolOpacity));
    if (!drawnByAct)
    if (idolOpacity > 0.001 && soloMix > 0.005 && imgA) {
      const bScale = this.blocking.scale;
      ctx.save();
      ctx.translate(footX, footY);
      ctx.rotate(motion.lean);
      // Anchored at the feet (baseline y=488): scaleY shrinks, scaleX widens.
      ctx.scale(scaleX * bScale * (1 + bounceQ), scaleY * bScale * (1 - bounceQ));
      ctx.imageSmoothingEnabled = true;
      if (frameAlphaA > 0.004) {
        ctx.globalAlpha = presence * soloMix * frameAlphaA * idolOpacity;
        ctx.drawImage(imgA, -box.size / 2, -box.size * foot, box.size, box.size);
      }
      if (frameAlphaB > 0.004 && imgB && imgB.complete && imgB.naturalWidth >= 2) {
        ctx.globalAlpha = presence * soloMix * frameAlphaB * idolOpacity;
        ctx.drawImage(imgB, -box.size / 2, -box.size * foot, box.size, box.size);
      }
      ctx.restore();
    }

    // Z3: Matched-Entity 768x512 Duo Choreography Sheet (smooth HD behind Z4 glass; skipped at 0% opacity)
    // Tracked every frame so the streak is known even while the duo is not drawn.
    const duoOnStage = Boolean(duoSample && duoSample.duoMix >= 0.99) && idolOpacity > 0.001 && !calm && !focusMode;
    const flourish = this.duoFlourish.update(combo, now, duoOnStage);
    if (idolOpacity > 0.001 && duoPair && duoSample && duoSample.phase && duoSample.duoMix > 0.005) {
      const set = this.duoFrameSets.get(duoPair);
      if (set) {
        const list = duoSample.phase === 'in' ? set.in : duoSample.phase === 'loop' ? set.loop : set.out;
        const dImgA = list[duoSample.frameIdxA];
        const dImgB = list[duoSample.frameIdxB];
        if (dImgA && dImgA.complete && dImgA.naturalWidth >= 2) {
          const spec = DUO_PAIRS[duoPair];
          const lean = motion.lean * 0.65;
          const duoScaleY = scaleY * (1 - bounceQ);
          const { width: duoW, height: duoH, footY: duoFootY } = placeDuoArt(spec, box.size, w, footY, duoScaleY, lean);
          const duoFoot = spec.baselineY / spec.height;
          ctx.save();
          ctx.translate(w * 0.5 + motion.nudge * 0.5 + sway * 0.65, duoFootY);
          ctx.rotate(lean);
          ctx.scale(scaleX * (1 + bounceQ), duoScaleY);
          ctx.imageSmoothingEnabled = true;
          // Combo-50 flourish: under the dancers, in the same transform so the clearance holds through hops and lean.
          if (flourish !== null) {
            const readyList = list.filter((f) => f.complete && f.naturalWidth >= 2);
            const frames = readyList.length ? readyList : [dImgA];
            drawDuoHalo(ctx, this.duoHalo(frames, duoW, duoH, duoFoot, w, `${duoPair}:${duoSample.phase}`), flourish, !reducedMotion);
          }
          // Subtle 1-tap directional chromatic smear during non-calm LOAD_IN crossfade
          if (!calm && duoSample.smearAlpha > 0.01) {
            ctx.globalAlpha = presence * duoSample.smearAlpha * idolOpacity;
            ctx.drawImage(dImgA, -duoW / 2 - 6, -duoH * duoFoot, duoW, duoH);
          }
          if (duoSample.frameAlphaA > 0.004) {
            ctx.globalAlpha = presence * duoSample.duoMix * duoSample.frameAlphaA * idolOpacity;
            ctx.drawImage(dImgA, -duoW / 2, -duoH * duoFoot, duoW, duoH);
          }
          if (duoSample.frameAlphaB > 0.004 && dImgB && dImgB.complete && dImgB.naturalWidth >= 2) {
            ctx.globalAlpha = presence * duoSample.duoMix * duoSample.frameAlphaB * idolOpacity;
            ctx.drawImage(dImgB, -duoW / 2, -duoH * duoFoot, duoW, duoH);
          }
          ctx.restore();
        }
      }
    }

    this.drawCheer(footX, footY - box.size * foot + box.size * 0.23, box.size, cheerElapsed);
    ctx.globalAlpha = 1;
  }

  private readonly duoFlourish = new DuoFlourishTrigger();
  private readonly duoHalos = new Map<string, Halo>();

  /** Ring fit for the frames on screen, cached per pose and stage size. */
  private duoHalo(frames: HTMLImageElement[], width: number, height: number, foot: number, stageW: number, unionTag?: string): Halo {
    const key = `${unionTag ?? frames.map((f) => f.src).join('|')}@${Math.round(width)}x${Math.round(stageW)}`;
    let halo = this.duoHalos.get(key);
    if (!halo) {
      const raw: Point[] = [];
      for (const f of frames) {
        for (const [u, v] of imageHull(f)) raw.push([(u - 0.5) * width, (v - foot) * height]);
      }
      const points = convexHull(raw);
      halo = fitHalo(points, 4 - stageW / 2, stageW / 2 - 4);
      if (this.duoHalos.size >= 64) this.duoHalos.clear();
      this.duoHalos.set(key, halo);
    }
    return halo;
  }

  private drawDuoTransitionVfx(
    w: number,
    footY: number,
    size: number,
    duoSample: DuoSample,
    calm: boolean,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const cx = w * 0.5;
    if (duoSample.exitTintAlpha > 0.01) {
      ctx.globalAlpha = duoSample.exitTintAlpha;
      ctx.fillStyle = MISS_SLATE;
      ctx.beginPath();
      ctx.ellipse(cx, footY, size * 0.45, size * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!calm && duoSample.ribbonProgress > 0.01) {
      const p = duoSample.ribbonProgress;
      const prevOp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'lighter';
      const drawRibbon = (startX: number, color: string) => {
        const curX = startX + (cx - startX) * p;
        const ctrlY = footY - size * (0.28 + 0.12 * Math.sin(p * Math.PI));
        ctx.beginPath();
        ctx.moveTo(startX, footY - size * 0.08);
        ctx.quadraticCurveTo((startX + curX) * 0.5, ctrlY, curX, footY - size * 0.14);
        ctx.strokeStyle = color;
        ctx.lineWidth = 7;
        ctx.globalAlpha = 0.24 * (1 - Math.abs(p - 0.5));
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.45 * (1 - Math.abs(p - 0.5));
        ctx.stroke();
      };
      drawRibbon(cx - size * 0.34, '#b07cff');
      drawRibbon(cx + size * 0.34, '#ff8a2b');
      ctx.globalCompositeOperation = prevOp;
    }
    if (duoSample.ringProgress > 0.01 && duoSample.ringProgress < 0.99) {
      const r = size * (0.14 + duoSample.ringProgress * 0.28);
      const alpha = (calm ? 0.14 : 0.32) * (1 - duoSample.ringProgress);
      const grad = ctx.createLinearGradient(cx - r, footY, cx + r, footY);
      grad.addColorStop(0, '#b07cff');
      grad.addColorStop(1, '#ff8a2b');
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, footY, r, r * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSyncResonanceVfx(
    playerX: number,
    playerY: number,
    ghostX: number,
    ghostY: number,
    size: number,
    syncState: SyncGhostState,
    beatPos: number,
    calm: boolean,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const midX = (playerX + ghostX) * 0.5;
    const midY = Math.min(playerY, ghostY) - size * 0.08;
    if (syncState.desyncFlash > 0.05) {
      ctx.strokeStyle = MISS_SLATE;
      ctx.lineWidth = 2;
      ctx.globalAlpha = syncState.desyncFlash * 0.26;
      ctx.beginPath();
      ctx.moveTo(playerX, playerY);
      ctx.quadraticCurveTo(midX, midY, ghostX, ghostY);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const pulse = 0.7 + 0.3 * Math.sin(beatPos * Math.PI * 2);
    const alpha = syncState.celebrating ? (calm ? 0.16 : 0.30 * pulse) : (0.08 + syncState.syncMeter * 0.2) * pulse;
    const grad = ctx.createLinearGradient(playerX, playerY, ghostX, ghostY);
    grad.addColorStop(0, '#2EE9FF');
    grad.addColorStop(1, '#E040FB');
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = grad;
    ctx.lineWidth = syncState.celebrating ? 3 : 2;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(playerX, playerY);
    ctx.quadraticCurveTo(midX, midY, ghostX, ghostY);
    ctx.stroke();
    if (syncState.celebrating && !calm) {
      ctx.beginPath();
      ctx.ellipse(midX, playerY, size * 0.42, size * 0.09, 0, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.24 * pulse;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const t = ((beatPos * 0.5 + i / 6) % 1);
        const sx = midX + Math.sin(i * 2.4 + beatPos) * size * 0.28;
        const sy = playerY - t * size * 0.55;
        this.drawStar(sx, sy, 3.2, (1 - t) * 0.30);
      }
    }
    ctx.restore();
  }

  private drawGhostDancer(
    ghost: GhostRenderFrame,
    footX: number,
    footY: number,
    size: number,
    beatPos: number,
    bpm: number,
    playerPresence: number,
    syncFlourish: boolean,
    focusMode: boolean,
    idolOpacity = 1,
  ): void {
    const ghostTier: VisualTier = ghost.groove >= 85 ? 'peak' : ghost.groove >= 65 ? 'high' : ghost.groove >= 35 ? 'neutral' : 'dismal';
    const set = this.ensureFrameSet(ghost.characterId);
    // Same clock as the solo dancer: capped pose cadence, half-time on fast songs, and
    // beat-quantized tier changes (2-beat hold on the way down) so groove noise cannot flicker it.
    const state = this.ghostChoreo.update(syncFlourish ? 'peak' : ghostTier, beatPos, bpm);
    const tierFrames = set[sheetIndex(state.tier)];
    if (!tierFrames || tierFrames.length === 0) return;
    const img = tierFrames[sampleChoreographyFrame(state.tier, state.elapsedBeats, tierFrames.length, bpm, this.ghostSample).frameA];
    if (!img || !img.complete || img.naturalWidth < 2) return;

    if (!this.ghostScratch && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      this.ghostScratch = c;
    }
    const scratch = this.ghostScratch;
    const sctx = scratch?.getContext('2d');
    if (!scratch || !sctx) return;

    sctx.clearRect(0, 0, 256, 256);
    sctx.globalCompositeOperation = 'source-over';
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(img, 0, 0, 256, 256);
    sctx.globalCompositeOperation = 'source-atop';
    sctx.fillStyle = ghost.ahead ? 'rgba(46, 233, 255, 0.28)' : 'rgba(176, 124, 255, 0.28)';
    sctx.fillRect(0, 0, 256, 256);
    // Subtle 3px horizontal holographic scan-stripes
    sctx.fillStyle = 'rgba(7, 6, 15, 0.14)';
    for (let y = 0; y < 256; y += 6) {
      sctx.fillRect(0, y, 256, 3);
    }
    sctx.globalCompositeOperation = 'source-over';

    const foot = DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE;
    // v15.1 §6.3: Ghost keeps proportional translucency 0.55*u (0.75*u during Sync-Lock flourish).
    void ghostTier;
    void focusMode;
    void playerPresence;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = (syncFlourish ? 0.75 : 0.55) * idolOpacity;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(scratch, footX - size / 2, footY - size * foot, size, size);
    ctx.restore();
  }

  private drawBeatSyncedFloorEq(w: number, h: number, cycle: number, pulse: number, accent: string): void {
    const ctx = this.ctx;
    const bars = 16;
    const gap = 4;
    const bw = Math.max(4, (w - 24 - gap * (bars - 1)) / bars);
    const maxH = h * 0.16;
    ctx.save();
    ctx.fillStyle = accent;
    for (let i = 0; i < bars; i++) {
      const sym = Math.abs(i - (bars - 1) / 2) / (bars / 2);
      const wave = 0.25 + 0.75 * Math.abs(Math.sin(cycle * Math.PI * 2 + i * 0.55));
      const bh = maxH * (0.35 + (1 - sym * 0.55) * wave) * (0.45 + pulse * 0.55);
      ctx.globalAlpha = Math.min(0.16, 0.05 + pulse * 0.11);
      ctx.fillRect(12 + i * (bw + gap), h - bh, bw, bh);
    }
    ctx.restore();
  }

  private drawNeonPerspectiveGrid(w: number, h: number, beatPos: number): void {
    const ctx = this.ctx;
    ctx.save();
    const horizonY = h * 0.44;
    ctx.strokeStyle = '#3b2478';
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.18;
    const cx = w * 0.5;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * (w * 0.06), horizonY);
      ctx.lineTo(cx + i * (w * 0.22), h);
      ctx.stroke();
    }
    const scroll = beatPos % 1;
    for (let r = 0; r < 7; r++) {
      const t = (r + scroll) / 7;
      const y = horizonY + t * t * (h - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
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

  private drawWaves(
    w: number,
    h: number,
    cycle: number,
    look: TierLook,
    pulse: number,
    colors: readonly [string, string, string, string],
  ): void {
    const ctx = this.ctx;
    ctx.globalAlpha = (0.02 + look.color * 0.06) * look.pulse * (0.45 + pulse);
    ctx.lineWidth = 2;
    for (let band = 0; band < 3; band++) {
      ctx.strokeStyle = colors[band] ?? '#ffffff';
      ctx.beginPath();
      const y0 = h * (0.16 + band * 0.14);
      const amp = (4 + look.energy * 0.14) * (0.25 + pulse);
      for (let x = 0; x <= w; x += 14) {
        const y = y0 + Math.sin(x * 0.02 + cycle * Math.PI * 2 + band * 1.4) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawBars(
    w: number,
    cycle: number,
    look: TierLook,
    pulse: number,
    colors: readonly [string, string, string, string],
  ): void {
    const ctx = this.ctx;
    const count = 12;
    const gap = 6;
    const width = Math.max(4, (w - 24 - gap * (count - 1)) / count);
    ctx.globalAlpha = 0.06 + look.pulse * 0.22 * (0.4 + look.color * 0.6);
    for (let i = 0; i < count; i++) {
      const wave = 0.25 + 0.75 * Math.abs(Math.sin(cycle * Math.PI * 2 + i * 0.7));
      const height = (8 + wave * (10 + look.energy * 0.24)) * (0.35 + pulse * 0.65);
      ctx.fillStyle = colors[i % 4] ?? '#ffffff';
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
      if (spark.drag > 0) {
        const damp = Math.exp(-spark.drag * dt);
        spark.vx *= damp;
        spark.vy *= damp;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += spark.gravity * dt;
    }
  }

  /** Notes opening on the target, and Heavy's beams up the lanes. */
  private drawPops(now: number, laneW: number, noteH: number, hitY: number, up: boolean, colors: readonly string[], still: boolean): void {
    const { ctx } = this;
    const feel = this.settings.feel;
    const nw = laneW - 6;
    const nh = noteH - 2;
    for (let lane = 0; lane < 4; lane += 1) {
      const pop = this.pops[lane]!;
      const age = now - pop.at;
      if (pop.judgement === 'miss' || age < 0 || age >= Math.max(POP_MS[feel], BEAM_MS)) continue;
      const cx = this.centers[lane] ?? 0;
      const color = colors[lane] ?? '#ffffff';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (feel === 'heavy' && !still && age < BEAM_MS) {
        const reach = this.h * (pop.judgement === 'perfect' ? 0.55 : 0.3);
        const from = up ? hitY : hitY - reach;
        const beam = ctx.createLinearGradient(0, hitY, 0, up ? hitY + reach : hitY - reach);
        beam.addColorStop(0, color);
        beam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = (pop.judgement === 'perfect' ? 0.42 : 0.24) * (1 - age / BEAM_MS) ** 1.5;
        ctx.fillStyle = beam;
        ctx.fillRect(cx - nw / 2, from, nw, reach);
      }
      const shape = popShape(feel, pop, now, still);
      if (shape) {
        ctx.translate(cx, hitY);
        ctx.scale(shape.scale, shape.scale);
        // Looks that keep the game's own notes trace nothing, and a fill would then cover the board with whatever was drawn last.
        if (this.playLook?.board) this.playLook.outline(ctx, lane, -nw / 2, -nh / 2, nw, nh);
        else traceNotePath(ctx, this.noteStyle, this.character, -nw / 2, -nh / 2, nw, nh);
        if (shape.fill > 0.01) {
          ctx.globalAlpha = shape.fill * (feel === 'heavy' ? 0.75 : 0.5);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }
        ctx.globalAlpha = shape.alpha;
        ctx.lineWidth = pop.center ? 3.4 : 2.2;
        ctx.strokeStyle = color;
        ctx.stroke();
        if (pop.center) {
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          // A thin flare across the target, only for dead-center hits.
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-nw * 0.75, -0.8, nw * 1.5, 1.6);
        }
      }
      ctx.restore();
    }
  }

  private drawKind(kind: number): void {
    const ctx = this.ctx;
    const charStyle = this.noteStyle === 'character';
    const calmFx = this.settings.calmBackground || this.settings.focusMode;
    const bloom = calmFx ? 0.55 : 1;
    const prevOp = ctx.globalCompositeOperation;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < POOL; i++) {
      const spark = this.pool[i];
      if (!spark || spark.life <= 0 || spark.kind !== kind) continue;
      const alpha = Math.max(0, spark.life / spark.max);
      ctx.strokeStyle = spark.color;
      ctx.fillStyle = spark.color;

      if (spark.kind === SPARK || spark.kind === TRAIL) {
        if (this.boardSkin === 'retro-pixel') {
          // 16-Bit Pixel Cabinet: chunky 4x4 / 6x6 stepped square pixel confetti
          const pxSize = spark.perfect ? 6 : 4;
          const sx = Math.round(spark.x / 2) * 2;
          const sy = Math.round(spark.y / 2) * 2;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = spark.color;
          ctx.fillRect(sx - pxSize / 2, sy - pxSize / 2, pxSize, pxSize);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - pxSize / 2, sy - pxSize / 2, 2, 2);
          continue;
        }
        // GW2 radial neon vector streak shard: tail points back along velocity
        const speed = Math.hypot(spark.vx, spark.vy);
        const ux = speed > 0.01 ? spark.vx / speed : 0;
        const uy = speed > 0.01 ? spark.vy / speed : -1;
        const len = spark.kind === TRAIL ? shardTailLength(spark.vx, spark.vy, 0.05) * 1.3 : shardTailLength(spark.vx, spark.vy, 0.06);
        const tx = spark.x - ux * len;
        const ty = spark.y - uy * len;
        ctx.globalCompositeOperation = 'lighter';
        // Outer neon bloom streak
        ctx.globalAlpha = alpha * 0.32 * bloom;
        ctx.lineWidth = spark.size * 3.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();
        // Colored neon body
        ctx.globalAlpha = alpha * 0.9;
        ctx.lineWidth = spark.size * 1.25;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();
        // Crisp hot-white tip / core
        ctx.globalAlpha = Math.min(1, alpha * 1.1);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.9, spark.size * 0.5);
        ctx.beginPath();
        ctx.moveTo(spark.x - ux * len * 0.45, spark.y - uy * len * 0.45);
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();
        ctx.globalCompositeOperation = prevOp;
        continue;
      }

      ctx.globalAlpha = alpha;
      if (spark.kind === RING) {
        const grow = 1 - alpha;
        const r = spark.size + grow * 36;
        const missRing = spark.color === MISS_SLATE;
        if (!missRing) {
          // Additive neon bloom halo behind the hit ring / character motif
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha * 0.28 * bloom;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = alpha;
        }
        ctx.lineWidth = 2.6;
        if (charStyle && !missRing) {
          if (this.character === 'neon') {
            // EQ Ring + Prism Cross-Flare
            ctx.beginPath();
            ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(spark.x - r * 1.15, spark.y);
            ctx.lineTo(spark.x + r * 1.15, spark.y);
            ctx.moveTo(spark.x, spark.y - r * 1.15);
            ctx.lineTo(spark.x, spark.y + r * 1.15);
            ctx.stroke();
          } else if (this.character === 'ginger') {
            // Turbo Star-Burst (6-point sharp burst)
            ctx.beginPath();
            for (let p = 0; p < 12; p++) {
              const a = (Math.PI * 2 * p) / 12;
              const rad = p % 2 === 0 ? r * 1.15 : r * 0.42;
              const px = spark.x + Math.cos(a) * rad;
              const py = spark.y + Math.sin(a) * rad;
              if (p === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.lineWidth = 2.2;
            ctx.stroke();
          } else if (this.character === 'cherry') {
            // Flashbulb Star-Petal Glint
            this.drawStar(spark.x, spark.y, r * 0.9, alpha);
          } else if ((this.character as string) === 'drifa') {
            // Drífa (staged): Ice Shatter. Own branch so she never falls through to Sage's arc.
            drawIceShatter(ctx, spark.x, spark.y, r, alpha, { calm: this.settings.calmBackground || this.settings.focusMode });
          } else {
            // Sage: Capoeira Arc-Slash + Paw-Glint
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(spark.x, spark.y + 6, r * 0.95, Math.PI * 1.12, Math.PI * 1.88);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(spark.x, spark.y - r * 0.55, 3, 0, Math.PI * 2);
            ctx.fill();
          }
          // Hot-white core flash at the hit point
          ctx.globalAlpha = alpha * alpha * 0.9;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, 3 + alpha * 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
          ctx.stroke();
          if (!missRing) {
            ctx.globalAlpha = alpha * 0.9;
            ctx.lineWidth = 1.1;
            ctx.strokeStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(spark.x, spark.y, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.globalCompositeOperation = prevOp;
      } else if (spark.size >= 12) {
        const grow = 1 - alpha;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, spark.size + grow * 40, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.35 * bloom;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, spark.size * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = prevOp;
      }
    }
    ctx.restore();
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

/** v15.1.4: schedule the next Duo frame decode on the next animation frame (falls back to a macrotask). */
function scheduleDuoDecodeStep(fn: () => void): void {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => fn());
  else setTimeout(fn, 16);
}

/** Resolves when an image has loaded (and decoded) or failed. Never rejects. */
function imageSettled(img: HTMLImageElement): Promise<void> {
  // Duo frames get their src one per animation frame, so an image with no src yet is still pending.
  if (!img.getAttribute('src')) {
    return new Promise<void>((resolve) => {
      let polls = 0;
      const poll = () => {
        if (!img.getAttribute('src') && ++polls > 240) {
          resolve();
          return;
        }
        if (!img.getAttribute('src')) {
          setTimeout(poll, 50);
          return;
        }
        imageSettled(img).then(resolve, resolve);
      };
      setTimeout(poll, 50);
    });
  }
  if (img.complete) {
    if (img.naturalWidth >= 2 && typeof img.decode === 'function') return img.decode().then(() => undefined, () => undefined);
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const done = () => resolve();
    img.addEventListener('load', () => {
      if (typeof img.decode === 'function') img.decode().then(done, done);
      else done();
    }, { once: true });
    img.addEventListener('error', done, { once: true });
  });
}
