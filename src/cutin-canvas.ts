import type { CharacterId } from './characters';
import {
  cutinPingPongFrame,
  cutinStepIntervalMs,
  resolveCutinVisualMode,
} from './v15';
import { effectiveDancerOpacity } from './settings';
import type { ComboCheerEvent } from './v13_1';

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

interface ActiveCutinState {
  milestone: number;
  line: string;
  character: CharacterId;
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
  private wasDirty = false;
  private lastLayout: CutinLayout = computeCutinLayout(1280, 800, 972);

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not supported for combo cut-in');
    this.ctx = ctx;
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
    const targetW = Math.floor(vw * dpr);
    const targetH = Math.floor(vh * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.lastLayout = computeCutinLayout(this.vw, this.vh, this.stageRight);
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
    this.active = {
      milestone: cheer.milestone,
      line: cheer.line,
      character: cheer.character,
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
