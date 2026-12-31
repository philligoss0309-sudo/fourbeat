import './backdrop.css';
import { isCharacterId, type CharacterId } from '../dancers/characters';
import { showLayer } from './layer';
import { drawBeside } from '../looks/worlds';
import { panelCorner } from '../looks/kits';
import { drawBezel, drawFrame, type FrameKind, type FrameSpec, type Pulse } from '../menu/menu-frames';
import type { LookId } from '../looks';
import type { NoteStyle } from '../rules/settings';
import { SideLights, BARS } from './side-lights';
import { MENU_COLORS } from '../menu/menu-colors';

/**
 * The menu's stage around the other screens: moving grid and level bars at the sides, the dancer's
 * metal border around the page, and her button frames behind any element that asks for one with
 * `data-frame`. It is one canvas, placed just under whichever screen is open.
 *
 *   data-frame="play | tour | song | cast | small"   the kind of frame
 *   data-who="cherry"    whose frame, otherwise the screen's dancer
 *   data-tint="#ffe56b"  its color, otherwise hers
 *   data-bust            draw her portrait inside
 *
 * A box that holds framed buttons is marked `data-panel`, so its dark ground is painted here too,
 * under the frames.
 */
export interface Scene {
  root: HTMLElement;
  /** Whose lights and metal. Versus has one dancer for each side. */
  who: CharacterId;
  other?: CharacterId;
  /** The element the border goes around, and that clips the frames when it scrolls. */
  board: HTMLElement | null;
  /** Her venue behind everything. */
  venue?: CharacterId;
  /** 0 to 1: Static tearing at the sides. */
  torn?: number;
  /** Leave everything behind visible, for a song that is still on stage. */
  see?: boolean;
  /** The screen's own page is a see-through overlay, so the lights go inside it, behind its card. */
  inside?: boolean;
  /** No room is kept clear for a page: the lights cross the whole screen, dimmer. */
  wide?: boolean;
  /** How dark the page behind the words is, 0 to 1. */
  shade?: number;
}

export interface BackdropDeps {
  levels(count: number): Float32Array | null;
  beat(): number;
  style(): NoteStyle;
  look(): LookId;
  lanes(): readonly string[];
  still(): boolean;
  bust(id: CharacterId): string;
  venue(id: CharacterId): string;
}

/** Slower than this on average and the backdrop draws every other frame. */
const SLOW_MS = 22;

export class Backdrop {
  private readonly canvas = document.createElement('canvas');
  private readonly g = this.canvas.getContext('2d')!;
  private readonly lights = new SideLights();
  private readonly busts = new Map<CharacterId, HTMLImageElement>();
  private readonly popAt = new WeakMap<Element, number>();
  private root: HTMLElement | null = null;
  private venue = '';
  private bar = -1;
  private pace = 16;
  private tick = 0;
  private pending = 0;

  constructor(private readonly deps: BackdropDeps) {
    this.canvas.className = 'stage-lights';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.addEventListener('click', (event) => {
      if (!this.root) return;
      const el = (event.target as Element | null)?.closest?.('button');
      if (!el || !this.root.contains(el)) return;
      const now = performance.now();
      this.popAt.set(el, now);
      const r = el.getBoundingClientRect();
      if (!this.deps.still()) this.lights.shock(r.left + r.width / 2, r.top + r.height / 2, 1.3, now);
    }, { capture: true });
  }

  private leave(): void {
    if (!this.root) return;
    delete this.root.dataset.lit;
    this.root = null;
    this.canvas.remove();
    this.canvas.width = this.canvas.height = 0;
  }

  private enter(scene: Scene): void {
    if (this.root !== scene.root) {
      this.leave();
      this.root = scene.root;
      if (scene.inside) scene.root.prepend(this.canvas);
      else scene.root.before(this.canvas);
      scene.root.dataset.lit = '1';
      this.canvas.style.zIndex = scene.inside ? '-1' : getComputedStyle(scene.root).zIndex;
      if (!this.deps.still()) this.lights.shock(window.innerWidth / 2, window.innerHeight / 2, 2.4, performance.now());
    }
    const venue = scene.see ? 'none' : scene.venue ? `linear-gradient(180deg, #07060f40, #07060fa6 80%), url("${this.deps.venue(scene.venue)}")` : 'linear-gradient(#0b0718, #07060f)';
    if (venue !== this.venue) this.canvas.style.backgroundImage = this.venue = venue;
  }

  private bust(id: CharacterId): HTMLImageElement {
    let img = this.busts.get(id);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = this.deps.bust(id);
      this.busts.set(id, img);
    }
    return img;
  }

  frame(now: number, dt: number, scene: Scene | null): void {
    if (!scene) {
      this.leave();
      return;
    }
    this.enter(scene);
    this.pending += dt;
    this.pace += (dt * 1000 - this.pace) * 0.04;
    this.tick += 1;
    if (this.pace > SLOW_MS && this.tick % 2 && this.canvas.width) return;
    const since = Math.min(0.1, this.pending);
    this.pending = 0;

    const { g, canvas } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    showLayer(canvas, true);
    const still = this.deps.still();
    const beat = Math.max(0, this.deps.beat());
    this.lights.step(since, still ? null : this.deps.levels(BARS), beat, still);
    this.lights.settle(now);
    if (Math.floor(beat / 4) !== this.bar) {
      this.bar = Math.floor(beat / 4);
      if (!still) this.lights.shock(W / 2, H / 2, 0.8, now);
    }
    const pulse: Pulse = { beat, kick: still ? 0 : Math.exp(-(beat % 1) * 5), levels: this.lights.levels, still, dpr, style: this.deps.style(), look: this.deps.look() };

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    const box = scene.board?.getBoundingClientRect() ?? new DOMRect(0, 0, W, H);
    const { who } = scene;
    const other = scene.other ?? who;
    const [c1, c2] = MENU_COLORS[who];
    const [o1, o2] = scene.other ? MENU_COLORS[other] : [c2, c1];
    const torn = still ? 0 : (scene.torn ?? 0);
    const beside = !scene.wide && box.left >= 34;
    // A card shorter than the screen floats on the lights. A full page has them beside it.
    const full = beside && box.height > H * 0.94;
    if (scene.wide || beside) {
      const fade = full ? 1 : scene.wide || scene.see ? 0.55 : 0.9;
      const left = full ? box.left - 8 : W / 2;
      const right = full ? box.right + 8 : W / 2;
      this.lights.drawSide(g, { x: 0, w: left, H, right: false, c1, c2, fade, torn }, pulse, now);
      this.lights.drawSide(g, { x: right, w: W - right, H, right: true, c1: o1, c2: o2, fade, torn }, pulse, now);
    } else if (!scene.see) {
      // A phone has no sides, so a look's own surroundings stand behind the page, dark enough to read over.
      g.globalAlpha = 0.8;
      if (drawBeside(g, pulse.look, 0, W, c1, c2, beat, still)) {
        g.globalAlpha = 0.58;
        g.fillStyle = '#07060f';
        g.fillRect(0, 0, W, H);
      }
      g.globalAlpha = 1;
      // No room at the sides of a phone: the bars stand along the bottom, as on its menu.
      g.globalCompositeOperation = 'lighter';
      this.lights.drawBars(g, 0, W, H, H * 0.13, c1, o1, 0.24, false);
      g.globalCompositeOperation = 'source-over';
    }
    if (beside && scene.board) {
      g.globalAlpha = scene.shade ?? 0.72;
      g.fillStyle = '#07060f';
      g.beginPath();
      g.roundRect(box.left, box.top, box.width, box.height, panelCorner(pulse.look));
      g.fill();
      g.globalAlpha = 1;
      const top = Math.max(9, box.top - 6);
      drawBezel(g, box.left - 6, top, box.width + 12, Math.min(H - 9, box.bottom + 6) - top, who, c1, o1, pulse);
    }
    this.frames(scene, box, pulse, now);
  }

  private frames(scene: Scene, box: DOMRect, pulse: Pulse, now: number): void {
    const { g } = this;
    const lanes = this.deps.lanes();
    g.save();
    g.beginPath();
    g.rect(0, box.top, window.innerWidth, box.height);
    g.clip();
    g.fillStyle = '#0b0818';
    g.globalAlpha = 0.9;
    for (const el of scene.root.querySelectorAll<HTMLElement>('[data-panel]')) {
      // On a desktop the border's own ground already covers the card it goes around.
      if (el === scene.board && box.left >= 34) continue;
      const r = el.getBoundingClientRect();
      g.beginPath();
      g.roundRect(r.left, r.top, r.width, r.height, panelCorner(pulse.look));
      g.fill();
    }
    for (const el of scene.root.querySelectorAll<HTMLElement>('[data-frame]')) {
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.bottom < box.top - 20 || r.top > box.bottom + 20) continue;
      const d = el.dataset;
      const who = d.who && isCharacterId(d.who) ? d.who : scene.who;
      const kind = d.frame as FrameKind;
      const on = kind === 'play' || el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true' || d.on === '1';
      const spec: FrameSpec = { who, kind, color: d.tint ?? MENU_COLORS[who][0], color2: MENU_COLORS[who][1], lanes };
      const popped = this.popAt.get(el);
      const pop = popped === undefined || pulse.still ? 0 : Math.max(0, 1 - (now - popped) / 260);
      const swell = (on ? pulse.kick * 1.5 : 0) + pop * 5;
      const off = (el as HTMLButtonElement).disabled === true;
      g.globalAlpha = off ? 0.45 : 1;
      const lit = off ? 0 : Math.max(el.matches('button:hover, button:focus-visible') ? 0.7 : 0, pop);
      const bust = d.bust === undefined ? null : this.bust(who);
      drawFrame(g, spec, r.left - swell, r.top - swell, r.width + swell * 2, r.height + swell * 2, { on: on && !off, lit, bust, rest: [r.width, r.height] }, pulse);
    }
    g.restore();
  }
}
