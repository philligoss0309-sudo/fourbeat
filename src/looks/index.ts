/**
 * Alternate looks for the playing screen. 'stage' is the game's own look and has no code here.
 * A look draws its own lanes, notes, targets and hit effects; timing, speed and the dancer never change.
 */
import type { LanePaletteId } from '../rules/settings';
import type { JudgementName } from '../rules/types';
import { streakStep } from './song';
import { ChromeLook, FlipLook } from './shiny';
import { GridLook } from './grid';
import { DiscLook, PlayerLook } from './scenes';
import type { Moment, Tones } from './worlds';

export type LookId = 'stage' | 'grid' | 'disc' | 'player' | 'flip' | 'chrome';
export type Lanes = readonly [string, string, string, string];

export const LOOKS: Record<LookId, { name: string; about: string; lanes: Lanes | null }> = {
  stage: { name: 'Stage', about: 'Fourbeat’s own look, with notes shaped for each dancer.', lanes: null },
  grid: { name: 'Vector grid', about: 'The board is a grid that bends with every note and hit. Each lane has its own shape.', lanes: ['#22f0ff', '#ff3bd0', '#ffe23a', '#4dff7c'] },
  disc: { name: 'Disc', about: 'A silver disc spins behind the dancer. Your streak burns a bright ring outward.', lanes: null },
  player: { name: 'PC player', about: 'A skinned media player on a busy desktop, with a visualizer that grows with your streak.', lanes: null },
  flip: { name: 'Candy phone', about: 'A see-through pink phone with candy keys. A streak lights the circuits inside.', lanes: ['#5cc8ff', '#ff6fae', '#ffcf3f', '#7be07a'] },
  chrome: { name: 'Chrome video', about: 'A music video in a tunnel of light, with silver frames and glossy notes. Climb to number 1.', lanes: ['#5ad7ff', '#ff5fb4', '#ffe14d', '#9dff6e'] },
};

export function normalizeLook(id: unknown): LookId {
  return typeof id === 'string' && Object.hasOwn(LOOKS, id) ? (id as LookId) : 'stage';
}

/** A look brings its own lane colors, unless the player picked another palette than the usual one. */
export function lookLanes(look: LookId, palette: LanePaletteId, usual: Lanes): Lanes {
  return (palette === 'deconflicted' && LOOKS[look].lanes) || usual;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface LookFrame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
  dt: number;
  beat: number;
  /** 1 on the beat, falling to 0. */
  pulse: number;
  /** Calm Background, Focus Mode or reduced motion. */
  still: boolean;
  /** Colors of the dancer whose stage this is. */
  tones: Tones;
  combo: number;
  /** Seconds since the last miss. */
  miss: number;
}

/** Runs a look's own clock and hands its world one moment. */
export class LookClock {
  private t = 0;

  read(f: LookFrame): Moment {
    if (!f.still) this.t += f.dt;
    return { t: this.t, dt: f.dt, beat: f.beat, pulse: f.pulse, still: f.still, step: streakStep(f.combo), combo: f.combo, miss: f.miss };
  }
}

export interface LookNote {
  lane: number;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  /** A missed note on its way out. */
  gone: boolean;
  double: boolean;
  /** Beat-Snap accent color, when that option is on. */
  accent: string | null;
}

export interface LookTarget extends LookNote {
  /** 0 to 1: how recently the lane was hit. */
  glow: number;
  pressed: boolean;
  miss: number;
}

export interface PlayLook {
  readonly id: LookId;
  /** False when the lanes, notes and targets stay the game's own. */
  readonly board: boolean;
  /** Its hit effects replace the usual shards instead of joining them. */
  readonly ownSparks: boolean;
  /**
   * A look that hides the painted stage has both of these. They hardly ever change, so the renderer paints each
   * once and copies it: `floor` goes under the backdrop (false when the backdrop needs none), `shade` over it.
   */
  floor?(g: CanvasRenderingContext2D, w: number, h: number, tones: Tones): boolean;
  shade?(g: CanvasRenderingContext2D, w: number, h: number, step: number, playing: number): void;
  /** Behind the crowd and dancer, over the painted stage or the look's own floor. `playing` is 0 while the stage is the menu. */
  backdrop(f: LookFrame, playing: number): void;
  lane(f: LookFrame, lane: number, x: number, y: number, w: number, h: number, color: string, glow: number): void;
  note(f: LookFrame, n: LookNote): void;
  /** The outline of a note whose box starts at x, y. */
  outline(ctx: CanvasRenderingContext2D, lane: number, x: number, y: number, w: number, h: number): void;
  target(f: LookFrame, t: LookTarget): void;
  hit(lane: number, x: number, y: number, color: string, judgement: JudgementName, still: boolean): void;
  /** Hit effects, over everything on the board. */
  front(f: LookFrame): void;
  sideBack(ctx: CanvasRenderingContext2D, view: { w: number; h: number }, stage: Rect): void;
  sideFront(ctx: CanvasRenderingContext2D, view: { w: number; h: number }, stage: Rect): void;
  clear(): void;
  /** What a miss does to the picture behind the notes. Called right after the dancer is drawn. */
  damage?(f: LookFrame): void;
}

export function createLook(id: LookId): PlayLook | null {
  if (id === 'grid') return new GridLook();
  if (id === 'disc') return new DiscLook();
  if (id === 'player') return new PlayerLook();
  if (id === 'flip') return new FlipLook();
  return id === 'chrome' ? new ChromeLook() : null;
}
