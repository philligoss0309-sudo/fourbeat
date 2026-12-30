import type { CharacterId } from '../characters';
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
}

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d')!];
}

const noise = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** One neon line dancer on her own small canvas, redrawn about 30 times a second, with a cheap glow. */
export class NeonFigure {
  private readonly sheet = canvas();
  private readonly glow = [4, 8, 16].map((n) => ({ n, c: canvas() }));
  private readonly half = canvas();
  private k = 0;
  private paintedAt = -1e9;
  private key = '';

  paint(look: FigureLook, heightPx: number, now: number): void {
    const k = Math.max(0.05, Math.min(1.1, heightPx / TALL));
    const key = `${look.who}|${look.take}|${look.hold}|${Math.round(k * 200)}`;
    const since = now - this.paintedAt;
    if (key === this.key && since >= 0 && since < FRAME_MS) return;
    const [c, g] = this.sheet;
    if (Math.abs(k - this.k) > 0.004) {
      this.k = k;
      c.width = Math.ceil(WIDTH * k);
      c.height = Math.ceil(HEIGHT * k);
      const [h] = this.half;
      h.width = Math.ceil(c.width / 2);
      h.height = Math.ceil(c.height / 2);
      for (const { n, c: [m] } of this.glow) {
        m.width = Math.ceil(c.width / n);
        m.height = Math.ceil(c.height / n);
      }
    }
    this.key = key;
    this.paintedAt = now;
    const s = this.k;
    const dance = DANCERS[look.who];
    const { p, sx } = poseAt(dance, dance.half ? look.beat / 2 : look.beat);
    const frac = look.beat - Math.floor(look.beat);
    live.beat = look.beat;
    live.kick = look.still ? 0 : (1 - frac) ** 3;
    live.pose = bend(look.who, p);
    live.wave = [0, 0, -14, 16, -22, 18, -12, 8, 0, 0].map((v) => v * (0.45 + live.kick * 0.75));
    const spin = Math.abs(sx) < 0.06 ? 0.06 * (Math.sign(sx) || 1) : sx;
    const mid = 296 + p.dx * 0.6;
    const m = [s * spin, s, (LEFT + mid - mid * spin) * s, TOP * s, LEFT * s];

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, c.width, c.height);
    g.lineCap = g.lineJoin = 'round';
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
      drawDancer(g, null, look.take, look.who, m, s, look.still);
    }
    const [h, hg] = this.half;
    hg.clearRect(0, 0, h.width, h.height);
    hg.drawImage(c, 0, 0, h.width, h.height);
    let from = h;
    for (const { c: [mip, mg] } of this.glow) {
      mg.clearRect(0, 0, mip.width, mip.height);
      mg.drawImage(from, 0, 0, mip.width, mip.height);
      from = mip;
    }
  }

  /** Draw the last painted figure standing at (cx, foot), `height` tall. */
  draw(ctx: CanvasRenderingContext2D, cx: number, foot: number, height: number, alpha: number): void {
    const [c] = this.sheet;
    if (c.width < 2 || alpha <= 0.003) return;
    const u = height / TALL;
    const x = cx - (LEFT + 300) * u;
    const y = foot - (TOP + FOOT) * u;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = alpha;
    ctx.drawImage(c, x, y, WIDTH * u, HEIGHT * u);
    ctx.globalCompositeOperation = 'lighter';
    for (const { c: [mip] } of this.glow) {
      ctx.globalAlpha = alpha * (0.46 + live.kick * 0.1);
      ctx.drawImage(mip, x, y, WIDTH * u, HEIGHT * u);
    }
    ctx.restore();
  }
}

/** A neon dancer moving on a tour screen, until its canvas leaves the page. */
export function playFigure(el: HTMLCanvasElement, who: CharacterId, take: Take, hold: number): void {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      figure.paint({ who, take, hold, beat: still ? 2 : now / 500, still }, tall, now);
      figure.draw(ctx, w / 2, h * 0.96, tall, 1);
    }
    if (!still || last < 0) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
