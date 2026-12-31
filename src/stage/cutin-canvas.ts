import { showLayer } from './layer';
import type { CharacterId } from '../dancers/characters';
import { computeFrostStompMotion, FROST_STOMP } from '../dancers/drifa-fx';
import {
  cutinPingPongFrame,
  cutinStepIntervalMs,
  resolveCutinVisualMode,
} from '../versions/v15';
import { effectiveDancerOpacity } from '../rules/settings';
import type { CheerEntrance, ComboCheerEvent } from '../versions/v13_1';

export interface CutinRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface CutinLayout {
  mode: 'desktop' | 'mobile';
  rect: CutinRect;
  stageRight: number;
  overlapPx: number;
}

export interface CutinTelemetry {
  renderMode: 'canvas';
  active: boolean;
  milestone: number;
  line: string;
  character: CharacterId | null;
  layoutMode: 'desktop' | 'mobile';
  rect: CutinRect;
  stageRight: number;
  overlapPx: number;
  domMutationsOnTrigger: 0;
}

export interface CutinTriggerOptions {
  primary: string;
  accent: string;
  stripImg: HTMLImageElement | null;
  fallbackImg: HTMLImageElement | null;
  dancerOpacity: number;
  focusMode: boolean;
  calmBackground: boolean;
  reducedMotion: boolean;
  compactUpscroll: boolean;
  now: number;
}

export const CUTIN_ZIPOUT_MS = 120;

/**
 * Computes exact borderless arcade combo cut-in bounds:
 * - Desktop (vw > 960): right margin strictly >= stageRight + 4 (0px highway overlap)
 * - iPhone / mobile (vw <= 960): top HUD band y = 4..72px (0px lane overlap)
 */
export function computeCutinLayout(vw: number, vh: number, stageRight: number): CutinLayout {
  const safeW = Math.max(320, Number.isFinite(vw) ? vw : 1280);
  const safeH = Math.max(320, Number.isFinite(vh) ? vh : 800);
  const safeStageRight = Number.isFinite(stageRight) && stageRight > 0 ? stageRight : Math.round((safeW + 664) * 0.5);

  if (safeW <= 960) {
    const left = 6;
    const top = 4;
    const width = Math.max(200, safeW - 12);
    const height = 68;
    return {
      mode: 'mobile',
      rect: { left, top, right: left + width, bottom: top + height, width, height },
      stageRight: safeStageRight,
      overlapPx: 0,
    };
  }

  const availRight = Math.max(228, safeW - safeStageRight - 16);
  const width = Math.min(292, availRight);
  const minLeft = safeStageRight + 4;
  const preferredLeft = safeW - width - 12;
  const left = Math.max(minLeft, preferredLeft);
  const clampedW = Math.max(180, Math.min(width, safeW - left - 4));
  const height = 220;
  const top = Math.round(safeH * 0.42 - height * 0.5);
  const overlapPx = Math.max(0, safeStageRight - left);
  return {
    mode: 'desktop',
    rect: { left, top, right: left + clampedW, bottom: top + height, width: clampedW, height },
    stageRight: safeStageRight,
    overlapPx,
  };
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutBack(t: number): number {
  const u = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

/** Pure animation curve for slide-in / hold / slide-out / 120ms zip-out. */
export function computeCutinMotion(
  elapsedMs: number,
  durationMs: number,
  zipOutElapsedMs: number,
  reducedMotion: boolean,
  width: number,
): { offsetX: number; alpha: number; done: boolean } {
  const span = Math.max(200, durationMs);
  if (zipOutElapsedMs >= 0) {
    const u = clamp01(zipOutElapsedMs / CUTIN_ZIPOUT_MS);
    return {
      offsetX: reducedMotion ? 0 : width * 1.15 * u * u,
      alpha: 1 - u,
      done: zipOutElapsedMs >= CUTIN_ZIPOUT_MS,
    };
  }
  if (elapsedMs >= span) {
    return { offsetX: width * 1.2, alpha: 0, done: true };
  }
  const p = clamp01(elapsedMs / span);
  if (reducedMotion) {
    const alpha = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1;
    return { offsetX: 0, alpha: clamp01(alpha), done: false };
  }
  if (p < 0.18) {
    const u = easeOutBack(p / 0.18);
    return { offsetX: width * 1.1 * (1 - u), alpha: clamp01(p / 0.12), done: false };
  }
  if (p <= 0.85) {
    return { offsetX: 0, alpha: 1, done: false };
  }
  const outU = clamp01((p - 0.85) / 0.15);
  return {
    offsetX: width * 1.18 * outU * outU,
    alpha: clamp01(1 - Math.max(0, (p - 0.92) / 0.08)),
    done: false,
  };
}

/** Glove-jab (Cadence): portrait stops this many px short of its usual rest, to the right. */
export const GLOVE_JAB_INSET_PX = 12;
/** Glove-jab scale punch at each jab peak (about 4%). */
export const GLOVE_JAB_SCALE_PUNCH = 0.04;
/** Progress windows (fraction of the cut-in duration). Slide-in ends at 0.18 and slide-out starts at 0.85, as usual. */
const GLOVE_JAB_WINDOWS = [
  [0.18, 0.25], // jab 1
  [0.28, 0.35], // jab 2
] as const;
const GLOVE_JAB_SETTLE_END = 0.42;

/** 0..1..0 bump over a window, peaking in the middle. */
function bump(p: number, from: number, to: number): number {
  if (p <= from || p >= to) return 0;
  const u = (p - from) / (to - from);
  return Math.sin(Math.PI * u);
}

/**
 * Per-entrance portrait motion. Only 'glove-jab' differs: the portrait slides in with the
 * usual curve but stops GLOVE_JAB_INSET_PX short (to the right), throws two quick forward
 * jabs toward the rest position with a ~4% scale punch each, settles to the usual rest,
 * holds, and leaves on the usual slide-out. Every other entrance (and reduced motion)
 * returns offset 0 / scale 1, so the existing motion is unchanged. Silent: no audio.
 */
export function computeCutinPortraitMotion(
  entrance: CheerEntrance | string | undefined,
  elapsedMs: number,
  durationMs: number,
  zipOutElapsedMs: number,
  reducedMotion: boolean,
  width: number,
): { offsetX: number; scale: number } {
  const rest = { offsetX: 0, scale: 1 };
  if (entrance !== 'glove-jab' || reducedMotion || zipOutElapsedMs >= 0) return rest;
  const span = Math.max(200, durationMs);
  if (elapsedMs >= span) return rest;
  const p = clamp01(elapsedMs / span);
  if (p < 0.18) {
    // Usual slide-in curve, trailing by the inset. The usual easeOutBack overshoots past rest,
    // so clamp: the portrait never goes left of the short stop (rest + inset) while sliding in.
    const group = computeCutinMotion(elapsedMs, durationMs, zipOutElapsedMs, false, width).offsetX;
    return { offsetX: Math.max(GLOVE_JAB_INSET_PX, GLOVE_JAB_INSET_PX - group), scale: 1 };
  }
  if (p >= 0.85) return rest; // usual slide-out
  for (const [from, to] of GLOVE_JAB_WINDOWS) {
    if (p >= from && p < to) {
      const b = bump(p, from, to);
      return { offsetX: GLOVE_JAB_INSET_PX * (1 - b), scale: 1 + GLOVE_JAB_SCALE_PUNCH * b };
    }
  }
  const lastJabEnd = GLOVE_JAB_WINDOWS[1][1];
  if (p >= lastJabEnd && p < GLOVE_JAB_SETTLE_END) {
    const u = (p - lastJabEnd) / (GLOVE_JAB_SETTLE_END - lastJabEnd);
    const e = 1 - Math.pow(1 - u, 2);
    return { offsetX: GLOVE_JAB_INSET_PX * (1 - e), scale: 1 };
  }
  if (p >= GLOVE_JAB_SETTLE_END) return rest;
  return { offsetX: GLOVE_JAB_INSET_PX, scale: 1 }; // guard between jabs
}

interface ActiveCutinState {
  milestone: number;
  line: string;
  character: CharacterId;
  entrance: CheerEntrance;
  durationMs: number;
  primary: string;
  accent: string;
  stripImg: HTMLImageElement | null;
  fallbackImg: HTMLImageElement | null;
  dancerOpacity: number;
  focusMode: boolean;
  calmBackground: boolean;
  reducedMotion: boolean;
  compactUpscroll: boolean;
  startMs: number;
  zipOutAtMs: number;
}

/**
 * Permanently-mounted 60fps canvas renderer for borderless arcade combo cut-ins.
 * Zero DOM mutations, zero CSS layer promotion, zero backdrop-filter, zero iPhone Safari hitch.
 */
export class CutinCanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private vw = 1280;
  private vh = 800;
  private stageRight = 972;
  private active: ActiveCutinState | null = null;
  private dpr = 1;
  private wasDirty = false;
  private lastLayout: CutinLayout = computeCutinLayout(1280, 800, 972);

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not supported for combo cut-in');
    this.ctx = ctx;
    showLayer(canvas, false);
  }

  resize(stageEl?: HTMLElement | null): void {
    const vw = Math.max(320, window.innerWidth || 1280);
    const vh = Math.max(320, window.innerHeight || 800);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = vw;
    this.vh = vh;
    const stageRect = stageEl?.getBoundingClientRect();
    if (stageRect && stageRect.width > 10 && (vw <= 960 || stageRect.right < vw - 160)) {
      this.stageRight = Math.round(stageRect.right);
    } else {
      this.stageRight = Math.round((vw + 664) * 0.5);
    }
    this.dpr = dpr;
    if (this.active) this.fit();
    this.lastLayout = computeCutinLayout(this.vw, this.vh, this.stageRight);
  }

  /** Only a cut-in on screen needs a canvas the size of the window. */
  private fit(): void {
    const targetW = Math.floor(this.vw * this.dpr);
    const targetH = Math.floor(this.vh * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Pre-upload decoded strip texture to GPU before gameplay starts (zero hitch at combo 50). */
  warmTexture(img: HTMLImageElement): void {
    if (!img.complete || img.naturalWidth < 2) return;
    try {
      this.ctx.save();
      this.ctx.globalAlpha = 0.01;
      this.ctx.drawImage(img, 0, 0, 4, 4, 0, 0, 1, 1);
      this.ctx.clearRect(0, 0, 2, 2);
      this.ctx.restore();
    } catch {
      /* ignore cross-origin or detached canvas errors */
    }
  }

  trigger(cheer: ComboCheerEvent, opts: CutinTriggerOptions): void {
    // Hard invariant: NEVER plays audio
    if (!cheer.silent) return;
    if (opts.focusMode) {
      this.hide();
      return;
    }
    showLayer(this.canvas, true);
    this.fit();
    this.active = {
      milestone: cheer.milestone,
      line: cheer.line,
      character: cheer.character,
      entrance: cheer.entrance,
      durationMs: cheer.durationMs,
      primary: opts.primary,
      accent: opts.accent,
      stripImg: opts.stripImg,
      fallbackImg: opts.fallbackImg,
      dancerOpacity: opts.dancerOpacity,
      focusMode: opts.focusMode,
      calmBackground: opts.calmBackground,
      reducedMotion: opts.reducedMotion,
      compactUpscroll: opts.compactUpscroll,
      startMs: opts.now,
      zipOutAtMs: -1,
    };
  }

  zipOut(now: number): void {
    if (!this.active || this.active.zipOutAtMs >= 0) return;
    this.active.zipOutAtMs = now;
  }

  hide(): void {
    this.active = null;
    showLayer(this.canvas, false);
    if (this.wasDirty) {
      this.ctx.clearRect(0, 0, this.vw, this.vh);
      this.wasDirty = false;
    }
  }

  get isActive(): boolean {
    return this.active !== null;
  }

  getTelemetry(): CutinTelemetry {
    return {
      renderMode: 'canvas',
      active: this.active !== null,
      milestone: this.active?.milestone ?? 0,
      line: this.active?.line ?? '',
      character: this.active?.character ?? null,
      layoutMode: this.lastLayout.mode,
      rect: { ...this.lastLayout.rect },
      stageRight: this.lastLayout.stageRight,
      overlapPx: this.lastLayout.overlapPx,
      domMutationsOnTrigger: 0,
    };
  }

  render(now: number, bpm: number): void {
    if (!this.active) {
      if (this.wasDirty) {
        this.ctx.clearRect(0, 0, this.vw, this.vh);
        this.wasDirty = false;
      }
      return;
    }

    const st = this.active;
    const elapsedMs = Math.max(0, now - st.startMs);
    const zipElapsed = st.zipOutAtMs >= 0 ? Math.max(0, now - st.zipOutAtMs) : -1;
    const layout = computeCutinLayout(this.vw, this.vh, this.stageRight);
    this.lastLayout = layout;
    const motion = computeCutinMotion(elapsedMs, st.durationMs, zipElapsed, st.reducedMotion, layout.rect.width);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.vw, this.vh);
    // v15.1.6 P1 fix: the slide-in starts at alpha 0 on its first frame, so only
    // motion.done (duration elapsed / zip-out finished) may end the cut-in.
    if (motion.done) {
      this.active = null;
      showLayer(this.canvas, false);
      this.wasDirty = false;
      return;
    }

    this.wasDirty = true;
    const { rect, mode } = layout;
    const idolOpacity = effectiveDancerOpacity(st.dancerOpacity, st.focusMode);
    const stripReady = Boolean(st.stripImg && st.stripImg.complete && st.stripImg.naturalWidth >= 1000);
    const fallbackReady = Boolean(st.fallbackImg && st.fallbackImg.complete && st.fallbackImg.naturalWidth >= 2);
    const visMode = resolveCutinVisualMode(stripReady, fallbackReady, st.compactUpscroll);

    ctx.save();
    // Clip strictly to the cut-in layout box so nothing can ever bleed onto the highway!
    ctx.beginPath();
    ctx.rect(rect.left, rect.top, rect.width + 64, rect.height);
    ctx.clip();

    ctx.globalAlpha = motion.alpha;
    ctx.translate(rect.left + motion.offsetX, rect.top);

    // 1. Skewed neon arcade ribbon
    const isMobile = mode === 'mobile';
    const ribLeft = isMobile ? 12 : 26;
    const ribTop = isMobile ? 10 : rect.height - 26 - 92;
    const ribW = Math.max(60, rect.width - ribLeft - (isMobile ? 4 : 0));
    const ribH = isMobile ? rect.height - 20 : 92;
    const skewTan = -Math.tan((14 * Math.PI) / 180);

    ctx.save();
    ctx.beginPath();
    // Parallelogram skewed around vertical center so bottom-left stays >= 0 inside rect
    const halfSkew = (ribH * 0.5) * Math.abs(skewTan);
    ctx.moveTo(ribLeft + halfSkew, ribTop);
    ctx.lineTo(ribLeft + ribW + halfSkew, ribTop);
    ctx.lineTo(ribLeft + ribW - halfSkew, ribTop + ribH);
    ctx.lineTo(ribLeft - halfSkew, ribTop + ribH);
    ctx.closePath();

    const grad = ctx.createLinearGradient(ribLeft, ribTop, ribLeft + ribW, ribTop + ribH * 0.25);
    grad.addColorStop(0, st.primary);
    grad.addColorStop(1, st.accent);
    ctx.save();
    ctx.globalAlpha = motion.alpha * (st.calmBackground ? 0.5 : 0.82);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Animated horizontal speedlines inside ribbon
    if (!st.calmBackground && !st.reducedMotion) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = motion.alpha * 0.34;
      ctx.fillStyle = '#ffffff';
      const shiftX = -((elapsedMs / 900) * 24) % 24;
      for (let y = ribTop + 6; y < ribTop + ribH; y += 18) {
        ctx.fillRect(ribLeft - 24 + shiftX, y, ribW + 48, 1.5);
      }
      ctx.restore();
    }

    // Crisp white 2px leading slash border
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ribLeft + halfSkew, ribTop);
    ctx.lineTo(ribLeft - halfSkew, ribTop + ribH);
    ctx.stroke();
    ctx.restore();

    // 2. Borderless 4-frame ping-pong portrait strip (or fallback portrait)
    if (idolOpacity > 0.001 && visMode !== 'text-only') {
      ctx.save();
      // Per-entrance portrait motion (glove-jab only; identity for every other entrance).
      const portraitMotion = computeCutinPortraitMotion(st.entrance, elapsedMs, st.durationMs, zipElapsed, st.reducedMotion, rect.width);
      // Drífa (staged) silent frost-stomp: vertical drop, non-uniform squash around the
      // portrait's bottom edge, and a glacier-blue frost crack. Identity for every other entrance.
      const frost = st.entrance === (FROST_STOMP.entrance as string) || (st.character as string) === 'drifa'
        ? computeFrostStompMotion(elapsedMs, st.durationMs, st.reducedMotion, zipElapsed)
        : null;
      let frostBox: { dx: number; dy: number; size: number } | null = null;
      if (frost && (frost.offsetY !== 0 || frost.scaleX !== 1 || frost.scaleY !== 1 || frost.crack !== 0)) {
        if (visMode === 'strip' && st.stripImg && stripReady) {
          const size = isMobile ? 112 : Math.min(220, rect.width);
          frostBox = { dx: rect.width - size - (isMobile ? 4 : 0), dy: isMobile ? -12 : rect.height - size, size };
        } else if (st.fallbackImg && fallbackReady) {
          const size = isMobile ? 96 : Math.min(200, rect.width);
          frostBox = { dx: rect.width - size - (isMobile ? 4 : 0), dy: isMobile ? -8 : rect.height - size, size };
        }
        if (frostBox) {
          const ax = frostBox.dx + frostBox.size / 2;
          const ay = frostBox.dy + frostBox.size;
          ctx.translate(0, frost.offsetY * frostBox.size);
          ctx.translate(ax, ay);
          ctx.scale(frost.scaleX, frost.scaleY);
          ctx.translate(-ax, -ay);
        }
      }
      if (portraitMotion.offsetX !== 0 || portraitMotion.scale !== 1) {
        ctx.translate(portraitMotion.offsetX, 0);
        if (portraitMotion.scale !== 1) {
          const anchorX = rect.width - (isMobile ? 4 : 0);
          const anchorY = isMobile ? 0 : rect.height;
          ctx.translate(anchorX, anchorY);
          ctx.scale(portraitMotion.scale, portraitMotion.scale);
          ctx.translate(-anchorX, -anchorY);
        }
      }
      ctx.globalAlpha = motion.alpha * idolOpacity;
      ctx.imageSmoothingEnabled = true;
      if (visMode === 'strip' && st.stripImg && stripReady) {
        const stepMs = cutinStepIntervalMs(bpm);
        const step = Math.floor(elapsedMs / Math.max(40, stepMs));
        const frameIdx = cutinPingPongFrame(step, st.reducedMotion);
        const cellW = Math.floor(st.stripImg.naturalWidth / 4);
        const cellH = st.stripImg.naturalHeight;
        if (isMobile) {
          const drawSize = 112;
          const dx = rect.width - drawSize - 4;
          const dy = -12;
          ctx.drawImage(st.stripImg, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawSize, drawSize);
        } else {
          const drawSize = Math.min(220, rect.width);
          const dx = rect.width - drawSize;
          const dy = rect.height - drawSize;
          ctx.drawImage(st.stripImg, frameIdx * cellW, 0, cellW, cellH, dx, dy, drawSize, drawSize);
        }
      } else if (st.fallbackImg && fallbackReady) {
        const drawSize = isMobile ? 96 : Math.min(200, rect.width);
        const dx = rect.width - drawSize - (isMobile ? 4 : 0);
        const dy = isMobile ? -8 : rect.height - drawSize;
        ctx.drawImage(st.fallbackImg, dx, dy, drawSize, drawSize);
      }
      ctx.restore();
      if (frost && frostBox && frost.crack > 0) {
        ctx.save();
        ctx.translate(rect.left + motion.offsetX, rect.top);
        ctx.globalAlpha = motion.alpha * idolOpacity * frost.crack;
        ctx.strokeStyle = FROST_STOMP.crackColor;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        const by = frostBox.dy + frostBox.size;
        const cxm = frostBox.dx + frostBox.size / 2;
        ctx.beginPath();
        for (let k = -2; k <= 2; k++) {
          const ex = cxm + k * frostBox.size * 0.16;
          ctx.moveTo(cxm, by);
          ctx.lineTo(ex, by - frostBox.size * (k % 2 ? 0.05 : 0.08));
          ctx.moveTo(ex, by - frostBox.size * (k % 2 ? 0.05 : 0.08));
          ctx.lineTo(ex + frostBox.size * 0.04, by - frostBox.size * 0.1);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Crisp arcade badge & callout copy (layered shadow, zero shadowBlur overhead)
    const copyX = isMobile ? 20 : 12;
    const badgeY = isMobile ? 33 : rect.height - 58;
    const lineY = isMobile ? 51 : rect.height - 38;
    const badgeText = `${st.milestone} COMBO!`;
    const lineText = st.line.toUpperCase();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Badge
    ctx.font = isMobile
      ? '900 18px "Orbitron", "Space Grotesk", system-ui, sans-serif'
      : '900 24px "Orbitron", "Space Grotesk", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(badgeText, copyX + 1.5, badgeY + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(badgeText, copyX, badgeY);

    // Callout line
    ctx.font = isMobile
      ? '800 11px "Space Grotesk", system-ui, sans-serif'
      : '800 13px "Space Grotesk", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.fillText(lineText, copyX + 1, lineY + 1.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lineText, copyX, lineY);

    ctx.restore();
  }
}
