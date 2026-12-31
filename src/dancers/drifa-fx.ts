/**
 * Drífa staged UI & VFX code, from /workspace/fourbeat-drifa-production/ui/.
 * Unreachable while Drífa is not a CharacterId; wired so it activates once she is.
 */

// ---- Ice Shatter hit sparks (sparks/ice-shatter.mjs) ----
export const ICE_SHATTER = {
  spokeColor: '#a8e6ff',
  coreColor: '#ffffff',
  chipFill: 'rgba(220, 244, 255, 0.85)',
  chipStroke: '#ffffff',
  spokes: 6,
  chips: 6,
  chipsCalm: 3,
  spokeTilt: 0.08,
  branchAt: 0.62,
  branchAngle: Math.PI / 3.2,
  branchLength: 0.26,
} as const;

export function drawIceShatter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number,
  opts: { calm?: boolean; scale?: number } = {},
): void {
  const calm = Boolean(opts.calm);
  const scale = opts.scale ?? 1;
  const bloom = calm ? 0.55 : 1;
  const t = 1 - alpha;
  const chipCount = calm ? ICE_SHATTER.chipsCalm : ICE_SHATTER.chips;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  const glowR = r * 1.15;
  const g = ctx.createRadialGradient(x, y, 0, x, y, glowR);
  g.addColorStop(0, 'rgba(168,230,255,' + 0.32 * alpha * bloom + ')');
  g.addColorStop(1, 'rgba(168,230,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, Math.PI * 2);
  ctx.fill();

  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? ICE_SHATTER.spokeColor : ICE_SHATTER.coreColor;
    ctx.lineWidth = (pass === 0 ? 4.2 : 1.5) * scale;
    ctx.globalAlpha = alpha * (pass === 0 ? 0.5 : 1);
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 3 + ICE_SHATTER.spokeTilt;
      const len = r * (k % 2 ? 0.92 : 1.05);
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      for (const s of [-1, 1]) {
        const bx = x + Math.cos(a) * len * ICE_SHATTER.branchAt;
        const by = y + Math.sin(a) * len * ICE_SHATTER.branchAt;
        const ba = a + s * ICE_SHATTER.branchAngle;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * len * ICE_SHATTER.branchLength, by + Math.sin(ba) * len * ICE_SHATTER.branchLength);
      }
    }
    ctx.stroke();
  }

  const chips: ReadonlyArray<readonly [number, number, number]> = (
    [
      [0.4, 0.9, 1.0],
      [1.5, 1.1, 0.8],
      [2.5, 0.95, 1.1],
      [3.6, 1.15, 0.75],
      [4.6, 1.0, 0.95],
      [5.6, 1.05, 0.85],
    ] as const
  ).slice(0, chipCount);
  chips.forEach(([a, d, s], i) => {
    const dist = r * d * (0.55 + 0.7 * t);
    const cx = x + Math.cos(a) * dist;
    const cy = y + Math.sin(a) * dist + r * 0.28 * t * t;
    const sz = r * 0.11 * s * (1 - 0.35 * t);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a + t * 2 * (i % 2 ? 1 : -1));
    ctx.globalAlpha = alpha * 0.95;
    ctx.beginPath();
    ctx.moveTo(0, -sz * 1.5);
    ctx.lineTo(sz * 0.8, 0);
    ctx.lineTo(0, sz * 1.5);
    ctx.lineTo(-sz * 0.8, 0);
    ctx.closePath();
    ctx.fillStyle = ICE_SHATTER.chipFill;
    ctx.fill();
    ctx.lineWidth = 1.1 * scale;
    ctx.strokeStyle = ICE_SHATTER.chipStroke;
    ctx.stroke();
    ctx.restore();
  });

  ctx.globalAlpha = alpha * alpha * 0.9;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 3 + alpha * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Press / hit receptor mark: small six-spoke frost, no chips. */
export function drawFrostMark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const [color, width, a] of [['#a8e6ff', 3.2, 0.4], ['#ffffff', 1.2, 0.95]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = a;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / 3;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Silent frost-stomp cheer entrance (cheer/frost-stomp.mjs) ----
export const FROST_STOMP = {
  entrance: 'frost-stomp',
  durationMs: 1200,
  silent: true,
  dropFraction: 0.06,
  squashY: 0.05,
  spreadX: 0.04,
  crackColor: '#a8e6ff',
} as const;

export interface FrostStompMotion {
  /** Fraction of portrait height, positive downward. */
  offsetY: number;
  scaleX: number;
  scaleY: number;
  /** 0..1 opacity of the glacier-blue frost crack along the bottom edge. */
  crack: number;
  readonly silent: true;
}

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const easeIn = (u: number): number => { const t = clamp01(u); return t * t; };
const easeOut = (u: number): number => { const t = clamp01(u); return 1 - (1 - t) * (1 - t); };

/** Scale is applied around the portrait's bottom edge. One vertical landing. Reduced motion: rest. */
export function computeFrostStompMotion(elapsedMs: number, durationMs: number, reducedMotion: boolean, zipOutElapsedMs: number): FrostStompMotion {
  const rest: FrostStompMotion = { offsetY: 0, scaleX: 1, scaleY: 1, crack: 0, silent: true };
  if (reducedMotion || zipOutElapsedMs >= 0) return rest;
  const span = Math.max(200, durationMs);
  if (elapsedMs >= span) return rest;
  const p = clamp01(elapsedMs / span);
  if (p < 0.18 || p >= 0.85) return rest;
  if (p < 0.24) {
    const u = easeIn((p - 0.18) / 0.06);
    return { ...rest, offsetY: FROST_STOMP.dropFraction * u };
  }
  if (p < 0.3) {
    const squash = Math.sin(Math.PI * clamp01((p - 0.24) / 0.06));
    return {
      offsetY: FROST_STOMP.dropFraction,
      scaleX: 1 + FROST_STOMP.spreadX * squash,
      scaleY: 1 - FROST_STOMP.squashY * squash,
      crack: squash,
      silent: true,
    };
  }
  if (p < 0.4) {
    const u = easeOut((p - 0.3) / 0.1);
    return { ...rest, offsetY: FROST_STOMP.dropFraction * (1 - u), crack: Math.max(0, 1 - u) * 0.35 };
  }
  return rest;
}
