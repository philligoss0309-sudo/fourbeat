import { reducedMotion } from '../stage/motion';
import type { CharacterId } from '../dancers/characters';
import { live } from './neon/cast';
import { DANCERS, bend, poseAt, setDt } from './neon/moves';
import { drawDancer, type Take } from './neon/takes';

/** The drawing's own units: a dancer stands on y 862 and is centred on x 300. */
const LEFT = 110;
const TOP = 50;
const WIDTH = 820;
const HEIGHT = 950;
const FOOT = 862;
/** Units per figure height, so `height` below means roughly head to toe with hair. */
const TALL = 800;
const FRAME_MS = 30;

export interface FigureLook {
  who: CharacterId;
  take: Take;
  /** 0 to 1: how much of her Static holds. The rest shows as her own neon. Only used with the 'static' take. */
  hold: number;
  beat: number;
  still: boolean;
  /** Never turns away, for close-ups. */
  front?: boolean;
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')!];
}

const noise = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** A small canvas of neon lines and the soft glow made from it by shrinking. */
export class GlowSheet {
  private readonly sheet = canvas();
  private readonly glow = [4, 8, 16].map((n) => ({ n, c: canvas() }));
  private readonly half = canvas();
  /** The three blurs added together, so a frame draws one glow instead of three. */
  private readonly halo = canvas();

  get width(): number {
    return this.sheet[0].width;
  }

  get height(): number {
    return this.sheet[0].height;
  }

  size(width: number, height: number): void {
    const [c] = this.sheet;
    if (c.width === width && c.height === height) return;
    c.width = width;
    c.height = height;
    const [h] = this.half;
    h.width = Math.ceil(width / 2);
    h.height = Math.ceil(height / 2);
    for (const { n, c: [m] } of this.glow) {
      m.width = Math.ceil(width / n);
      m.height = Math.ceil(height / n);
    }
  }

  /** The emptied canvas, ready for new lines. Call `light` once they are drawn. */
  clear(): CanvasRenderingContext2D {
    const [c, g] = this.sheet;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, c.width, c.height);
    g.lineCap = g.lineJoin = 'round';
    return g;
  }

  light(): void {
    const [h, hg] = this.half;
    hg.clearRect(0, 0, h.width, h.height);
    hg.drawImage(this.sheet[0], 0, 0, h.width, h.height);
    let from = h;
    for (const { c: [mip, mg] } of this.glow) {
      mg.clearRect(0, 0, mip.width, mip.height);
      mg.drawImage(from, 0, 0, mip.width, mip.height);
      from = mip;
    }
    const [a, ag] = this.halo;
    const first = this.glow[0]!.c[0];
    if (a.width !== first.width || a.height !== first.height) {
      a.width = first.width;
      a.height = first.height;
    } else ag.clearRect(0, 0, a.width, a.height);
    ag.globalCompositeOperation = 'lighter';
    for (const { c: [mip] } of this.glow) ag.drawImage(mip, 0, 0, a.width, a.height);
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number): void {
    const [c] = this.sheet;
    if (c.width < 2 || alpha <= 0.003) return;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = alpha;
    ctx.drawImage(c, x, y, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * (0.46 + live.kick * 0.1);
    ctx.drawImage(this.halo[0], x, y, w, h);
    ctx.restore();
  }
}

/** One neon line dancer on her own small canvas, redrawn about 30 times a second, with a cheap glow. */
export class NeonFigure {
  private readonly sheet = new GlowSheet();
  private echo: ReturnType<typeof canvas> | null = null;
  private k = 0;
  private paintedAt = -1e9;
  private key = '';
  /** Her head in the drawing's own units. */
  private head: readonly [number, number] = [LEFT + 296, TOP + 150];

  paint(look: FigureLook, heightPx: number, now: number): void {
    const k = Math.max(0.05, Math.min(1.1, heightPx / TALL));
    const key = `${look.who}|${look.take}|${look.hold}|${Math.round(k * 200)}|${look.front ? 1 : 0}`;
    const since = now - this.paintedAt;
    if (key === this.key && since >= 0 && since < FRAME_MS) return;
    const c = this.sheet;
    if (Math.abs(k - this.k) > 0.004) {
      this.k = k;
      c.size(Math.ceil(WIDTH * k), Math.ceil(HEIGHT * k));
    }
    this.key = key;
    this.paintedAt = now;
    const s = this.k;
    const dance = DANCERS[look.who];
    const { p, sx: turn } = poseAt(dance, dance.half ? look.beat / 2 : look.beat);
    const sx = look.front ? 1 : turn;
    const frac = look.beat - Math.floor(look.beat);
    live.beat = look.beat;
    live.kick = look.still ? 0 : (1 - frac) ** 3;
    live.pose = bend(look.who, p);
    live.wave = [0, 0, -14, 16, -22, 18, -12, 8, 0, 0].map((v) => v * (0.45 + live.kick * 0.75));
    const spin = Math.abs(sx) < 0.06 ? 0.06 * (Math.sign(sx) || 1) : sx;
    const mid = 296 + p.dx * 0.6;
    const m = [s * spin, s, (LEFT + mid - mid * spin) * s, TOP * s, LEFT * s];

    const g = c.clear();
    setDt(Math.max(0.001, Math.min(0.05, since / 1000)));
    if (look.take === 'static' && look.hold < 1) {
      // A torn line down her body: Static on one side, her own light on the other.
      const roll = look.still ? 0 : Math.floor(look.beat * 2) * 13;
      const edge = Array.from({ length: 15 }, (_, i) => [
        (LEFT + 110 + 200 * look.hold + (noise(i * 7 + roll) - 0.5) * 64) * s,
        (c.height * i) / 14,
      ] as const);
      for (const side of [0, 1]) {
        g.save();
        g.beginPath();
        g.moveTo(side ? c.width : 0, 0);
        for (const [x, y] of edge) g.lineTo(x, y);
        g.lineTo(side ? c.width : 0, c.height);
        g.clip();
        drawDancer(g, null, side ? 'signs' : 'static', look.who, m, s, look.still);
        g.restore();
        setDt(0);
      }
      g.save();
      g.globalAlpha = 0.8;
      for (const [color, width] of [['#b6ff1a', 7], ['#f1ffe6', 2.2]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width * s;
        g.beginPath();
        edge.forEach(([x, y], i) => { if (i > 2 && i < 13 && i % 5 !== 4) g[i % 5 && i > 3 ? 'lineTo' : 'moveTo'](x, y); });
        g.stroke();
      }
      g.restore();
    } else {
      let e: CanvasRenderingContext2D | null = null;
      if (look.take === 'over') {
        const [ec, eg] = (this.echo ??= canvas());
        if (ec.width !== c.width || ec.height !== c.height) {
          ec.width = c.width;
          ec.height = c.height;
        } else eg.clearRect(0, 0, ec.width, ec.height);
        e = eg;
      }
      drawDancer(g, e, look.take, look.who, m, s, look.still);
      if (e) {
        g.globalCompositeOperation = 'destination-over';
        g.drawImage(e.canvas, 0, 0);
      }
    }
    c.light();
    const headP = live.F?.headP ?? [296, 150];
    this.head = [LEFT + mid + (headP[0] - mid) * spin, TOP + headP[1]];
  }

  /** Draw the last painted figure with her head at (x, y), `zoom` pixels per drawing unit. */
  face(ctx: CanvasRenderingContext2D, x: number, y: number, zoom: number): void {
    this.sheet.draw(ctx, x - this.head[0] * zoom, y - this.head[1] * zoom, WIDTH * zoom, HEIGHT * zoom, 1);
  }

  /** Draw the last painted figure standing at (cx, foot), `height` tall. */
  draw(ctx: CanvasRenderingContext2D, cx: number, foot: number, height: number, alpha: number): void {
    const u = height / TALL;
    this.sheet.draw(ctx, cx - (LEFT + 300) * u, foot - (TOP + FOOT) * u, WIDTH * u, HEIGHT * u, alpha);
  }
}

/** Beats into the music behind the tour screens, so the neon dancers move to it. */
let roomBeat = (): number => performance.now() / 500;
export function danceTo(beat: () => number): void {
  roomBeat = beat;
}

/** A neon dancer moving on a tour screen, until its canvas leaves the page. */
export function playFigure(el: HTMLCanvasElement, who: CharacterId, take: Take, hold: number): void {
  const still = reducedMotion();
  const figure = new NeonFigure();
  const ctx = el.getContext('2d')!;
  let last = -1e9;
  const tick = (now: number): void => {
    if (!el.isConnected) return;
    if (now - last >= FRAME_MS && el.clientWidth > 0) {
      last = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(el.clientWidth * dpr);
      const h = Math.round(el.clientHeight * dpr);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      const tall = Math.min(h * 0.88, w * 1.32);
      figure.paint({ who, take, hold, beat: still ? 2 : roomBeat(), still }, tall, now);
      figure.draw(ctx, w / 2, h * 0.96, tall, 1);
    }
    if (!still || last < 0) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
