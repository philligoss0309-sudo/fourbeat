import type { CharacterId } from '../dancers/characters';
import { DUO_AUTO_MIN_COMBO, type DuoPairId } from '../versions/v14';
import type { VisualTier } from '../rules/visual';
import { unpackOffThread } from './off-thread';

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
/** Flash rim: thin upward offset of the frame's alpha, in CSS px. */
export const FAN_CROWD_RIM_CSS_PX = 2;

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

/**
 * Flash rim strength on the fan-item crowd: the old silhouette rim formula and cap (0.72),
 * including its density scaling, so neutral stays weaker than high and peak.
 */
export function fanCrowdRimAlpha(pulse: number, lookPulse: number, fireworks: number, flashBoost: number, density: number): number {
  if (!(density > 0.01)) return 0;
  const a = Math.min(
    0.72,
    (0.025 + pulse * lookPulse * 0.065 + fireworks * 0.045 + flashBoost * 0.055) * (0.45 + density * 0.55),
  );
  return a > 0.015 ? a : 0;
}

/**
 * Local-review rim strength (UI & VFX RIM_STRENGTH.md): multiply the old-formula rim alpha by the
 * tier that is showing, then cap at 0.72. Same for solo and duo, desktop and phone.
 */
export const FAN_CROWD_RIM_GAIN: Record<FanCrowdTier, number> = { neutral: 8, high: 5, peak: 3.5 };

export function fanCrowdRimAlphaForTier(alpha: number, tier: FanCrowdTier | null): number {
  if (!tier || !(alpha > 0)) return 0;
  return Math.min(0.72, alpha * FAN_CROWD_RIM_GAIN[tier]);
}

/** Streak at which the pair's mix is unpacked, well before it can show at DUO_AUTO_MIN_COMBO. */
export const FAN_CROWD_MIX_AHEAD = 20;
/** A loop nobody needs is let go after this long, so a groove that swings back and forth reloads nothing. */
export const FAN_CROWD_SPARE_MS = 6000;

/**
 * The loops worth holding unpacked right now. All five of a duo run are 160 MB on a phone, so the lead keeps
 * the level on screen and the ones a step away (groove never skips a level), and just the first once the mix is up.
 */
export function fanCrowdWanted(tier: FanCrowdTier | null, combo: number, duo: boolean, mixShown: boolean): { lead: readonly FanCrowdTier[]; mix: readonly FanCrowdTier[] } {
  const now = tier ?? 'neutral';
  if (!duo || combo < FAN_CROWD_MIX_AHEAD) return { lead: FAN_CROWD_TIERS.filter((t) => t === now || t === 'high' || now === 'high'), mix: [] };
  return {
    lead: mixShown ? [now] : FAN_CROWD_TIERS.filter((t) => t === now || t !== 'neutral'),
    mix: [now === 'peak' ? 'peak' : 'high'],
  };
}

/** Runtime motion and flash for the fan-item crowd (UI & VFX spec, crowd milestone jump and flash). */
export interface FanCrowdFx {
  /** Milestone crowd jump, canvas px (negative = up). Shared by both crossfade layers and the rim. */
  jumpY: number;
  /** Flash rim alpha, from fanCrowdRimAlpha. 0 draws no rim. */
  rimAlpha: number;
  /** Current flash accent color (#rrggbb). */
  rimColor: string;
  /** Thin upward rim offset, canvas px. */
  rimOffsetPx: number;
}

interface Atlas {
  /**
   * An ImageBitmap (decoded off the main thread) where the browser supports it, else an image
   * element. Null until loaded, and again once released.
   */
  img: ImageBitmap | HTMLImageElement | null;
  /**
   * The atlas cut into its 48 frames, after which the sheet itself is freed. Drawing from the whole
   * sheet (up to 40 MB decoded) made Chrome flush the stage canvas on the main thread every frame.
   */
  cells: ImageBitmap[] | null;
  readonly tier: FanCrowdTier;
  readonly src: string;
  /** The file as downloaded, about 2 MB, so unpacking it again needs no network. */
  file: Promise<Blob> | null;
  /** Unpacked, or being unpacked. */
  open: boolean;
  /** Goes up with every open and shut: work begun under an older number discards what it gets. */
  turn: number;
  /** When it was last wanted. */
  wantedAt: number;
  /** Gone for good: another dancer, pair or stage shape took over. */
  released: boolean;
  ready: boolean;
  /** Load or decode failed: the atlas never becomes ready and waiters stop waiting for it. */
  failed: boolean;
  /** Drawn once offscreen, so its GPU texture upload happened before play. */
  warmed: boolean;
  settled: Promise<void>;
}
type Layer = { atlas: Atlas; tier: FanCrowdTier } | null;

export class FanCrowd {
  /** Set until the first tap: the menu then uses the drawn figures instead of loading the atlases. */
  held = false;
  /** Another screen has taken over, so nothing stays unpacked. */
  private resting = false;
  private key = '';
  private size: FanCrowdSize = 'phone';
  /** Every level of this lead was ready once. After that a missing one is only waiting to be unpacked again. */
  private complete = false;
  private atlases = new Map<FanCrowdTier, Atlas>();
  private duoKey = '';
  private duoAtlases = new Map<FanCrowdTier, Atlas>();
  private current: Layer = null;
  private previous: Layer = null;
  private fadeStart = -Infinity;
  /** Released atlases that may still be fading out on screen; closed once they are not. */
  private retired: Atlas[] = [];
  private rimShape: HTMLCanvasElement | null = null;
  private rimCacheKey = '';
  private rimLastAtlas: Atlas | null = null;

  /**
   * Session preload: loads (and decodes) the lead's three tier atlases for this stage shape and,
   * when a duo can appear, that pair's high and peak mix. The renderer keeps that mix resident.
   */
  preload(character: CharacterId, size: FanCrowdSize, duoPair: DuoPairId | null): void {
    this.prepare(character, size);
    if (duoPair) this.prepareDuo(duoPair, size);
    else this.prepareDuo(null, size);
  }

  /** Resolves once every preloaded atlas is decoded or failed, or after timeoutMs. Never rejects. */
  whenSettled(timeoutMs: number): Promise<void> {
    const all = [...this.atlases.values(), ...this.duoAtlases.values()].map((a) => a.settled);
    return settleWithin(all, timeoutMs);
  }

  /**
   * Draws every decoded atlas once into a tiny offscreen canvas, and runs the flash-rim pass once,
   * so the first visible crowd draw or rim does not upload a large texture mid-song.
   */
  warm(size: FanCrowdSize): number {
    if (typeof document === 'undefined') return 0;
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    let warmed = 0;
    for (const set of [this.atlases, this.duoAtlases]) {
      for (const [tier, atlas] of set) {
        if (!atlas.ready || atlas.warmed) continue;
        try {
          ctx.globalAlpha = 0.01;
          if (atlas.cells) for (const cell of atlas.cells) ctx.drawImage(cell, 0, 0, 4, 4);
          else if (atlas.img) ctx.drawImage(atlas.img, 0, 0, atlas.img.width, atlas.img.height, 0, 0, 4, 4);
          // Rim pass: builds the rim scratch canvases and uploads through the same path the flash uses.
          const layout = FAN_CROWD_LAYOUT[size];
          this.rim(ctx, layout.w, layout.h, 0, size, { atlas, tier }, 0.5, {
            jumpY: 0,
            rimAlpha: 0.5,
            rimColor: '#ffffff',
            rimOffsetPx: FAN_CROWD_RIM_CSS_PX,
          });
          atlas.warmed = true;
          warmed += 1;
        } catch {
          /* a failed warm only means the first draw uploads as before */
        }
      }
    }
    canvas.width = 1;
    canvas.height = 1;
    return warmed;
  }

  constructor(private readonly resolve: (src: string) => string) {}

  /**
   * Starts loading the three atlases for one character and stage shape, releasing
   * the previous set. Returns true once all three can be drawn.
   */
  prepare(character: CharacterId, size: FanCrowdSize): boolean {
    if (this.held) return false;
    const key = `${character}-${size}`;
    if (key !== this.key) {
      this.key = key;
      this.size = size;
      this.complete = false;
      this.current = this.previous = null;
      this.fadeStart = -Infinity;
      this.retire(this.atlases);
      this.atlases = this.load(FAN_CROWD_TIERS, (tier) => fanCrowdAsset(character, size, tier));
      if (!this.resting) for (const atlas of this.atlases.values()) this.unpack(atlas);
    }
    if (!this.complete) this.complete = this.atlases.size === FAN_CROWD_TIERS.length && [...this.atlases.values()].every((a) => a.ready);
    return this.complete;
  }

  /** Starts downloading a pair's mix atlases; null releases them. `keep` unpacks them when a streak gets near. */
  prepareDuo(pair: DuoPairId | null, size: FanCrowdSize): void {
    if (this.held) return;
    const key = pair ? `${pair}-${size}` : '';
    if (key === this.duoKey) return;
    this.duoKey = key;
    this.retire(this.duoAtlases);
    this.duoAtlases = pair ? this.load(FAN_CROWD_DUO_TIERS, (tier) => fanCrowdDuoAsset(pair, size, tier)) : new Map();
  }

  /** Lets go of every unpacked loop while another screen covers this stage, and unpacks the lead's again before it returns. */
  rest(on: boolean): void {
    if (on === this.resting) return;
    this.resting = on;
    if (on) {
      this.current = this.previous = null;
      this.sweep();
      for (const set of [this.atlases, this.duoAtlases]) for (const atlas of set.values()) if (atlas.file) shut(atlas);
    } else for (const atlas of this.atlases.values()) if (!atlas.open && !atlas.failed) this.unpack(atlas);
  }

  /** Lets go of everything for good. */
  dispose(): void {
    this.held = true;
    this.current = this.previous = null;
    this.retire(this.atlases);
    this.retire(this.duoAtlases);
    this.atlases = new Map();
    this.duoAtlases = new Map();
    this.key = this.duoKey = '';
    this.complete = false;
  }

  /** Once per frame before `draw`: unpacks what the moment needs and lets go of what it doesn't. */
  keep(tier: FanCrowdTier | null, combo: number, now: number): void {
    if (this.held || !this.complete) return;
    const shown = this.current?.atlas;
    const mixShown = Boolean(shown && this.previous === null && [...this.duoAtlases.values()].includes(shown));
    const want = fanCrowdWanted(tier, combo, this.duoAtlases.size > 0, mixShown);
    for (const [set, tiers] of [[this.atlases, want.lead], [this.duoAtlases, want.mix]] as const) {
      for (const atlas of set.values()) {
        if (tiers.includes(atlas.tier)) {
          atlas.wantedAt = now;
          if (!atlas.open && !atlas.failed) this.unpack(atlas);
        } else if (atlas.cells && now - atlas.wantedAt > FAN_CROWD_SPARE_MS && atlas !== shown && atlas !== this.previous?.atlas) shut(atlas);
      }
    }
  }

  /**
   * Draws the loop for `tier` (null = empty venue), crossfading over tier and mix changes.
   * `mix` asks for the pair's mix; the lead's own loop holds until that atlas is ready.
   * `fx` applies the milestone jump to every fan-item layer and lays the flash rim on them.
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
    fx?: FanCrowdFx,
  ): void {
    const duo = mix && tier ? this.duoAtlases.get(tier) : undefined;
    const lead = tier ? this.atlases.get(tier) : undefined;
    const atlas = duo?.ready ? duo : lead;
    // A level that is still being unpacked leaves the last one up for a moment, and fades in once it is there.
    const next: Layer = !tier || !atlas ? null : atlas.ready ? { atlas, tier } : this.current?.atlas.ready ? this.current : null;
    if (next?.atlas !== this.current?.atlas) {
      this.previous = this.current;
      this.current = next;
      this.fadeStart = now;
    }
    const a = Math.max(0, Math.min(1, (now - this.fadeStart) / FAN_CROWD_FADE_MS));
    const frame = fanCrowdFrame(beatPos);
    const jumpY = fx && Number.isFinite(fx.jumpY) ? fx.jumpY : 0;
    const jumping = jumpY !== 0;
    if (jumping) {
      ctx.save();
      ctx.translate(0, jumpY);
    }
    this.put(ctx, w, h, frame, size, this.previous, 1 - a);
    this.put(ctx, w, h, frame, size, this.current, a);
    if (fx && fx.rimAlpha > 0) {
      this.rim(ctx, w, h, frame, size, this.previous, (1 - a) * fx.rimAlpha, fx);
      this.rim(ctx, w, h, frame, size, this.current, a * fx.rimAlpha, fx);
    }
    if (jumping) ctx.restore();
    if (a >= 1) {
      this.previous = null;
      if (this.retired.length) this.sweep();
    }
  }

  private retire(set: Map<FanCrowdTier, Atlas>): void {
    this.retired.push(...set.values());
    this.sweep();
  }

  /** Frees released atlases that are no longer part of the crossfade. */
  private sweep(): void {
    this.retired = this.retired.filter((atlas) => {
      if (this.current?.atlas === atlas || this.previous?.atlas === atlas) return true;
      atlas.released = true;
      atlas.file = null;
      shut(atlas);
      return false;
    });
  }

  private load(tiers: readonly FanCrowdTier[], asset: (tier: FanCrowdTier) => string): Map<FanCrowdTier, Atlas> {
    const set = new Map<FanCrowdTier, Atlas>();
    if (typeof Image === 'undefined') return set;
    for (const tier of tiers) {
      const src = this.resolve(asset(tier));
      set.set(tier, {
        tier, src, file: download(src), open: false, turn: 0, wantedAt: 0, img: null, cells: null,
        released: false, ready: false, failed: false, warmed: false, settled: Promise.resolve(),
      });
    }
    return set;
  }

  private unpack(atlas: Atlas): void {
    atlas.open = true;
    const turn = ++atlas.turn;
    const dropped = (): boolean => atlas.turn !== turn;
    const crop = FAN_CROWD_LAYOUT[this.size].crop[atlas.tier];
    // An image element's decode() does not cover canvas draws: the first drawImage decoded these
    // large atlases again on the main thread (a visible pause at song start). A bitmap made from
    // the file's bytes is decoded once, in a worker because Safari would do it on the main thread.
    atlas.settled = loadCells(atlas.file, crop, dropped)
      .then((got) => {
        if (!got) return;
        if (dropped()) return got.forEach((bitmap) => bitmap.close());
        if (got.length > 1) atlas.cells = got;
        else atlas.img = got[0]!;
        atlas.ready = true;
      })
      .catch(() => loadElement(atlas, atlas.src));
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
    const layout = FAN_CROWD_LAYOUT[size];
    const c = layout.crop[layer.tier];
    const sx = w / layout.w;
    const sy = h / layout.h;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawCell(ctx, layer.atlas, c, frame, c.x * sx, c.y * sy, c.w * sx, c.h * sy);
    ctx.restore();
  }

  /**
   * Flash rim: the frame's own alpha, tinted in the flash color, shifted up by a thin offset,
   * with the unshifted alpha cut out, so only the upper edges of heads, shoulders, raised arms,
   * glow sticks and held items light up. Clipped to the crowd band and drawn additively.
   */
  private rim(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    frame: number,
    size: FanCrowdSize,
    layer: Layer,
    alpha: number,
    fx: FanCrowdFx,
  ): void {
    if (!layer?.atlas.ready || alpha <= 0.002 || typeof document === 'undefined') return;
    const layout = FAN_CROWD_LAYOUT[size];
    const c = layout.crop[layer.tier];
    const t = ctx.getTransform();
    const px = Math.max(1, Math.hypot(t.a, t.b));
    const py = Math.max(1, Math.hypot(t.c, t.d));
    const dw = Math.max(1, Math.ceil((c.w * w / layout.w) * px));
    const dh = Math.max(1, Math.ceil((c.h * h / layout.h) * py));
    const shape = (this.rimShape ||= document.createElement('canvas'));
    if (shape.width !== dw || shape.height !== dh) {
      shape.width = dw;
      shape.height = dh;
      this.rimCacheKey = '';
    }
    const off = Math.max(1, Math.round(fx.rimOffsetPx * py));
    const cacheKey = `${layer.tier}|${frame}|${fx.rimColor}|${dw}x${dh}|${off}`;
    if (this.rimCacheKey !== cacheKey || this.rimLastAtlas !== layer.atlas) {
      const sctx = shape.getContext('2d');
      if (!sctx) return;
      // Tinted copy of this frame shifted up, then cut interior directly with destination-out (no rimMask canvas!)
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-over';
      sctx.globalAlpha = 1;
      sctx.clearRect(0, 0, dw, dh);
      drawCell(sctx, layer.atlas, c, frame, 0, -off, dw, dh);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = fx.rimColor;
      sctx.fillRect(0, 0, dw, dh);
      sctx.globalCompositeOperation = 'destination-out';
      drawCell(sctx, layer.atlas, c, frame, 0, 0, dw, dh);
      sctx.globalCompositeOperation = 'source-over';
      this.rimCacheKey = cacheKey;
      this.rimLastAtlas = layer.atlas;
    }

    const sx = w / layout.w;
    const sy = h / layout.h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x * sx, c.y * sy, c.w * sx, c.h * sy);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    // On whole pixels: stretching the shape by part of a pixel would cost more than the rest of the rim.
    const at = ctx.getTransform();
    if (at.b === 0 && at.c === 0) {
      ctx.setTransform(1, 0, 0, 1, Math.round(at.a * c.x * sx + at.e), Math.round(at.d * c.y * sy + at.f));
      ctx.drawImage(shape, 0, 0);
    } else ctx.drawImage(shape, c.x * sx, c.y * sy, c.w * sx, c.h * sy);
    ctx.restore();
  }
}

/** Frees the unpacked frames. The downloaded file stays, unless the atlas was released. */
function shut(atlas: Atlas): void {
  atlas.turn += 1;
  atlas.open = atlas.ready = atlas.warmed = false;
  if (atlas.img && 'close' in atlas.img) atlas.img.close();
  if (atlas.cells) for (const cell of atlas.cells) cell.close();
  atlas.img = atlas.cells = null;
}

function drawCell(
  ctx: CanvasRenderingContext2D, atlas: Atlas, c: Rect, frame: number, x: number, y: number, w: number, h: number,
): void {
  const cell = atlas.cells?.[frame];
  if (cell) ctx.drawImage(cell, x, y, w, h);
  else if (atlas.img) {
    ctx.drawImage(atlas.img, (frame % FAN_CROWD_COLS) * c.w, Math.floor(frame / FAN_CROWD_COLS) * c.h, c.w, c.h, x, y, w, h);
  }
}

/** One bitmap per frame, a row at a time so the copies never bunch up in one tick. Null keeps the whole sheet. */
async function cutFrames(sheet: ImageBitmap, c: Rect): Promise<ImageBitmap[] | null> {
  const cells: ImageBitmap[] = [];
  try {
    for (let row = 0; row * FAN_CROWD_COLS < FAN_CROWD_FRAMES; row++) {
      const cuts = Array.from({ length: FAN_CROWD_COLS }, (_, col) =>
        createImageBitmap(sheet, col * c.w, row * c.h, c.w, c.h));
      cells.push(...(await Promise.all(cuts)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return cells;
  } catch {
    for (const cell of cells) cell.close();
    return null;
  }
}

let sheetQueue: Promise<unknown> = Promise.resolve();

/** Null where bitmaps are not supported: an image element loads the atlas instead. */
function download(src: string): Promise<Blob> | null {
  if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return null;
  const file = fetch(src).then((response) => {
    if (!response.ok) throw new Error(`atlas ${response.status}`);
    return response.blob();
  });
  file.catch(() => undefined); // `unpack` handles a failure, whenever it gets there
  return file;
}

/**
 * One bitmap per frame, or just the whole sheet where cutting fails. Null when it was dropped before its turn.
 * Rejects where unsupported or on any failure. Files download side by side, but only one sheet is unpacked at a time:
 * a phone used to hold all five (up to 40 MB each) at once, on top of the frames cut from them.
 */
function loadCells(file: Promise<Blob> | null, crop: Rect, dropped: () => boolean): Promise<ImageBitmap[] | null> {
  if (!file) return Promise.reject(new Error('no bitmap decode'));
  return file.then((blob) => {
    const turn = sheetQueue.then(async () => {
      if (dropped()) return null;
      const cuts = Array.from({ length: FAN_CROWD_FRAMES }, (_, i) =>
        ({ x: (i % FAN_CROWD_COLS) * crop.w, y: Math.floor(i / FAN_CROWD_COLS) * crop.h, w: crop.w, h: crop.h }));
      const away = await unpackOffThread(blob, cuts);
      if (away) return away;
      const sheet = await createImageBitmap(blob);
      const cells = await cutFrames(sheet, crop);
      if (!cells) return [sheet];
      sheet.close();
      return cells;
    });
    sheetQueue = turn.catch(() => undefined);
    return turn;
  });
}

/** Fallback load through an image element. Resolves once ready or failed; never rejects. */
function loadElement(atlas: Atlas, src: string): Promise<void> {
  if (atlas.released) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      if (!atlas.released) {
        atlas.img = img;
        atlas.ready = true;
      }
      resolve();
    };
    img.onload = () => {
      if (img.decode) img.decode().then(done, done);
      else done();
    };
    img.onerror = () => { atlas.failed = true; resolve(); };
    img.src = src;
  });
}

/** Resolves when all settle, or after timeoutMs, whichever is first. */
export function settleWithin(all: Promise<unknown>[], timeoutMs: number): Promise<void> {
  const joined = Promise.all(all.map((p) => p.catch(() => undefined))).then(() => undefined);
  if (!(timeoutMs > 0) || typeof setTimeout === 'undefined') return joined;
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    void joined.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
