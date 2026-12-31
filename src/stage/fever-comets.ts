/**
 * FEVER comet accents (staged). Isolated module: swap or remove it without touching the FEVER word.
 *
 * Draws one silent burst of comets per FEVER word, starting when the word finishes its 120 ms
 * scale-in. Each comet is a bright rainbow head with a short tail pointing back at the word.
 * The comet layer art (/workspace/fourbeat-visual-feedback/fever-disco-rainbow-comets-layer.png)
 * is the look reference; comets are drawn in code so they can travel and be clipped.
 *
 * To turn comets off: set COMETS_ENABLED = false (or pass cometsEnabled: false when mounting).
 * To swap the look: replace drawComet() below.
 */
import { cometCount, cometTravelPx, type CometState } from './visual-feedback';

export const COMETS_ENABLED = true;

export const COMET_RAINBOW = ['#ff3b4e', '#ff9a2e', '#ffe23b', '#5dff6a', '#36f1ff', '#4d7dff', '#e04dff'] as const;
export const COMET_HEAD_PX = 5;
export const COMET_TAIL_PX = 14;

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CometSpec {
  /** Start point on the edge of the FEVER letters (viewport CSS px). */
  x: number;
  y: number;
  /** Unit direction, outward from the word. */
  dx: number;
  dy: number;
  color: string;
}

export interface CometLayoutInput {
  mode: 'desktop' | 'mobile';
  side: 'left' | 'right' | 'mobile';
  /** Visible FEVER pill box (letters + pink plate), viewport CSS px. */
  pill: Rect;
}

/** Places comets on the letter edge, aimed outward and away from the cabinet. */
export function layoutComets(input: CometLayoutInput): CometSpec[] {
  const { pill, mode, side } = input;
  const cx = (pill.left + pill.right) / 2;
  const cy = (pill.top + pill.bottom) / 2;
  const hw = (pill.right - pill.left) / 2;
  const hh = (pill.bottom - pill.top) / 2;
  const out: CometSpec[] = [];
  const n = cometCount(mode);
  const color = (i: number) => COMET_RAINBOW[i % COMET_RAINBOW.length]!;

  if (mode === 'mobile') {
    // Sideways only: two to the left, two to the right, slightly fanned but kept near horizontal.
    const dirs = [
      { sx: -1, ang: -0.18 },
      { sx: -1, ang: 0.18 },
      { sx: 1, ang: -0.18 },
      { sx: 1, ang: 0.18 },
    ];
    dirs.slice(0, n).forEach((d, i) => {
      out.push({
        x: cx + d.sx * hw,
        y: cy + Math.sin(d.ang) * hh * 0.6,
        dx: d.sx * Math.cos(d.ang),
        dy: Math.sin(d.ang),
        color: color(i),
      });
    });
    return out;
  }

  // Desktop: fan upward and toward the screen edge only, never toward the cabinet,
  // plus one horizontal comet straight out toward the screen edge.
  const outward = side === 'right' ? 1 : -1;
  const fan = [0.12, 0.42, 0.72, 1.02, 1.3].slice(0, Math.max(0, n - 1));
  fan.forEach((a, i) => {
    // a = angle from straight up toward the screen edge.
    const dx = outward * Math.sin(a);
    const dy = -Math.cos(a);
    // Edge point of the pill along that direction (ellipse approximation).
    const t = 1 / Math.sqrt((dx * dx) / (hw * hw) + (dy * dy) / (hh * hh));
    out.push({ x: cx + dx * t, y: cy + dy * t, dx, dy, color: color(i) });
  });
  out.push({ x: cx + outward * hw, y: cy, dx: outward, dy: 0, color: color(n - 1) });
  return out.slice(0, n);
}

/** Draws one comet. Head at the leading end, tail trailing back toward the word. */
export function drawComet(ctx: CanvasRenderingContext2D, c: CometSpec, travel: number, alpha: number): void {
  const hx = c.x + c.dx * travel;
  const hy = c.y + c.dy * travel;
  const tailLen = Math.min(COMET_TAIL_PX, travel + COMET_TAIL_PX * 0.35);
  const tx = hx - c.dx * tailLen;
  const ty = hy - c.dy * tailLen;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createLinearGradient(tx, ty, hx, hy);
  grad.addColorStop(0, hexA(c.color, 0));
  grad.addColorStop(1, hexA(c.color, 0.85 * alpha));
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, COMET_HEAD_PX * 1.8);
  glow.addColorStop(0, hexA(c.color, 0.55 * alpha));
  glow.addColorStop(1, hexA(c.color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(hx, hy, COMET_HEAD_PX * 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hexA(c.color, alpha);
  ctx.beginPath();
  ctx.arc(hx, hy, COMET_HEAD_PX / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * alpha).toFixed(3) + ')';
  ctx.beginPath();
  ctx.arc(hx, hy, COMET_HEAD_PX / 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface CometDrawInput {
  ctx: CanvasRenderingContext2D;
  comets: readonly CometSpec[];
  state: CometState;
  mode: 'desktop' | 'mobile';
  /** Allowed region; everything outside is clipped away. */
  clip: Rect;
}

export function drawCometBurst(input: CometDrawInput): number {
  const { ctx, state, clip } = input;
  if (!COMETS_ENABLED || !state.active) return 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(clip.left, clip.top, Math.max(0, clip.right - clip.left), Math.max(0, clip.bottom - clip.top));
  ctx.clip();
  const travel = cometTravelPx(input.mode) * (0.15 + 0.85 * state.progress);
  for (const c of input.comets) drawComet(ctx, c, travel, state.alpha);
  ctx.restore();
  return input.comets.length;
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
}
