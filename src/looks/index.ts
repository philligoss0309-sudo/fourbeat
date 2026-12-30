/**
 * Alternate looks for the playing screen. 'stage' is the game's own look and has no code here.
 * A look draws its own lanes, notes, targets and hit effects; timing, speed and the dancer never change.
 */
import type { LanePaletteId } from '../settings';
import type { JudgementName } from '../types';
import { ChromeLook, FlipLook } from './shiny';
import { GridLook } from './grid';

export type LookId = 'stage' | 'grid' | 'chrome' | 'flip';
export type Lanes = readonly [string, string, string, string];

export const LOOKS: Record<LookId, { name: string; about: string; lanes: Lanes | null }> = {
  stage: { name: 'Stage', about: 'Fourbeat’s own look, with notes shaped for each dancer.', lanes: null },
  grid: { name: 'Vector grid', about: 'The board is a grid that bends with every note and hit. Each lane has its own shape.', lanes: ['#22f0ff', '#ff3bd0', '#ffe23a', '#4dff7c'] },
  chrome: { name: 'Chrome', about: 'Silver frames, glossy notes, black lanes and star stickers.', lanes: ['#5ad7ff', '#ff5fb4', '#ffe14d', '#9dff6e'] },
  flip: { name: 'Flip phone', about: 'A pink shell, candy keys and a green screen, with the show on live cam.', lanes: ['#5cc8ff', '#ff6fae', '#ffcf3f', '#7be07a'] },
};

export function normalizeLook(id: unknown): LookId {
  return id === 'grid' || id === 'chrome' || id === 'flip' ? id : 'stage';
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
  /** Gutters are shown as framed windows this far from their edges; null draws them edge to edge. */
  readonly window: number | null;
  /** Its hit effects replace the usual shards instead of joining them. */
  readonly ownSparks: boolean;
  /** Behind the crowd and dancer, over the painted stage. `playing` is 0 while the stage is the menu. */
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
}

export function createLook(id: LookId): PlayLook | null {
  return id === 'grid' ? new GridLook() : id === 'chrome' ? new ChromeLook() : id === 'flip' ? new FlipLook() : null;
}
