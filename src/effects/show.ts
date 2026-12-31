/**
 * Everything loud that happens during a song in versus and Tour. One thing at a time: news waits its turn and is
 * dropped once it is old. Big shapes go on the stage's back wall, behind the dancers and lanes. Panels stay beside
 * the lanes, or in the band above them on a phone.
 */
import './effects.css';
import type { BarkName } from '../sound/barks';
import type { CharacterId, OutfitId } from '../dancers/characters';
import type { StageScene } from '../stage/render';
import type { FoeId } from '../tour/fight';
import { ArtShelf } from './art';
import type { Box } from './paint';
import type { PipCast, PipChannel } from './pip';
import type { EffectSound } from './sounds';
import { TourFx } from './static-paint';

export interface EffectHost {
  calm(): boolean;
  /** Focus mode: nothing extra on screen. */
  focus(): boolean;
  sound(name: EffectSound, side?: 0 | 1): void;
  duck(to: number, hold: number): void;
  say(line: BarkName | null): void;
  /** A dancer's name as Static says it. */
  broken(id: CharacterId): void;
  /** The picture-in-picture window beside or above the lanes. Null takes Static's warning down. */
  window(channel: PipChannel, cast: PipCast | null, delay?: number): void;
}

interface Cut {
  side: 0 | 1;
  who: CharacterId;
  word: string;
  small?: string;
  outfit?: OutfitId;
  board?: number;
}
interface Call {
  word: string;
  color: string;
  board?: number;
}
interface Items {
  cut: Cut;
  call: Call;
  sweep: { side: 0 | 1; color: string };
  foe: { name: FoeId; trick: string };
  pop: { who: CharacterId; foe: FoeId };
  quote: { who: CharacterId; bad: boolean; text: string };
}
type Kind = keyof Items;
type Live<K extends Kind> = Items[K] & { at: number; len: number };

/** The last count before the end, or the groove running out. */
export interface Fuse {
  left: number;
  color: string;
  u: number;
  /** Big number on the back wall. */
  n?: number;
}

const STALE_MS = 2600;
/** Gutters narrower than this use the band above the lanes, as on a phone. */
const GUTTER = 170;

export class EffectShow {
  readonly art = new ArtShelf();
  readonly fx = new TourFx(this.art);
  /** Lowest a panel may reach on each side, where the rivals' panels start. */
  floors: readonly [number | null, number | null] = [null, null];
  fuse: Fuse | null = null;
  /** For the talking neon figure. */
  beat = 0;
  private readonly layer = document.createElement('canvas');
  private boards: () => readonly DOMRect[] = () => [];
  private live: { [K in Kind]?: Live<K> } = {};
  private queue: { at: number; len: number; keep: boolean; go: () => void }[] = [];
  private busy = 0;
  private painted = false;
  private open = false;
  private thin = false;

  constructor(readonly host: EffectHost) {
    this.layer.className = 'fx-layer';
    this.layer.hidden = true;
    this.layer.setAttribute('aria-hidden', 'true');
  }

  get running(): boolean {
    return this.open;
  }

  /** Something of ours is where the picture-in-picture window goes: right of the lanes, or the row above them on a phone. */
  get taken(): boolean {
    if (!this.open) return false;
    const cut = this.on('cut');
    return Boolean(this.on('foe') || this.on('quote') || (cut && (cut.side || this.thin)) || (this.thin && (this.on('pop') || this.on('call'))));
  }

  start(mount: HTMLElement, boards: () => readonly DOMRect[]): void {
    this.reset();
    this.boards = boards;
    this.open = true;
    mount.append(this.layer);
  }

  end(): void {
    this.reset();
    this.open = false;
    this.layer.hidden = true;
    this.layer.width = this.layer.height = 0;
    this.layer.remove();
    this.painted = false;
  }

  /** While the game is paused. The next tick brings it back. */
  hide(): void {
    this.layer.hidden = true;
  }

  private reset(): void {
    this.live = {};
    this.queue = [];
    this.busy = 0;
    this.fuse = null;
    this.floors = [null, null];
  }

  /** Wait for a turn of `len` seconds. `keep` stays in line however long it takes. */
  line(len: number, go: () => void, keep = false): void {
    if (this.open) this.queue.push({ at: performance.now(), len, keep, go });
  }

  dropQueue(): void {
    this.queue = [];
  }

  show<K extends Kind>(kind: K, len: number, item: Items[K]): void {
    this.live[kind] = { ...item, at: performance.now(), len } as (typeof this.live)[K];
  }

  private on<K extends Kind>(kind: K): (Live<K> & { u: number }) | null {
    const item = this.live[kind] as Live<K> | undefined;
    if (!item) return null;
    const u = (performance.now() - item.at) / 1000;
    if (u < item.len) return Object.assign({ u }, item);
    delete this.live[kind];
    return null;
  }

  call(word: string, color: string, options: { voice?: BarkName | null; board?: number; len?: number; keep?: boolean } = {}): void {
    const len = options.len ?? 1.1;
    this.line(len + 0.05, () => {
      this.show('call', len, { word, color, board: options.board });
      this.host.sound('call');
      if (options.voice) {
        this.host.duck(0.6, 1.4);
        this.host.say(options.voice);
      }
    }, options.keep);
  }

  streak(cut: Cut, count: number): void {
    const big = count >= 100;
    this.line(0.95, () => {
      this.show('cut', big ? 0.85 : 0.72, cut);
      this.host.sound(big ? 'bigCut' : 'cut', cut.side);
      this.host.duck(0.7, 0.2);
    });
  }

  /** The Slam has a sound of its own already, and its picture has to land with it or not at all. */
  slam(cut: Cut): void {
    if (!this.open || performance.now() < this.busy || this.queue.length) return;
    this.busy = performance.now() + 900;
    this.show('cut', 0.85, cut);
  }

  /** Once per frame while the song plays. */
  tick(now: number): void {
    if (!this.open) return;
    this.queue = this.queue.filter((q) => q.keep || now - q.at < STALE_MS);
    if (this.queue.length && now >= this.busy) {
      const next = this.queue.shift()!;
      this.busy = now + next.len * 1000;
      next.go();
    }
    this.paintLayer();
  }

  /** On the back wall of board `index`, behind the dancer, the lanes and the notes. */
  wall(scene: StageScene, index = 0): void {
    if (!this.open || this.host.focus()) return;
    const cut = this.on('cut');
    const call = this.on('call');
    const sweep = this.on('sweep');
    const foe = this.on('foe');
    const pop = this.on('pop');
    const { fuse } = this;
    if (!cut && !call && !sweep && !foe && !pop && !fuse?.n) return;
    const { fx } = this;
    fx.calm = this.host.calm();
    const { ctx, w, h } = scene;
    const board: Box = { x: 0, y: 0, w, h };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    if (sweep) {
      const rect = this.boards()[index];
      if (rect?.width) {
        const k = w / rect.width;
        ctx.save();
        ctx.scale(k, k);
        ctx.translate(-rect.left, -rect.top);
        fx.sweep(ctx, { x: rect.left, y: rect.top, w: rect.width, h: rect.height }, window.innerWidth, sweep.side, sweep.color, sweep.u, sweep.len);
        ctx.restore();
      }
    }
    if (cut && (cut.board ?? index) === index) {
      fx.streak(ctx, board, cut.who, cut.u, cut.len, cut.side, 0.22, 0.6);
      // Side by side on one screen there is no room beside the lanes, so the number goes on the wall.
      if (cut.board !== undefined) fx.wall(ctx, board, cut.word, '#ffffff', cut.u, cut.len);
    } else if (pop) fx.streak(ctx, board, pop.who, pop.u, pop.len, 0, 0.3, 0.7);
    else if (foe) fx.streak(ctx, board, 'static', foe.u, foe.len, 1, 0.22, 0.7);
    else if (fuse?.n) fx.count(ctx, board, fuse.n, fuse.u, fuse.color);
    else if (call && (call.board ?? index) === index) fx.wall(ctx, board, call.word, call.color, call.u, call.len);
    ctx.restore();
  }

  private paintLayer(): void {
    const { layer, fx, fuse } = this;
    const sweep = this.on('sweep');
    const cut = this.on('cut');
    const call = this.on('call');
    const foe = this.on('foe');
    const pop = this.on('pop');
    const quote = this.on('quote');
    const quiet = this.host.focus() || !(sweep || cut || call || foe || pop || quote || fuse);
    if (quiet && !this.painted) return;
    layer.hidden = quiet;
    this.painted = !quiet;
    if (quiet) return;
    const g = layer.getContext('2d');
    const boards = this.boards();
    const first = boards[0];
    if (!g || !first?.width) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(w > 960 ? 1.5 : 2, window.devicePixelRatio || 1);
    if (layer.width !== Math.round(w * dpr) || layer.height !== Math.round(h * dpr)) {
      layer.width = Math.round(w * dpr);
      layer.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    fx.calm = this.host.calm();
    if (sweep) {
      // Never over the lanes: there it is on the back wall.
      g.save();
      g.beginPath();
      g.rect(0, 0, w, h);
      for (const b of boards) g.rect(b.left, b.top, b.width, b.height);
      g.clip('evenodd');
      g.globalAlpha = 0.7;
      fx.sweep(g, { x: 0, y: 0, w, h }, w, sweep.side, sweep.color, sweep.u, sweep.len);
      g.restore();
    }
    if (fuse) for (const b of boards) fx.fuse(g, { x: b.left, y: b.top, w: b.width, h: b.height }, fuse.left, fuse.color, fuse.u);
    if (boards.length > 1) return;
    const leftRoom = first.left - 12;
    const rightRoom = w - first.right - 12;
    const thin = (this.thin = Math.min(leftRoom, rightRoom) < GUTTER);
    // Phones: the row above the lanes. The status bar keeps its place on top.
    const band: Box = { x: 0, y: Math.max(2, first.top - 104), w, h: Math.min(98, first.top - 8) };
    const beside = (side: 0 | 1, top: number, tall: number): Box => {
      const y = h * top;
      const floor = this.floors[side];
      return { x: side ? first.right + 12 : 0, y, w: side ? rightRoom : leftRoom, h: Math.max(110, Math.min(h * tall, (floor ?? h) - y - 14)) };
    };
    if (thin && band.h < 34) return;
    if (quote) fx.quote(g, thin ? band : { ...beside(1, 0.1, 0.24), h: Math.min(190, h * 0.24) }, quote.who, quote.bad, quote.text, quote.u, quote.len, this.beat);
    if (foe) fx.arrive(g, thin ? band : beside(1, 0.08, 0.38), foe.name, foe.trick, foe.u, foe.len, thin);
    if (pop) fx.pop(g, thin ? band : beside(0, 0.08, 0.36), pop.who, pop.foe, pop.u, { len: pop.len, thin });
    else if (cut) {
      const r = thin ? (cut.side ? { ...band, x: w * 0.42, w: w * 0.58 } : band) : beside(cut.side, 0.08, 0.36);
      fx.cutin(g, r, cut.who, cut.u, { ...cut, thin });
    } else if (call && !foe && !quote && thin) fx.plate(g, { x: 14, y: band.y + band.h * 0.2, w: w - 28, h: band.h * 0.6 }, call.word, call.color, call.u, call.len);
  }
}
