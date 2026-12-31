/**
 * Animated cuts between menus. A cut covers the screen, swaps the page while nothing can be seen, and opens on the
 * new one. Panels that only slide over the menu get a flick: they open at once, with colour running ahead of them.
 * A tap during a cut finishes it on the spot. Everything is one canvas, hidden while nothing moves.
 */
import './cuts.css';
import type { CharacterId } from '../dancers/characters';
import { ArtShelf, CREAM, FACE, GOLD, INK, PALETTE } from '../effects/art';
import { clamp, easeOut, Fx, mix, scatter, type Point } from '../effects/paint';
import type { EffectSound } from '../effects/sounds';
import type { LookId } from '../looks';
import { showLayer } from '../stage/layer';
import { traceNotePath } from '../stage/render';

export type CutStyle = 'slash' | 'lanes' | 'shape';
export const CUT_STYLES: readonly CutStyle[] = ['slash', 'lanes', 'shape'];

export interface CutDeps {
  who(): CharacterId;
  look(): LookId;
  lanes(): readonly string[];
  /** Lite mode, Calm Background, Focus Mode or the device's own setting: a short fade, no wait. */
  still(): boolean;
  sound(name: EffectSound, side: 0 | 1): void;
}

export interface CutPlan {
  /** Shouted while the screen is covered. Without one the cut is shorter: the way back. */
  word?: string;
  back?: boolean;
  /** Where the finger was. */
  at?: Point;
}

/** Milliseconds. The word needs a moment to be read; the way back does not have one. */
const COVER = 190;
const COVER_BACK = 140;
const HOLD = 130;
const OPEN = 330;
const OPEN_BACK = 270;
const FLICK = 300;
const FADE = 140;
const TILT = -0.3;

interface Dress {
  /** The colour behind everything, and what words are edged with. */
  ink: string;
  word: string;
  drop: string;
}

type Live =
  | { kind: 'cut'; phase: 'cover' | 'hold' | 'open'; at: number; plan: CutPlan; swap: (() => void) | null; who: CharacterId; look: LookId; lanes: readonly string[]; frames: number; rate: number }
  | { kind: 'flick'; at: number; box: DOMRect; lanes: readonly string[]; dir: 1 | -1 }
  | { kind: 'fade'; at: number };

const easeSoft = (u: number): number => 1 - (1 - clamp(u)) ** 2;
const easeIn = (u: number): number => clamp(u) ** 2.2;
const easeInOut = (u: number): number => {
  const v = clamp(u);
  return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2;
};

export class MenuCuts {
  style: CutStyle = 'slash';
  /** 1 is normal. Smaller is slower, to look at it closely. */
  speed = 1;
  private readonly canvas = document.createElement('canvas');
  private readonly g = this.canvas.getContext('2d')!;
  private readonly art = new ArtShelf();
  private readonly fx = new Fx(this.art);
  private live: Live | null = null;
  private raf = 0;
  private w = 0;
  private h = 0;

  constructor(private readonly deps: CutDeps) {
    this.canvas.className = 'menu-cuts';
    this.canvas.setAttribute('aria-hidden', 'true');
    showLayer(this.canvas, false);
    document.body.append(this.canvas);
    // Before anything else sees it: the tap that cuts a cut short lands on the new screen's side of the swap.
    window.addEventListener('pointerdown', () => this.hurry(), true);
    window.addEventListener('keydown', () => this.hurry(), true);
  }

  get busy(): boolean {
    return this.live?.kind === 'cut' && this.live.phase === 'cover';
  }

  get still(): boolean {
    return this.deps.still();
  }

  /** So the dancer's picture is there on the first cut. */
  warm(): void {
    this.art.load('cut', this.deps.who());
  }

  /** `swap` changes the page. It always runs, once. */
  cut(swap: () => void, plan: CutPlan): void {
    this.finish();
    this.deps.sound('line', plan.back ? 1 : 0);
    this.begin({ kind: 'cut', phase: 'cover', at: performance.now(), plan, swap, who: this.deps.who(), look: this.deps.look(), lanes: this.deps.lanes(), frames: 0, rate: 1 });
  }

  /** The page has already changed, by a key or a controller: open on it. */
  opened(back: boolean): void {
    if (this.live?.kind === 'cut') return;
    if (this.deps.still()) return this.begin({ kind: 'fade', at: performance.now() });
    this.begin({ kind: 'cut', phase: 'open', at: performance.now(), plan: { back }, swap: null, who: this.deps.who(), look: this.deps.look(), lanes: this.deps.lanes(), frames: 0, rate: 1 });
  }

  flick(box: DOMRect, dir: 1 | -1): void {
    if (this.live?.kind === 'cut' || this.deps.still()) return;
    this.begin({ kind: 'flick', at: performance.now(), box, lanes: this.deps.lanes(), dir });
  }

  private begin(live: Live): void {
    this.live = live;
    this.size();
    showLayer(this.canvas, true);
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Swap now if it has not happened yet. */
  private finish(): void {
    const { live } = this;
    if (live?.kind !== 'cut' || !live.swap) return;
    const { swap } = live;
    live.swap = null;
    swap();
  }

  private hurry(): void {
    const { live } = this;
    if (live?.kind !== 'cut') return;
    this.finish();
    if (live.phase !== 'open') {
      live.phase = 'open';
      live.at = performance.now();
    }
    live.rate = 2.4;
  }

  private size(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    const w = Math.floor(this.w * dpr);
    const h = Math.floor(this.h * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private frame = (now: number): void => {
    const { live, g, w, h } = this;
    if (!live) return;
    this.raf = requestAnimationFrame(this.frame);
    g.clearRect(0, 0, w, h);
    const t = Math.max(0, now - live.at) * this.speed;
    if (live.kind === 'fade') {
      if (t >= FADE) return this.stop();
      g.globalAlpha = 0.8 * (1 - t / FADE);
      g.fillStyle = INK;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
      return;
    }
    if (live.kind === 'flick') {
      if (t >= FLICK) return this.stop();
      this.streaks(live.box, live.lanes, t / FLICK, live.dir);
      return;
    }
    const back = !live.plan.word;
    if (live.phase === 'cover') {
      const u = (t * live.rate) / (back ? COVER_BACK : COVER);
      if (u < 1) return this.paint(live, u, 0, t);
      this.paint(live, 1, 0, t);
      // The new page is built now, behind a full cover. Its first frames do not count against the opening.
      live.phase = 'hold';
      live.frames = 0;
      this.finish();
      live.at = performance.now();
      return;
    }
    if (live.phase === 'hold') {
      live.frames += 1;
      this.paint(live, 1, 0, t + COVER);
      if (live.frames < 2 || t < (back ? 0 : HOLD)) return;
      live.phase = 'open';
      live.at = now;
      if (!back) this.deps.sound('part', 0);
      return;
    }
    const v = (t * live.rate) / (back ? OPEN_BACK : OPEN);
    if (v >= 1) return this.stop();
    this.paint(live, 1, v, t + COVER + HOLD);
  };

  private stop(): void {
    cancelAnimationFrame(this.raf);
    this.live = null;
    this.g.clearRect(0, 0, this.w, this.h);
    showLayer(this.canvas, false);
  }

  private paint(live: Extract<Live, { kind: 'cut' }>, u: number, v: number, t: number): void {
    const { g } = this;
    g.save();
    if (this.style === 'lanes') this.lanes(live, u, v, t);
    else if (this.style === 'shape') this.shapes(live, u, v, t);
    else this.slash(live, u, v, t);
    g.restore();
  }

  // ---- what the shapes are made of, look by look -------------------------------------------

  private dress(look: LookId, who: CharacterId): Dress {
    const [flat, , accent] = PALETTE[who];
    if (look === 'grid') return { ink: '#02030c', word: '#22f0ff', drop: '#ff3bd0' };
    if (look === 'player') return { ink: '#17142b', word: '#7dffc4', drop: '#3a3660' };
    if (look === 'flip') return { ink: '#5a1240', word: '#ffffff', drop: '#ff3d8a' };
    if (look === 'chrome') return { ink: '#0c1030', word: '#ffffff', drop: flat };
    if (look === 'disc') return { ink: '#05070d', word: '#dff8ff', drop: flat };
    return { ink: INK, word: GOLD, drop: accent === '#ffe3c2' ? '#560418' : flat };
  }

  /** Fills a box with the look's own surface. */
  private surface(look: LookId, who: CharacterId, x: number, y: number, w: number, h: number, t: number, dir: 1 | -1): void {
    const { g } = this;
    const [flat, shade] = PALETTE[who];
    if (look === 'stage') {
      this.fx.field(g, who, x, y, w, h, t / 1000, dir);
      return;
    }
    const down = (...stops: (readonly [number, string])[]): CanvasGradient => {
      const q = g.createLinearGradient(x, y, x, y + h);
      for (const [at, c] of stops) q.addColorStop(at, c);
      return q;
    };
    if (look === 'grid') {
      g.fillStyle = '#02030c';
      g.fillRect(x, y, w, h);
      g.strokeStyle = flat;
      g.lineWidth = 1.5;
      g.globalAlpha = 0.75;
      g.beginPath();
      const s = 44;
      const drift = (t * 0.12 * dir) % s;
      for (let i = x - s + drift; i < x + w + s; i += s) g.moveTo(i, y), g.lineTo(i, y + h);
      for (let j = y; j < y + h; j += s) g.moveTo(x, j), g.lineTo(x + w, j);
      g.stroke();
      g.globalAlpha = 1;
    } else if (look === 'disc') {
      const q = g.createConicGradient(t * 0.004 * dir, x + w / 2, y + h / 2);
      const tones = ['#c8d2e8', '#ff9ac4', '#f4f6ff', '#fff6a8', '#aeb9d4', '#9affd4', '#f4f6ff', '#a9c8ff', '#c8d2e8'];
      tones.forEach((c, i) => q.addColorStop(i / (tones.length - 1), c));
      g.fillStyle = q;
      g.fillRect(x, y, w, h);
    } else if (look === 'player') {
      g.fillStyle = down([0, '#c9c6e6'], [0.12, '#9d98c8'], [1, '#6f6a9c']);
      g.fillRect(x, y, w, h);
      g.fillStyle = '#ffffff1c';
      for (let j = y; j < y + h; j += 6) g.fillRect(x, j, w, 2);
    } else if (look === 'flip') {
      g.fillStyle = down([0, '#ffd3e8'], [0.3, '#ff8fc4'], [0.75, '#e0438c'], [1, '#ff9fcb']);
      g.fillRect(x, y, w, h);
      g.fillStyle = '#ffffff40';
      for (let i = 0; i < 14; i += 1) {
        g.beginPath();
        g.arc(x + w * scatter(i), y + h * ((scatter(i + 30) + t * 0.0003) % 1), 6 + scatter(i + 60) * 20, 0, 7);
        g.fill();
      }
    } else {
      g.fillStyle = down([0, '#ffffff'], [0.26, '#8a8fa3'], [0.46, '#f8f8ff'], [0.52, '#5f657e'], [0.8, '#dfe4f1'], [1, '#8a8fa3']);
      g.fillRect(x, y, w, h);
      g.fillStyle = shade;
      g.globalAlpha = 0.22;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 1;
    }
  }

  /** The dancer looking out of a band, `h` tall, centred on 0,0 of the current axes. */
  private strip(who: CharacterId, look: LookId, long: number, h: number, faceAt: number, t: number): void {
    const { g } = this;
    if (h < 2) return;
    const [flat, shade] = PALETTE[who];
    g.save();
    g.beginPath();
    g.rect(-long, -h / 2, long * 2, h);
    g.clip();
    const q = g.createLinearGradient(0, -h / 2, 0, h / 2);
    q.addColorStop(0, look === 'stage' ? INK : flat);
    q.addColorStop(1, shade);
    g.fillStyle = q;
    g.fillRect(-long, -h / 2, long * 2, h);
    const img = this.art.get('cut', who);
    if (img) {
      const ih = Math.min(this.w, this.h) * 0.62;
      const iw = (ih * img.naturalWidth) / img.naturalHeight;
      g.drawImage(img, faceAt - iw * FACE[who][0] + t * 0.03, -ih * FACE[who][1], iw, ih);
    }
    g.restore();
  }

  private word(text: string, x: number, y: number, size: number, fit: number, d: Dress, alpha = 1): void {
    this.fx.type(this.g, text, x, y, size, { align: 'center', fit, fill: d.word, ink: d.ink, drop: d.drop, alpha });
  }

  // ---- 1. Slash: two blades meet on a diagonal, and part again -----------------------------

  private slash(live: Extract<Live, { kind: 'cut' }>, u: number, v: number, t: number): void {
    const { g, w, h } = this;
    const { who, look, lanes, plan } = live;
    const dir = plan.back ? -1 : 1;
    const d = this.dress(look, who);
    const L = Math.hypot(w, h) / 2 + 60;
    const tilt = look === 'player' ? 0 : TILT * dir;
    const gap = Math.min(w, h) * (plan.word ? 0.46 : 0);
    g.translate(w / 2, h / 2);
    g.rotate(tilt);
    for (const side of [-1, 1] as const) {
      const from = side * dir; // the upper blade comes from the left on the way in
      for (let i = 0; i < 5; i += 1) {
        const p = easeSoft(u * 1.32 - i * 0.08);
        const away = easeInOut(v * 1.34 - (4 - i) * 0.085) * (L + 20);
        if (p <= 0 || away >= L + 10) continue;
        const front = mix(-L - 120, L + 90, p) * from;
        const tail = -(L + 120) * from;
        const near = side * (away - 0.5);
        const far = side * (L + away);
        g.beginPath();
        g.moveTo(tail, near);
        g.lineTo(front + 70 * from, near);
        g.lineTo(front - 70 * from, far);
        g.lineTo(tail, far);
        g.closePath();
        if (i < 4) {
          g.fillStyle = lanes[(side > 0 ? 3 - i : i)] ?? CREAM;
          g.fill();
          continue;
        }
        g.save();
        g.clip();
        this.surface(look, who, -L, Math.min(near, far), L * 2, L, t, from as 1 | -1);
        g.restore();
      }
    }
    if (!plan.word) return;
    // Her eyes run along the cut, then the band snaps shut as the halves part.
    const grow = easeOut((u - 0.42) / 0.58);
    const shut = 1 - easeOut(v * 1.9);
    const band = gap * grow * shut;
    const rim = Math.max(5, gap * 0.05) * Math.min(1, grow * 3) * Math.min(1, shut * 3);
    if (band + rim > 1) {
      g.fillStyle = d.ink;
      g.fillRect(-L, -band / 2 - rim, L * 2, band + rim * 2);
      g.fillStyle = CREAM;
      g.fillRect(-L, -band / 2 - rim * 0.4, L * 2, band + rim * 0.8);
      this.strip(who, look, L, band, -w * 0.04, t);
    }
    const come = easeOut((u - 0.5) / 0.5);
    const go = easeIn(v * 1.7);
    if (come > 0 && go < 1) {
      const size = Math.min(w * 0.26, h * 0.22, 170);
      this.word(plan.word, mix(w, w * 0.04, come) - go * L * 2, gap * 0.5 + size * 0.42, size, Math.min(w * 0.92, L * 1.2), d);
    }
  }

  // ---- 2. Four lanes: they fall like notes, and keep falling -------------------------------

  private lanes(live: Extract<Live, { kind: 'cut' }>, u: number, v: number, t: number): void {
    const { g, w, h } = this;
    const { who, look, lanes, plan } = live;
    const dir = plan.back ? -1 : 1;
    const d = this.dress(look, who);
    const skew = look === 'player' ? 0 : -0.16;
    const pad = Math.abs(skew) * h;
    const lane = (w + pad) / 4;
    const from = -pad;
    const tap = clamp((plan.at?.[0] ?? w / 2) / w) * 4 - 0.5;
    const nose = Math.min(74, h * 0.09);
    const run = h + nose * 2;
    g.transform(1, 0, skew, 1, pad, 0);
    for (let i = 0; i < 4; i += 1) {
      const wait = Math.min(3, Math.abs(i - tap)) * 0.13;
      const inn = easeSoft(u * 1.4 - wait);
      const out = easeInOut(v * 1.4 - wait);
      if (inn <= 0 || out >= 1) continue;
      const y = (-(1 - inn) + out) * run * dir;
      const x = lane * i;
      const c = lanes[i] ?? CREAM;
      g.save();
      g.beginPath();
      g.rect(from + x - 0.5, y - nose, lane + 1, h + nose * 2);
      g.clip();
      g.translate(0, y);
      this.surface(look, who, from, -nose, w + pad, h + nose * 2, t, 1);
      g.fillStyle = c;
      g.globalAlpha = look === 'chrome' || look === 'disc' ? 0.42 : 0.3;
      g.fillRect(from + x, -nose, lane, h + nose * 2);
      g.globalAlpha = 1;
      g.fillStyle = d.ink;
      g.fillRect(from + x, -nose, 3, h + nose * 2);
      g.fillStyle = c;
      g.fillRect(from + x + 3, -nose, 4, h + nose * 2);
      if (plan.word) {
        // Each lane carries its own slice of the picture, so the lanes pull it apart.
        g.save();
        g.translate(w / 2 - pad * 0.57, h * 0.43);
        const band = Math.min(h * 0.34, w * 0.62);
        g.fillStyle = d.ink;
        g.fillRect(-w, -band / 2 - 8, w * 2, band + 16);
        this.strip(who, look, w, band, 0, t);
        const size = Math.min(w * 0.24, h * 0.2, 170);
        this.word(plan.word, 0, band / 2 + size * 0.5, size, w * 0.9, d);
        g.restore();
      }
      // The note at the front of the lane.
      for (const end of [-1, 1]) {
        const ny = end < 0 ? -nose * 0.9 : h + nose * 0.1;
        traceNotePath(g, 'character', who, from + x + lane * 0.06, ny, lane * 0.88, nose * 0.8);
        g.fillStyle = c;
        g.fill();
        g.strokeStyle = CREAM;
        g.lineWidth = 3;
        g.stroke();
      }
      g.restore();
    }
  }

  // ---- 3. Her shape: the screen closes to her note, and opens out of it --------------------

  private shapes(live: Extract<Live, { kind: 'cut' }>, u: number, v: number, t: number): void {
    const { g, w, h } = this;
    const { who, look, lanes, plan } = live;
    const d = this.dress(look, who);
    const reach = (Math.hypot(w, h) / 100) * 1.75;
    const [tx, ty] = plan.at ?? [w / 2, h / 2];
    const opening = v > 0;
    const cx = opening ? w / 2 : tx;
    const cy = opening ? h * 0.46 : ty;
    const holes = [0, 1, 2, 3, 4].map((i) => (opening ? easeIn(v * 1.3 - (4 - i) * 0.07) : (u >= 1 ? 0 : clamp(1.08 - u * 1.36 + i * 0.07) ** 2)) * reach);
    const ring = (k: number): void => {
      g.save();
      g.translate(cx, cy);
      g.rotate((plan.back ? -1 : 1) * (opening ? (1 - v) * 0.5 : u * 0.6));
      g.scale(Math.max(0.0001, k), Math.max(0.0001, k));
      traceNotePath(g, 'character', who, -62, -50, 124, 100);
      g.restore();
      g.rect(-10, -10, w + 20, h + 20);
    };
    for (let i = 0; i < 4; i += 1) {
      ring(holes[i]!);
      g.fillStyle = lanes[opening ? 3 - i : i] ?? CREAM;
      g.fill('evenodd');
    }
    ring(holes[4]!);
    g.save();
    g.clip('evenodd');
    this.surface(look, who, 0, 0, w, h, t, plan.back ? -1 : 1);
    if (plan.word) {
      const come = easeOut((u - 0.35) / 0.65);
      const band = Math.min(h * 0.36, w * 0.66) * come;
      g.translate(w / 2, h * 0.46);
      g.rotate(-0.1);
      g.fillStyle = d.ink;
      g.fillRect(-w, -band / 2 - 9, w * 2, band + 18);
      this.strip(who, look, w, band, 0, t);
      const size = Math.min(w * 0.24, h * 0.2, 170);
      if (come > 0) this.word(plan.word, mix(w * 0.7, 0, come), band / 2 + size * 0.5, size, w * 0.9, d);
    }
    g.restore();
  }

  // ---- panels --------------------------------------------------------------------------------

  /** Four bars of colour cross the panel just ahead of its buttons. */
  private streaks(box: DOMRect, lanes: readonly string[], u: number, dir: 1 | -1): void {
    const { g } = this;
    const lean = 60;
    g.save();
    g.beginPath();
    g.rect(box.left - 8, box.top - 8, box.width + 16, box.height + 16);
    g.clip();
    for (let i = 0; i < 4; i += 1) {
      const p = easeOut(u * 1.25 - i * 0.07);
      const wide = box.width * 0.34 * (1 - clamp(u * 1.05)) + 2;
      const x = dir > 0 ? mix(box.right + lean + wide, box.left - lean - wide, p) : mix(box.left - lean - wide, box.right + lean + wide, p);
      g.beginPath();
      g.moveTo(x + lean, box.top - 8);
      g.lineTo(x + lean + wide, box.top - 8);
      g.lineTo(x - lean + wide, box.bottom + 8);
      g.lineTo(x - lean, box.bottom + 8);
      g.closePath();
      g.fillStyle = lanes[i] ?? CREAM;
      g.fill();
    }
    g.restore();
  }
}

/** Buttons that lead from one page to another, and the word for where they go. No word: back to the menu. */
export const ROUTES: readonly (readonly [string, string])[] = [
  ['#sm-tour, #sm-more [data-act="tour"]', 'TOUR'],
  ['#sm-more [data-act="battle"]', 'BATTLE'],
  ['#sm-more [data-act="online"]', 'ONLINE'],
  ['#sm-more [data-act="local"]', 'VERSUS'],
  ['#sm-more [data-act="own"]', 'YOUR SONGS'],
  ['#tour-root [data-act="exit"], #own-root [data-own="close"], #battle-root .bt-page [data-act="menu"], #split-root .sp-back, #online-root [data-act="close"], #results #menu-btn', ''],
];
/** Pages a key or a controller can close without a button. */
const PAGES = ['tour-root', 'own-root', 'battle-root', 'split-root', 'online-root'];
/** Cards over the menu. */
const CARDS: readonly (readonly [string, string])[] = [['visuals-modal', '.visuals-card'], ['cosmetics-modal', '.visuals-card'], ['pause-layer', '.pause-card']];

/** Puts the cuts between the game's own buttons and what they do, without the buttons knowing. */
export function wireCuts(cuts: MenuCuts, app: HTMLElement): void {
  let passing = false;
  let swapped = -1e9;
  document.addEventListener('click', (event) => {
    if (passing) return;
    const target = event.target as Element | null;
    if (cuts.busy) return;
    for (const [selector, word] of ROUTES) {
      const el = target?.closest?.<HTMLElement>(selector);
      if (!el) continue;
      if (cuts.still) {
        // Nothing to wait for: the press goes straight through under a short fade.
        swapped = performance.now();
        cuts.opened(!word);
        return;
      }
      // The game's own hit burst still answers the tap at once: it listens here too, and was here first.
      const r = el.getBoundingClientRect();
      const at: Point = event.detail ? [event.clientX, event.clientY] : [r.left + r.width / 2, r.top + r.height / 2];
      event.preventDefault();
      event.stopImmediatePropagation();
      cuts.cut(() => {
        const live = el.isConnected ? el : document.querySelector<HTMLElement>(selector);
        passing = true;
        swapped = performance.now();
        try {
          live?.click();
        } finally {
          passing = false;
        }
      }, word ? { word, at } : { back: true, at });
      return;
    }
  }, true);

  const own = (): boolean => performance.now() - swapped < 400 || cuts.busy;
  const watch = (el: HTMLElement | null, attribute: string, seen: (el: HTMLElement) => void): void => {
    if (el) new MutationObserver(() => seen(el)).observe(el, { attributes: true, attributeFilter: [attribute] });
  };
  const inside = (el: HTMLElement): void => {
    el.classList.remove('cut-in');
    void el.offsetWidth;
    el.classList.add('cut-in');
  };
  for (const id of PAGES) {
    let open = false;
    watch(document.getElementById(id), 'hidden', (el) => {
      if (open === !el.hidden) return;
      open = !el.hidden;
      if (open) inside(el);
      if (!own() && app.dataset.screen === 'menu') cuts.opened(!open);
    });
  }
  let view = '';
  watch(document.getElementById('tour-root'), 'data-view', (el) => {
    if (el.dataset.view === view) return;
    view = el.dataset.view ?? '';
    if (own() || el.hidden) return;
    inside(el);
    cuts.flick(el.getBoundingClientRect(), 1);
  });
  for (const [id, card] of CARDS) {
    let open = false;
    watch(document.getElementById(id), 'hidden', (el) => {
      if (open === !el.hidden) return;
      open = !el.hidden;
      const box = el.querySelector(card);
      if (open && box) cuts.flick(box.getBoundingClientRect(), 1);
    });
  }
  let sheet: string | undefined;
  watch(app, 'data-sheet', () => {
    if (app.dataset.sheet === sheet) return;
    const closing = !app.dataset.sheet;
    sheet = app.dataset.sheet;
    if (own() || app.dataset.screen !== 'menu') return;
    const box = document.getElementById('stage')?.getBoundingClientRect();
    if (box) cuts.flick(box, closing ? -1 : 1);
  });
}
