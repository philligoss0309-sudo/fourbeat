/**
 * Staged visual-feedback view: side layer (FEVER words, comet accents, visualizer hook),
 * whole-cabinet jostle, crowd milestone jump. Mounted by main.ts.
 *
 * The side layer is a fixed, pointer-events:none canvas OUTSIDE #stage, so FEVER words,
 * comets and side fields never move with the cabinet jostle.
 */
import { TEAR_STRIP, tear } from './side-lights';
import { CabinetKick, SHAKE_SCALE, type FeelId, type ShakeLevel } from './feel';
import { showLayer } from './layer';
import { Pacer } from '../rules/pace';
import type { CharacterId } from '../dancers/characters';
import {
  FEVER_FADE_MS,
  FEVER_HOLD_MS,
  FEVER_SCALE_IN_MS,
  FEVER_WORD_ASSET,
  FEVER_WORD_CONTENT_BOX,
  FEVER_WORD_PILL_BOX,
  FeverMilestoneTracker,
  beatDistance,
  cabinetJostle,
  cometState,
  crowdJumpPx,
  feverEnvelope,
  feverLayoutMode,
  grooveFallbackBands,
  hitKickStrength,
  motionSuppressed,
  type MotionPrefs,
  type VfTier,
  type VisualizerBands,
} from './visual-feedback';
import { drawCometBurst, layoutComets, type CometSpec, type Rect } from './fever-comets';
import { makeVisualizerHook, type VisualizerDrawReport } from './side-visualizer';
import { VenueSides, venueMotion, type VenueSideReport } from './venue-sides';
import { SidebarStrobe, type SidebarStrobeReport } from './sidebar-strobe';
import type { PlayLook } from '../looks';
import { hasKit } from '../looks/kits';
import { drawBeside } from '../looks/worlds';
import { MENU_COLORS } from '../menu/menu-colors';
import type { NeonCrew } from './neon-crew';
import { CloudySidebars, cloudyClock, type CloudySidebarReport } from './cloudy-sidebars';


export interface VisualFeedbackDeps {
  app: HTMLElement;
  stage: HTMLElement;
  pads: HTMLElement;
  resolveAsset: (src: string) => string;
  character: () => CharacterId;
  prefs: () => MotionPrefs;
  /** 'buffer' | 'synth' when the music is in the Web Audio graph; otherwise groove fallback. */
  audioTap: () => { analyser: AnalyserNode | null; sampleRate: number; path: string };
  mode: () => string;
  /** Neon backup dancers and charms for the side gutters. */
  crew: NeonCrew;
  /** The look being played, for its share of the gutters. */
  look: () => PlayLook | null;
  feel: () => FeelId;
  shake: () => ShakeLevel;
  /** 0 to 1: how much of the show a Static boss holds. */
  torn?: () => number;
}

/** Static in the wiring: strips of the side art jump sideways and burn red until the signal is restored. */
function tearGutters(ctx: CanvasRenderingContext2D, view: { w: number; h: number; dpr: number }, stage: Rect, beat: number, torn: number): void {
  const { w, h, dpr } = view;
  const { right } = stage;
  for (const [x, width] of [[0, stage.left], [right, w - right]] as const) {
    if (width < 40) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, width, h);
    ctx.clip();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(255,48,72,${0.16 * torn})`;
    ctx.fillRect(x, 0, width, h);
    for (let y = 0; y < h; y += TEAR_STRIP) {
      const dx = tear(y, beat, torn);
      if (!dx) continue;
      ctx.globalCompositeOperation = 'copy';
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, width, TEAR_STRIP);
      ctx.clip();
      ctx.drawImage(ctx.canvas, x * dpr, y * dpr, width * dpr, TEAR_STRIP * dpr, x + dx, y, width, TEAR_STRIP);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(255,48,72,${0.5 * torn})`;
      ctx.fillRect(x, y, width, TEAR_STRIP);
      ctx.restore();
    }
    ctx.restore();
  }
}

interface FeverWord {
  side: 'left' | 'right' | 'mobile';
  img: { left: number; top: number; width: number; height: number };
  pill: Rect;
  clip: Rect;
  comets: CometSpec[];
}

const GAP_CABINET = 16;
const GAP_SCREEN = 12;
const GAP_CUTIN = 12;
const MOBILE_WORD_H = 22;

/** On a slow device the art beside the stage is drawn every so many frames. The notes never slow down. */
const SIDE_EVERY = [1, 2, 3] as const;

export class VisualFeedback {
  private pacer = new Pacer(SIDE_EVERY.length);
  private sideTick = 0;
  private lastFrameAt = 0;
  /** How many frames each drawing of the side art stays up. */
  get sideEvery(): number {
    return SIDE_EVERY[this.pacer.step]!;
  }
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private wordImg = new Image();
  private tracker = new FeverMilestoneTracker();
  private feverStart = -1;
  private feverMilestone = 0;
  private milestoneKickAt = -1;
  private crowdJumpAt = -1;
  private hitKickAt = -1;
  private hitStrength = 0;
  private lastCombo = 0;
  private kick = new CabinetKick();
  private venue: VenueSides;
  private strobe: SidebarStrobe;
  private cloudy = new CloudySidebars();
  get cloudyReport(): CloudySidebarReport | null {
    return this.cloudy.report;
  }
  get strobeReport(): SidebarStrobeReport | null {
    return this.strobe.report;
  }
  get venueReport(): VenueSideReport | null {
    return this.venue.report;
  }
  private lastOffset = { x: 0, y: 0 };
  private cachedStageRect: Rect | null = null;
  private cachedPadsRect: Rect | null = null;
  private cachedLayoutKey = '';
  private cachedWords: FeverWord[] | null = null;
  private layerDirty = false;
  get jostleOffset(): { x: number; y: number } {
    return { ...this.lastOffset };
  }
  private freq = new Uint8Array(512);
  private smooth: VisualizerBands = { bass: 0, mid: 0, high: 0 };
  private visualizerHook: VisualizerHook | null = null;
  readonly log: Array<{ t: number; kind: string; detail?: unknown }> = [];

  constructor(private deps: VisualFeedbackDeps) {
    const c = document.createElement('canvas');
    c.id = 'vf-side-layer';
    c.className = 'vf-side-layer';
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    this.canvas = c;
    this.ctx = c.getContext('2d');
    showLayer(c, false);
    this.wordImg.decoding = 'async';
    this.wordImg.src = deps.resolveAsset(FEVER_WORD_ASSET);
    this.visualizerHook = makeVisualizerHook(
      () => {
        const st = this.cachedStageRect ?? rectOf(this.deps.stage, this.lastOffset.y, this.lastOffset.x);
        return cutinRect(st);
      },
      deps.resolveAsset,
      (r) => {
        this.visualizerReport = r;
      },
    );
    this.venue = new VenueSides(deps.resolveAsset);
    this.strobe = new SidebarStrobe();
    deps.stage.classList.add('vf-cabinet');
    deps.pads.classList.add('vf-cabinet');
  }

  /** Swap point for the lower-side visualizer drawing, once the revised art and spec arrive. */
  setVisualizerHook(hook: VisualizerHook | null): void {
    this.visualizerHook = hook;
  }

  onJudge(ev: { name: string; combo: number; broken: number }, chartTime: number, bpm: number, firstBeat: number, now: number, chord = false): void {
    this.kick.onJudge(this.deps.feel(), ev, chord, now);
    if (ev.name === 'miss') {
      if (ev.broken > 0 || ev.combo === 0) this.onBreak();
      return;
    }
    if (ev.name === 'perfect' || ev.name === 'great') {
      const s = hitKickStrength(ev.name, beatDistance(chartTime, bpm, firstBeat));
      if (s > 0) {
        this.hitKickAt = now;
        this.hitStrength = s;
      }
    }
    const m = this.tracker.onCombo(ev.combo);
    this.lastCombo = ev.combo;
    if (m) {
      this.feverStart = now;
      this.feverMilestone = m;
      this.milestoneKickAt = now;
      this.crowdJumpAt = now;
      this.log.push({ t: now, kind: 'fever', detail: m });
    }
  }

  onBreak(): void {
    this.tracker.onBreak();
    this.lastCombo = 0;
    // Drop the milestone jump if the combo falls under the milestone.
    this.crowdJumpAt = -1;
    this.feverStart = -1;
  }

  reset(): void {
    this.tracker.reset();
    this.feverStart = -1;
    this.milestoneKickAt = -1;
    this.crowdJumpAt = -1;
    this.hitKickAt = -1;
    this.kick.reset();
    this.lastCombo = 0;
    this.clearCabinet();
    this.clearLayer();
  }

  /** Called once per animation frame while playing (and on pause/stop to settle). */
  frame(f: {
    now: number;
    chartTime: number;
    bpm: number;
    firstBeat: number;
    tier: VfTier;
    grooveHalf: number;
    playing: boolean;
    introHold: boolean;
    combo: number;
  }): void {
    const prefs = this.deps.prefs();
    const beat = 60 / Math.max(1, f.bpm);
    const beatPos = Math.max(0, f.chartTime - f.firstBeat) / beat;
    const gpos = beatPos * f.grooveHalf;
    const groovePhase = gpos - Math.floor(gpos);

    if (f.combo < this.lastCombo && f.combo === 0) this.onBreak();

    const active = f.playing && !f.introHold;
    const off = cabinetJostle({
      prefs,
      playing: active,
      groovePhase,
      tier: f.tier,
      milestoneElapsedMs: this.milestoneKickAt >= 0 ? f.now - this.milestoneKickAt : -1,
      hitElapsedMs: this.hitKickAt >= 0 ? f.now - this.hitKickAt : -1,
      hitStrength: this.hitStrength,
    });
    if (active && !motionSuppressed(prefs) && this.deps.feel() === 'heavy') {
      const kick = this.kick.offset(f.now);
      const much = SHAKE_SCALE[this.deps.shake()];
      off.x += kick.x * much;
      off.y += kick.y * much;
    }
    this.applyCabinet(off);
    this.crowdJump = crowdJumpPx(this.crowdJumpAt >= 0 ? f.now - this.crowdJumpAt : -1, prefs);
    this.drawLayer(f.now, active, prefs, groovePhase, f.tier, f.chartTime, f.bpm);
  }

  crowdJump = 0;

  private applyCabinet(off: { x: number; y: number }): void {
    if (off.x === this.lastOffset.x && off.y === this.lastOffset.y) return;
    this.lastOffset = { x: off.x, y: off.y };
    const t = off.x === 0 && off.y === 0 ? '' : 'translate(' + off.x.toFixed(2) + 'px,' + off.y.toFixed(2) + 'px)';
    this.deps.stage.style.transform = t;
    this.deps.pads.style.transform = t;
  }

  private clearCabinet(): void {
    this.applyCabinet({ x: 0, y: 0 });
  }

  private clearLayer(): void {
    const ctx = this.ctx;
    if (ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.layerDirty = false;
    showLayer(this.canvas, false);
  }

  private sizeCanvas(needed: boolean): { w: number; h: number; dpr: number } {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!needed) return { w, h, dpr };
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  }

  private drawLayer(now: number, active: boolean, prefs: MotionPrefs, groovePhase: number, tier: VfTier, chartTime: number, bpm: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const screen = this.deps.app.dataset.screen;
    if (screen !== 'play' || !active) {
      if (this.layerDirty) this.clearLayer();
      this.telemetry = { fever: null, words: [], comets: 0 };
      this.pacer.rest();
      this.lastFrameAt = 0;
      return;
    }
    // Phones draw almost nothing here, so there is nothing to save. A long gap is a hidden tab, not a slow frame.
    if (this.lastFrameAt && now - this.lastFrameAt < 500 && feverLayoutMode(window.innerWidth) === 'desktop') this.pacer.add(now - this.lastFrameAt);
    this.lastFrameAt = now;
    this.sideTick += 1;
    const mode = feverLayoutMode(window.innerWidth);
    const elapsed = this.feverStart >= 0 ? now - this.feverStart : -1;
    const env = feverEnvelope(elapsed, prefs);
    // Phones only draw here while the FEVER words are up, so the canvas gets its pixels then.
    const { w, h, dpr } = this.sizeCanvas(mode === 'desktop' || (env.visible && !prefs.focusMode));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const layoutKey = `${w}x${h}|${screen}|${mode}`;
    if (this.cachedLayoutKey !== layoutKey || !this.cachedStageRect || !this.cachedPadsRect || !this.cachedWords) {
      this.cachedStageRect = rectOf(this.deps.stage, this.lastOffset.y, this.lastOffset.x);
      this.cachedPadsRect = rectOf(this.deps.pads, this.lastOffset.y, this.lastOffset.x);
      this.cachedLayoutKey = layoutKey;
      this.cachedWords = this.layoutWords(mode, w, h, this.cachedStageRect, this.cachedPadsRect);
      ctx.clearRect(0, 0, w, h);
    } else if (mode === 'desktop' && this.layerDirty && this.sideTick % this.sideEvery) {
      return;
    } else if (mode === 'desktop') {
      // Clear only the two side gutters (skip the center cabinet strip)
      ctx.clearRect(0, 0, Math.ceil(this.cachedStageRect.left), h);
      const rx = Math.floor(this.cachedStageRect.right);
      ctx.clearRect(rx, 0, Math.max(0, w - rx), h);
    } else if (this.layerDirty) {
      ctx.clearRect(0, 0, w, h);
    }
    this.layerDirty = mode === 'desktop';
    if (mode === 'desktop' || (env.visible && !prefs.focusMode)) showLayer(this.canvas, true);
    const stageRect = this.cachedStageRect;
    const words = this.cachedWords;

    const character = this.deps.character();
    const cClock = cloudyClock(chartTime, bpm);
    const cStill = Boolean(prefs.calmBackground || prefs.reducedMotion);
    const cloudyOn = w > 960 && !prefs.focusMode;

    const look = cloudyOn ? this.deps.look() : null;
    if (look) {
      const [c1, c2] = MENU_COLORS[character];
      const beat = (chartTime * bpm) / 60;
      drawBeside(ctx, look.id, 0, stageRect.left, c1, c2, beat, cStill);
      drawBeside(ctx, look.id, stageRect.right, w - stageRect.right, c1, c2, beat, cStill);
      look.sideBack(ctx, { w, h }, stageRect);
    }

    // Cloudy gameplay sidebar splashes (existing 3 + added 2 gap splashes per side, motifs, fan/prop spectra).
    if (cloudyOn) {
      this.cloudy.drawBackdrop({
        ctx,
        viewport: { w, h },
        stage: stageRect,
        character,
        tier,
        prefs,
        clock: cClock,
        anchors: this.venue.anchors,
        solid: look !== null && hasKit(look.id),
      });
    } else {
      this.cloudy.report = null;
    }

    // Review build: character side props + gutter venue figures (upper gutters), under the visualizer and FEVER.
    this.venue.draw({
      ctx,
      viewport: { w, h },
      stage: stageRect,
      cutin: mode === 'desktop' ? cutinRect(stageRect) : null,
      words,
      character: this.deps.character(),
      prefs,
      tier,
      desktop: mode === 'desktop',
      motion: venueMotion({
        prefs,
        groovePhase,
        tier,
        hitElapsedMs: this.hitKickAt >= 0 ? now - this.hitKickAt : -1,
        hitStrength: this.hitStrength,
        milestoneElapsedMs: this.milestoneKickAt >= 0 ? now - this.milestoneKickAt : -1,
        crowdJumpPx: this.crowdJump,
      }),
      onDrawRim: cloudyOn
        ? (ev) =>
            this.cloudy.drawVenueRimFlash({
              ctx: ev.ctx,
              img: ev.img,
              x: ev.x,
              y: ev.y,
              w: ev.w,
              h: ev.h,
              character,
              kind: ev.kind,
              side: ev.side,
              idx: ev.idx,
              tier,
              clock: cClock,
              still: cStill,
              dpr,
            })
        : undefined,
    });

    // Lower-side visualizer: plumbing only (hook). Desktop/Steam Deck only, hidden in Focus.
    if (this.visualizerHook && mode === 'desktop' && !prefs.focusMode) {
      const bands = this.readBands(prefs, groovePhase, tier);
      this.visualizerHook({
        ctx,
        viewport: { w, h },
        stage: stageRect,
        character,
        bands,
        prefs,
        tier,
        words,
        onBarCapTick: cloudyOn
          ? (ev) =>
              this.cloudy.drawBarCapTick({
                ctx: ev.ctx,
                character,
                barIndex: ev.barIndex,
                dx: ev.dx,
                dy: ev.dy,
                dw: ev.dw,
                tier,
                clock: cClock,
                still: cStill,
                dpr,
              })
          : undefined,
      });
    }

    const feverForStrobe = env;

    // Sidebar strobe (staged v4 look): faint underwater copies first, then sharp emblems, faint copies sit over the visualizer bars; FEVER words stay on top.
    this.strobe.draw({
      ctx,
      viewport: { w, h },
      stage: stageRect,
      character: this.deps.character(),
      prefs,
      desktop: mode === 'desktop',
      now,
      words,
      feverAlpha: feverForStrobe.visible ? feverForStrobe.alpha : 0,
      tier: cloudyOn ? tier : undefined,
    });

    if (cloudyOn) this.deps.crew.sides(ctx, { w, h }, stageRect, dpr);
    else this.deps.crew.noGutter();
    if (look) {
      look.sideFront(ctx, { w, h }, stageRect);
    }

    const torn = cloudyOn && !cStill ? (this.deps.torn?.() ?? 0) : 0;
    if (torn > 0.01) tearGutters(ctx, { w, h, dpr }, stageRect, (chartTime * bpm) / 60, torn);

    if (!env.visible || prefs.focusMode) {
      this.telemetry = { fever: null, words: [], comets: 0 };
      if (!this.layerDirty) showLayer(this.canvas, false);
      return;
    }
    this.layerDirty = true;
    const imgReady = this.wordImg.complete && this.wordImg.naturalWidth > 2;
    let cometDrawn = 0;
    const burst = cometState(elapsed - FEVER_SCALE_IN_MS, prefs, env.visible);
    for (const word of words) {
      if (imgReady) {
        ctx.save();
        ctx.globalAlpha = env.alpha;
        const cx = word.img.left + word.img.width / 2;
        const cy = word.img.top + word.img.height / 2;
        ctx.translate(cx, cy);
        ctx.scale(env.scale, env.scale);
        ctx.drawImage(this.wordImg, -word.img.width / 2, -word.img.height / 2, word.img.width, word.img.height);
        ctx.restore();
      }
      if (burst.active) {
        cometDrawn += drawCometBurst({ ctx, comets: word.comets, state: burst, mode, clip: word.clip });
      }
    }
    this.telemetry = {
      fever: { milestone: this.feverMilestone, elapsedMs: Math.round(elapsed), alpha: env.alpha, scale: env.scale, still: env.still },
      words: words.map((x) => ({ side: x.side, pill: roundRect(x.pill), clip: roundRect(x.clip) })),
      comets: cometDrawn,
      cometProgress: burst.active ? burst.progress : null,
    };
    void FEVER_HOLD_MS;
    void FEVER_FADE_MS;
  }

  telemetry: Record<string, unknown> | null = null;
  visualizerReport: VisualizerDrawReport | null = null;

  private layoutWords(mode: 'desktop' | 'mobile', w: number, h: number, stage: Rect, pads: Rect): FeverWord[] {
    const P = FEVER_WORD_PILL_BOX;
    const C = FEVER_WORD_CONTENT_BOX;
    const pillAspect = (P.x1 - P.x0) / (P.y1 - P.y0);
    const mk = (side: FeverWord['side'], pill: Rect, clip: Rect): FeverWord => {
      const scale = pill.right - pill.left > 0 ? (pill.right - pill.left) / (P.x1 - P.x0) : 0;
      const img = { left: pill.left - P.x0 * scale, top: pill.top - P.y0 * scale, width: P.srcW * scale, height: P.srcH * scale };
      void C;
      return { side, img, pill, clip, comets: layoutComets({ mode, side, pill }) };
    };
    if (mode === 'mobile') {
      const pillH = MOBILE_WORD_H; // pill (letters + plate) about 22 px tall
      const pillW = pillH * pillAspect;
      const topBand = pads.top + 2;
      const pill: Rect = { left: (w - pillW) / 2, top: topBand + 3, right: (w + pillW) / 2, bottom: topBand + 3 + pillH };
      const glyph = document.querySelector('.pad span');
      const glyphOffset = glyph ? glyph.getBoundingClientRect().top - this.deps.pads.getBoundingClientRect().top : 30;
      const clip: Rect = { left: 2, top: pads.top, right: w - 2, bottom: Math.max(pads.top + 4, pads.top + glyphOffset - 2) };
      return [mk('mobile', pill, clip)];
    }
    const out: FeverWord[] = [];
    const leftW = stage.left;
    const rightStart = stage.right;
    const rightW = w - stage.right;
    // Left gutter: centered, vertically centered beside the cabinet.
    {
      const avail = leftW - GAP_CABINET - GAP_SCREEN;
      const pillW = Math.max(40, Math.min(avail * 0.86, 250));
      const pillH = pillW / pillAspect;
      const cx = leftW / 2;
      const cy = (stage.top + stage.bottom) / 2;
      const pill: Rect = { left: cx - pillW / 2, top: cy - pillH / 2, right: cx + pillW / 2, bottom: cy + pillH / 2 };
      const clip: Rect = { left: 0, top: 0, right: stage.left - GAP_CABINET, bottom: h };
      if (avail > 60) out.push(mk('left', pill, clip));
    }
    // Right gutter: upper right, above the cut-in; otherwise below it.
    {
      const avail = rightW - GAP_CABINET - GAP_SCREEN;
      const pillW = Math.max(40, Math.min(avail * 0.86, 250));
      const pillH = pillW / pillAspect;
      const contentPad = pillH * ((FEVER_WORD_PILL_BOX.y0 - FEVER_WORD_CONTENT_BOX.y0) / (FEVER_WORD_PILL_BOX.y1 - FEVER_WORD_PILL_BOX.y0));
      const cutin = cutinRect(stage);
      const cx = rightStart + rightW / 2;
      let cy = (stage.top + cutin.top - GAP_CUTIN) / 2;
      let fits = cy - pillH / 2 - contentPad >= GAP_SCREEN;
      if (!fits) {
        cy = cutin.bottom + GAP_CUTIN + contentPad + pillH / 2 + 40;
        fits = true;
      }
      const pill: Rect = { left: cx - pillW / 2, top: cy - pillH / 2, right: cx + pillW / 2, bottom: cy + pillH / 2 };
      const clip: Rect = { left: stage.right + GAP_CABINET, top: 0, right: w, bottom: h };
      // Keep comets off the cut-in: clip vertically to the band the word sits in.
      if (pill.bottom < cutin.top) clip.bottom = cutin.top - GAP_CUTIN;
      else clip.top = cutin.bottom + GAP_CUTIN;
      if (avail > 60) out.push(mk('right', pill, clip));
    }
    return out;
  }

  private readBands(prefs: MotionPrefs, groovePhase: number, tier: VfTier): VisualizerBands & { source: string } {
    if (prefs.calmBackground || prefs.reducedMotion) return { ...this.smooth, source: 'still' };
    const mode = this.deps.mode();
    const tap = mode === 'youtube' || mode === 'soundcloud' ? { analyser: null, sampleRate: 48000, path: 'iframe' } : this.deps.audioTap();
    let target: VisualizerBands;
    let source = 'groove';
    if (tap.analyser) {
      const a = tap.analyser;
      if (this.freq.length !== a.frequencyBinCount) this.freq = new Uint8Array(a.frequencyBinCount);
      a.getByteFrequencyData(this.freq);
      const hz = tap.sampleRate / a.fftSize;
      const band = (lo: number, hi: number) => {
        const i0 = Math.max(0, Math.floor(lo / hz));
        const i1 = Math.min(this.freq.length - 1, Math.ceil(hi / hz));
        let s = 0;
        for (let i = i0; i <= i1; i++) s += this.freq[i]!;
        return s / Math.max(1, i1 - i0 + 1) / 255;
      };
      target = { bass: band(30, 160), mid: band(160, 2000), high: band(2000, 8000) };
      source = 'analyser';
    } else {
      target = grooveFallbackBands(groovePhase, tier);
    }
    const k = 0.35;
    this.smooth = {
      bass: this.smooth.bass + (target.bass - this.smooth.bass) * k,
      mid: this.smooth.mid + (target.mid - this.smooth.mid) * k,
      high: this.smooth.high + (target.high - this.smooth.high) * k,
    };
    return { ...this.smooth, source };
  }
}

export interface VisualizerHookInput {
  ctx: CanvasRenderingContext2D;
  viewport: { w: number; h: number };
  stage: Rect;
  character: CharacterId;
  bands: VisualizerBands & { source: string };
  prefs: MotionPrefs;
  tier: VfTier;
  words: ReadonlyArray<{ side: string; pill: Rect }>;
  onBarCapTick?: (ev: { ctx: CanvasRenderingContext2D; barIndex: number; dx: number; dy: number; dw: number }) => void;
}
export type VisualizerHook = (input: VisualizerHookInput) => void;

function rectOf(el: Element, dy = 0, dx = 0): Rect {
  const b = el.getBoundingClientRect();
  return { left: b.left - dx, top: b.top - dy, right: b.right - dx, bottom: b.bottom - dy };
}

/** Desktop cut-in box, from the cut-in renderer's telemetry when available, else the spec estimate. */
function cutinRect(stage: Rect): Rect {
  const dbg = (window as unknown as { __fourbeatDebug?: { cutin?: { rect?: { left: number; top: number; right: number; bottom: number } } } }).__fourbeatDebug;
  const r = dbg?.cutin?.rect;
  // Review build: lastLayout is the mobile HUD band until the first cut-in renders; ignore it on desktop.
  const layoutMode = (dbg?.cutin as { layoutMode?: string } | undefined)?.layoutMode;
  if (r && r.bottom > r.top && layoutMode !== 'mobile' && window.innerWidth > 960) return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  const mid = (stage.top + stage.bottom) / 2;
  return { left: stage.right + 4, top: mid - 110, right: window.innerWidth - 12, bottom: mid + 110 };
}

function roundRect(r: Rect): Rect {
  return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) };
}
