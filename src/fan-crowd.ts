import type { CharacterId } from './characters';
import { DUO_AUTO_MIN_COMBO, type DuoPairId } from './v14';
import type { VisualTier } from './visual';

/**
 * Fan-item crowd (glow sticks plus each character's items; duo play adds a pair mix at a 50 streak).
 * The Blender loops are 48 frames over 4 beats, packed into static atlases by
 * scripts/build-crowd-atlases.py because WebKit cannot step an animated WebP.
 * Until the atlases load, the procedural crowd in crowd.ts stands in.
 */
export type FanCrowdSize = 'desktop' | 'phone';
export type FanCrowdTier = Exclude<VisualTier, 'dismal'>;

export const FAN_CROWD_CHARACTERS: readonly CharacterId[] = ['neon', 'ginger', 'cherry', 'sage', 'cadence', 'drifa'];
export const FAN_CROWD_TIERS: readonly FanCrowdTier[] = ['neutral', 'high', 'peak'];
export const FAN_CROWD_FRAMES = 48;
export const FAN_CROWD_COLS = 6;
export const FAN_CROWD_FADE_MS = 500;
/** Duo mix overlays exist at these levels only. */
export const FAN_CROWD_DUO_TIERS: readonly FanCrowdTier[] = ['high', 'peak'];

interface Rect { x: number; y: number; w: number; h: number }

/** Source frame size and the cropped band each atlas cell holds. */
export const FAN_CROWD_LAYOUT: Record<FanCrowdSize, { w: number; h: number; crop: Record<FanCrowdTier, Rect> }> = {
  desktop: {
    w: 664,
    h: 583,
    crop: {
      neutral: { x: 82, y: 328, w: 336, h: 152 },
      high: { x: 0, y: 328, w: 664, h: 152 },
      peak: { x: 0, y: 300, w: 664, h: 186 },
    },
  },
  phone: {
    w: 748,
    h: 1282,
    crop: {
      neutral: { x: 80, y: 782, w: 406, h: 230 },
      high: { x: 0, y: 786, w: 748, h: 226 },
      peak: { x: 0, y: 742, w: 748, h: 282 },
    },
  },
};

/** Tall stages use the phone render; everything else uses the desktop render. */
export function fanCrowdSize(w: number, h: number): FanCrowdSize {
  return w / Math.max(1, h) < 0.8 ? 'phone' : 'desktop';
}

export function fanCrowdFrame(beatPos: number): number {
  if (!Number.isFinite(beatPos)) return 0;
  return Math.floor((((beatPos % 4) + 4) % 4) * 12) % FAN_CROWD_FRAMES;
}

export function fanCrowdAsset(character: CharacterId, size: FanCrowdSize, tier: FanCrowdTier): string {
  return `crowd/${character}-${size}-${tier}.webp`;
}

export function fanCrowdDuoAsset(pair: DuoPairId, size: FanCrowdSize, tier: FanCrowdTier): string {
  return `crowd/duo-${pair}-${size}-${tier}.webp`;
}

/**
 * The pair's mix plays only while the duo is in play on a streak of 50 or more. Before that,
 * after a break, and at neutral (no neutral mix exists) the crowd keeps the lead's own items.
 */
export function fanCrowdWantsMix(combo: number, duoInPlay: boolean, tier: FanCrowdTier | null): boolean {
  return duoInPlay && combo >= DUO_AUTO_MIN_COMBO && tier !== null && FAN_CROWD_DUO_TIERS.includes(tier);
}

interface Atlas { img: HTMLImageElement; ready: boolean }
type Layer = { atlas: Atlas; tier: FanCrowdTier } | null;

export class FanCrowd {
  private key = '';
  private atlases = new Map<FanCrowdTier, Atlas>();
  private duoKey = '';
  private duoAtlases = new Map<FanCrowdTier, Atlas>();
  private current: Layer = null;
  private previous: Layer = null;
  private fadeStart = -Infinity;

  constructor(private readonly resolve: (src: string) => string) {}

  /**
   * Starts loading the three atlases for one character and stage shape, releasing
   * the previous set. Returns true once all three can be drawn.
   */
  prepare(character: CharacterId, size: FanCrowdSize): boolean {
    const key = `${character}-${size}`;
    if (key !== this.key) {
      this.key = key;
      this.current = this.previous = null;
      this.fadeStart = -Infinity;
      this.atlases = this.load(FAN_CROWD_TIERS, (tier) => fanCrowdAsset(character, size, tier));
    }
    return this.atlases.size === FAN_CROWD_TIERS.length && [...this.atlases.values()].every((a) => a.ready);
  }

  /** Starts loading a pair's mix atlases; null releases them. */
  prepareDuo(pair: DuoPairId | null, size: FanCrowdSize): void {
    const key = pair ? `${pair}-${size}` : '';
    if (key === this.duoKey) return;
    this.duoKey = key;
    this.duoAtlases = pair ? this.load(FAN_CROWD_DUO_TIERS, (tier) => fanCrowdDuoAsset(pair, size, tier)) : new Map();
  }

  /**
   * Draws the loop for `tier` (null = empty venue), crossfading over tier and mix changes.
   * `mix` asks for the pair's mix; the lead's own loop holds until that atlas is ready.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    beatPos: number,
    tier: FanCrowdTier | null,
    size: FanCrowdSize,
    now: number,
    mix = false,
  ): void {
    const duo = mix && tier ? this.duoAtlases.get(tier) : undefined;
    const atlas = duo?.ready ? duo : tier ? this.atlases.get(tier) : undefined;
    const next: Layer = tier && atlas ? { atlas, tier } : null;
    if (next?.atlas !== this.current?.atlas) {
      this.previous = this.current;
      this.current = next;
      this.fadeStart = now;
    }
    const a = Math.max(0, Math.min(1, (now - this.fadeStart) / FAN_CROWD_FADE_MS));
    const frame = fanCrowdFrame(beatPos);
    this.put(ctx, w, h, frame, size, this.previous, 1 - a);
    this.put(ctx, w, h, frame, size, this.current, a);
  }

  private load(tiers: readonly FanCrowdTier[], asset: (tier: FanCrowdTier) => string): Map<FanCrowdTier, Atlas> {
    const set = new Map<FanCrowdTier, Atlas>();
    if (typeof Image === 'undefined') return set;
    for (const tier of tiers) {
      const atlas: Atlas = { img: new Image(), ready: false };
      atlas.img.decoding = 'async';
      atlas.img.onload = () => {
        const done = () => { atlas.ready = true; };
        if (atlas.img.decode) atlas.img.decode().then(done, done);
        else done();
      };
      atlas.img.src = this.resolve(asset(tier));
      set.set(tier, atlas);
    }
    return set;
  }

  private put(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: number,
    size: FanCrowdSize,
    layer: Layer,
    alpha: number,
  ): void {
    if (!layer?.atlas.ready || alpha <= 0) return;
    const { atlas } = layer;
    const layout = FAN_CROWD_LAYOUT[size];
    const c = layout.crop[layer.tier];
    const sx = w / layout.w;
    const sy = h / layout.h;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      atlas.img,
      (frame % FAN_CROWD_COLS) * c.w,
      Math.floor(frame / FAN_CROWD_COLS) * c.h,
      c.w,
      c.h,
      c.x * sx,
      c.y * sy,
      c.w * sx,
      c.h * sy,
    );
    ctx.restore();
  }
}
