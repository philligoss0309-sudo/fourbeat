/**
 * Menu broadcast ticker bands and Geometry Wars 2-style menu side equalizers.
 * - Desktop (side gutters >= 40px): full-height GW2 side equalizers between top and bottom tickers
 *   (left leans cyan, right leans magenta), no bar clusters or IDLE/CHORUS captions.
 * - Phone portrait (no side gutters, portrait): small GW2 plasma trace at the right end of each
 *   ticker band, staying off the brand, choices, and crawl.
 * - Phone landscape: clean ticker bands only (no plasma trace).
 * - Reduced motion / Calm Background: holds the quiet still frame and stops crawl motion.
 * - Motion is drawn quiet-to-chorus (no menu music bed exists); chorus preview ramps energy up
 *   from quiet (0.16) to chorus (0.88) and pulses gently with the previewed track's BPM.
 *
 * Perf-optimized for older PCs: cached layout rects (zero per-frame getBoundingClientRect),
 * reused ImageData plasma buffers at 1/6 res refreshed at ~30 Hz with hoisted y-trig,
 * 3-pass additive bloom replacing 88 per-frame shadowBlur strokes, and cached 32x32 light halo sprites.
 */

export interface MenuTickerInput {
  mode: 'synth' | 'youtube' | 'soundcloud';
  trackTitle: string;
  trackSubtitle: string;
  characterName: string;
  difficulty: string;
  youtubeLabel?: string;
}

export interface MenuTickerCopy {
  top: string;
  bottom: string;
}

export function menuTickerCopy(input: MenuTickerInput): MenuTickerCopy {
  if (input.mode === 'youtube') {
    const ytName = (input.youtubeLabel || 'YOUTUBE PLAYLIST').trim().toUpperCase();
    return {
      top: `YOU ARE LISTENING TO THIS PLAYLIST    ◆    ${ytName}    ◆    YOUTUBE    ◆    `,
      bottom: 'PLAYLIST LINKS PLAY THE WHOLE LIST    ◆    FOURBEAT    ◆    FOUR LANES. ANY SONG.    ◆    ',
    };
  }
  const title = input.trackTitle.trim().toUpperCase();
  const sub = input.trackSubtitle.trim().toUpperCase();
  const ch = input.characterName.trim().toUpperCase();
  const diff = input.difficulty.trim().toUpperCase();
  const modeLabel = input.mode === 'soundcloud' ? 'SOUNDCLOUD' : 'INSTANT PLAY';
  return {
    top: `THIS SONG IS PLAYING    ◆    ${title}    ◆    ${sub}    ◆    ${ch}    ◆    `,
    bottom: `FOUR LANES. ANY SONG.    ◆    ${modeLabel}    ◆    SELECTED: ${title}    ◆    ${diff}    ◆    `,
  };
}

const CYAN = [46, 233, 255] as const;
const PINK = [255, 61, 138] as const;
const CORE = [236, 250, 255] as const;

type Rgb = readonly [number, number, number];

function colStr(c: Rgb, a: number): string {
  const k = a <= 0 ? 0 : a >= 1 ? 1 : a;
  return `rgba(${c[0]},${c[1]},${c[2]},${k.toFixed(3)})`;
}

export interface MenuEqualizerDeps {
  app: HTMLElement;
  shell: HTMLElement;
  topTicker: HTMLElement;
  botTicker: HTMLElement;
  topMeter: HTMLCanvasElement;
  botMeter: HTMLCanvasElement;
  isReducedMotion: () => boolean;
  isChorusActive: () => boolean;
  chorusBpm: () => number;
  /** The stage menu draws its own grid and level bars, so only the ticker is still ours. */
  tickerOnly?: boolean;
}

interface PlasmaSlot {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  img: ImageData | null;
  pw: number;
  ph: number;
}

interface CachedLayout {
  W: number;
  H: number;
  leftW: number;
  rightX: number;
  rightW: number;
  y0: number;
  gh: number;
  hasGutters: boolean;
  isPhonePortrait: boolean;
}

export class MenuEqualizers {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private plasmaL: PlasmaSlot;
  private plasmaR: PlasmaSlot;
  private haloSprites = new Map<string, HTMLCanvasElement>();
  private layout: CachedLayout | null = null;
  private plasmaFrame = 0;
  private raf = 0;
  private lastMs = 0;
  private simT = 0;
  private energy = 0.16;
  private running = false;

  constructor(private deps: MenuEqualizerDeps) {
    const c = document.createElement('canvas');
    c.id = 'menu-eq-layer';
    c.className = 'menu-eq-layer menu-only';
    c.setAttribute('aria-hidden', 'true');
    deps.app.insertBefore(c, deps.shell);
    this.canvas = c;
    this.ctx = c.getContext('2d');
    const mkSlot = (): PlasmaSlot => {
      const pc = document.createElement('canvas');
      return { canvas: pc, ctx: pc.getContext('2d'), img: null, pw: 0, ph: 0 };
    };
    this.plasmaL = mkSlot();
    this.plasmaR = mkSlot();
  }

  private haloSprite(c: Rgb): HTMLCanvasElement {
    const key = `${c[0]},${c[1]},${c[2]}`;
    let sp = this.haloSprites.get(key);
    if (!sp) {
      sp = document.createElement('canvas');
      sp.width = sp.height = 32;
      const g = sp.getContext('2d');
      if (g) {
        const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        gr.addColorStop(0, colStr(c, 0.9));
        gr.addColorStop(0.35, colStr(c, 0.35));
        gr.addColorStop(1, colStr(c, 0));
        g.fillStyle = gr;
        g.fillRect(0, 0, 32, 32);
      }
      this.haloSprites.set(key, sp);
    }
    return sp;
  }

  private measureLayout(): CachedLayout {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const shellRect = this.deps.shell.getBoundingClientRect();
    const topRect = this.deps.topTicker.getBoundingClientRect();
    const botRect = this.deps.botTicker.getBoundingClientRect();
    const leftW = Math.floor(shellRect.left);
    const rightX = Math.ceil(shellRect.right);
    const rightW = Math.max(0, W - rightX);
    const hasGutters = H > 500 && leftW >= 40 && rightW >= 40;
    const isPhonePortrait = !hasGutters && H > W && W <= 720;
    const y0 = Math.max(0, Math.floor(topRect.bottom));
    const y1 = Math.min(H, Math.ceil(botRect.top));
    const gh = Math.max(0, y1 - y0);
    const lay: CachedLayout = { W, H, leftW, rightX, rightW, y0, gh, hasGutters, isPhonePortrait };
    this.layout = lay;
    return lay;
  }

  sync(): void {
    const onMenu = this.deps.app.dataset.screen === 'menu';
    if (!onMenu) {
      this.stop();
      return;
    }
    this.layout = null;
    this.plasmaFrame = 0;
    const reduced = this.deps.isReducedMotion();
    const stillVal = reduced ? '1' : '0';
    if (this.deps.app.dataset.tickerStill !== stillVal) this.deps.app.dataset.tickerStill = stillVal;
    if (this.deps.tickerOnly) return;
    if (reduced) {
      this.stop(false);
      this.energy = 0.16;
      this.renderFrame(0.16, 0, true);
      return;
    }
    if (!this.running) {
      this.running = true;
      this.lastMs = performance.now();
      this.loop(this.lastMs);
    }
  }

  stop(clear = true): void {
    this.running = false;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (clear && this.ctx) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  /** Trigger a redraw on layout resize (e.g., viewport change or orientation flip). */
  resize(): void {
    this.layout = null;
    this.plasmaFrame = 0;
    if (this.deps.app.dataset.screen !== 'menu' || this.deps.tickerOnly) return;
    if (this.deps.isReducedMotion()) {
      this.renderFrame(0.16, 0, true);
    }
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    if (this.deps.app.dataset.screen !== 'menu') {
      this.stop();
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.lastMs) / 1000));
    this.lastMs = now;

    const chorus = this.deps.isChorusActive();
    const targetEnergy = chorus ? 0.88 : 0.16;
    const rate = chorus ? 3.2 : 2.6;
    this.energy += (targetEnergy - this.energy) * Math.min(1, dt * rate);

    const bpm = this.deps.chorusBpm() || 128;
    const pulseMul = chorus ? bpm / 128 : 1;
    this.simT += dt * pulseMul;

    const e = chorus
      ? Math.max(0.76, Math.min(0.96, this.energy + 0.06 * Math.sin(this.simT * (bpm / 60) * Math.PI)))
      : this.energy;

    this.renderFrame(e, this.simT, false);
    this.raf = requestAnimationFrame(this.loop);
  };

  private renderFrame(energy: number, t: number, forcePlasma: boolean): void {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let lay = this.layout;
    if (!lay || lay.W !== W || lay.H !== H) {
      lay = this.measureLayout();
      forcePlasma = true;
    }

    const meterVal = lay.isPhonePortrait ? '1' : '0';
    if (this.deps.app.dataset.tickerMeter !== meterVal) this.deps.app.dataset.tickerMeter = meterVal;

    const updatePlasma = forcePlasma || (this.plasmaFrame++ & 1) === 0;

    if (this.ctx) {
      const pw = Math.round(W * dpr);
      const ph = Math.round(H * dpr);
      if (this.canvas.width !== pw || this.canvas.height !== ph) {
        this.canvas.width = pw;
        this.canvas.height = ph;
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (lay.hasGutters && lay.gh > 40) {
        // Clear only the two gutter strips (skip center menu column)
        this.ctx.clearRect(0, lay.y0, lay.leftW, lay.gh);
        this.ctx.clearRect(lay.rightX, lay.y0, lay.rightW, lay.gh);
        this.drawGutter(this.ctx, 0, lay.y0, lay.leftW, lay.gh, 'L', energy, t, this.plasmaL, updatePlasma);
        this.drawGutter(this.ctx, lay.rightX, lay.y0, lay.rightW, lay.gh, 'R', energy, t, this.plasmaR, updatePlasma);
      } else {
        this.ctx.clearRect(0, 0, W, H);
      }
    }

    if (lay.isPhonePortrait) {
      this.drawPhoneMeter(this.deps.topMeter, energy, t, CYAN, dpr);
      this.drawPhoneMeter(this.deps.botMeter, energy, t + 0.4, CYAN, dpr);
    }
  }

  private drawGutter(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    w: number,
    h: number,
    side: 'L' | 'R',
    energy: number,
    t: number,
    slot: PlasmaSlot,
    updatePlasma: boolean,
  ): void {
    const primary = side === 'L' ? CYAN : PINK;
    const secondary = side === 'L' ? PINK : CYAN;
    const innerX = side === 'L' ? w - 8 : 8;

    // 1. Domain-warped marbled plasma field on a 1/6-res reused ImageData buffer (~30 Hz refresh).
    const scale = 8;
    const pw = Math.max(16, Math.ceil(w / scale));
    const ph = Math.max(32, Math.ceil(h / scale));
    let mustBake = updatePlasma || !slot.img;
    if (slot.pw !== pw || slot.ph !== ph) {
      slot.canvas.width = pw;
      slot.canvas.height = ph;
      slot.pw = pw;
      slot.ph = ph;
      slot.img = slot.ctx ? slot.ctx.createImageData(pw, ph) : null;
      mustBake = true;
    }
    if (mustBake && slot.ctx && slot.img) {
      const data = slot.img.data;
      const drift = t * (0.18 + 0.35 * energy);
      const pulse = 0.85 + 0.15 * Math.sin(t * (0.7 + 1.4 * energy));
      const sidePhase = side === 'L' ? 0 : 1.7;
      const dim = energy < 0.35 ? 0.96 : 1;
      const invW1 = 1 / Math.max(1, w - 1);
      const edgeExp = -(3.4 - 1.1 * energy);
      const pAmtBase = 0.2 + 0.42 * energy;
      const dAmtBase = 0.05 + 0.1 * energy;
      const rAmtBase = 0.1 + 0.28 * energy;
      const eAmtBase = (0.16 + 0.42 * energy) * pulse;
      const cAmtBase = 0.04 + 0.12 * energy;
      const rc0 = secondary[0] * 0.65 + primary[0] * 0.35;
      const rc1 = secondary[1] * 0.65 + primary[1] * 0.35;
      const rc2 = secondary[2] * 0.65 + primary[2] * 0.35;
      const isLeft = side === 'L';

      for (let py = 0; py < ph; py++) {
        const y = (py + 0.5) * scale;
        const warp = Math.sin(y * 0.018 + drift * 1.3) * (10 + 16 * energy);
        const mix = 0.5 + 0.5 * Math.sin(y * 0.012 + drift * 0.4 + sidePhase);
        const pc0 = primary[0] * (1 - 0.45 * mix) + secondary[0] * (0.45 * mix);
        const pc1 = primary[1] * (1 - 0.45 * mix) + secondary[1] * (0.45 * mix);
        const pc2 = primary[2] * (1 - 0.45 * mix) + secondary[2] * (0.45 * mix);
        const dyMid = y - h * 0.5;
        const dyMid2 = dyMid * dyMid;
        // Hoist y-only trig out of inner x loop
        const sinY1 = Math.sin((y - warp * 0.4) * 0.022 - drift * 0.8);
        const sinY2 = Math.sin((y * 0.8 + warp) * 0.037 + drift * 0.6);
        const rowOff = py * pw;

        for (let px = 0; px < pw; px++) {
          const x = (px + 0.5) * scale;
          const u = isLeft ? (w - 1 - x) * invW1 : x * invW1;
          const fall = Math.max(0.15, Math.min(1, 1.15 - u * 0.85));
          const dxIn = x - innerX;

          let p =
            Math.sin((x + warp) * 0.028 + drift) +
            sinY1 +
            Math.sin((x * 0.6 + y) * 0.016 + drift * 0.5) +
            0.6 * Math.sin(Math.sqrt(dxIn * dxIn + dyMid2) * 0.03 - drift * 1.6);
          p = (p + 3.2) * (1 / 6.4);
          if (p < 0) p = 0;
          else if (p > 1) p = 1;
          const v0 = p > 0.52 ? (p - 0.52) * (1 / 0.48) : 0;
          const veins = v0 > 0 ? v0 * Math.sqrt(v0) : 0;
          const plasmaAmt = pAmtBase * fall;
          const diffAmt = dAmtBase * fall * (0.4 + 0.6 * p);

          const p2 =
            Math.sin((x * 1.3 - warp) * 0.046 - drift * 1.1) +
            sinY2 +
            Math.sin((x - y) * 0.025 + drift);
          const absP2 = p2 < 0 ? -p2 : p2;
          const rBase = absP2 < 1.15 ? 1 - absP2 * (1 / 1.15) : 0;
          const ridge = rBase * rBase * rBase * rAmtBase * fall;

          const edge = Math.exp(u * edgeExp);
          const edgeAmt = edge * eAmtBase;
          const coreAmt = edge * edge * edge * cAmtBase;
          const vp = veins * plasmaAmt;
          const de = diffAmt + edgeAmt;

          const rr = (pc0 * vp + primary[0] * de + rc0 * ridge + CORE[0] * coreAmt) * dim;
          const gg = (pc1 * vp + primary[1] * de + rc1 * ridge + CORE[1] * coreAmt) * dim;
          const bb = (pc2 * vp + primary[2] * de + rc2 * ridge + CORE[2] * coreAmt) * dim;

          const idx = (rowOff + px) * 4;
          data[idx] = rr > 255 ? 255 : rr;
          data[idx + 1] = gg > 255 ? 255 : gg;
          data[idx + 2] = bb > 255 ? 255 : bb;
          data[idx + 3] = 255;
        }
      }
      slot.ctx.putImageData(slot.img, 0, 0);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();
    ctx.translate(x0, y0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(slot.canvas, 0, 0, w, h);

    // 2. Thin glowing vector lines with 3-pass additive bloom (zero shadowBlur!).
    const glowScale = energy < 0.35 ? 0.72 : 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strokeGlow = (drawPath: () => void, c: Rgb, alpha255: number, lineW: number) => {
      const a = (alpha255 / 255) * glowScale;
      if (a <= 0.01) return;
      drawPath();
      // Wide soft bloom
      ctx.strokeStyle = colStr(c, a * (0.15 + 0.08 * energy));
      ctx.lineWidth = lineW + 6.5 + 5 * energy;
      ctx.stroke();
      // Medium halo
      ctx.strokeStyle = colStr(c, a * (0.34 + 0.14 * energy));
      ctx.lineWidth = lineW + 2.4 + 1.8 * energy;
      ctx.stroke();
      // Tight bright core
      ctx.strokeStyle = colStr(c, a * (0.85 + 0.15 * energy));
      ctx.lineWidth = Math.max(0.85, lineW * 0.9);
      ctx.stroke();
    };

    // Inner spine beside menu column
    const drawSpine = () => {
      ctx.beginPath();
      for (let yy = 0; yy <= h; yy += 8) {
        const wob = Math.sin(yy * 0.021 + t * (0.6 + energy)) * (1.2 + 2.2 * energy);
        const xv = innerX + wob;
        if (yy === 0) ctx.moveTo(xv, yy);
        else ctx.lineTo(xv, yy);
      }
    };
    strokeGlow(drawSpine, primary, 180 + 70 * energy, 2.4);
    strokeGlow(drawSpine, CORE, 150 + 90 * energy, 1.3);

    // 4 vertical companion filaments (batched into 2 color paths instead of 4)
    for (let parity = 0; parity < 2; parity++) {
      const c = parity === 0 ? primary : secondary;
      strokeGlow(
        () => {
          ctx.beginPath();
          for (let k = parity; k < 4; k += 2) {
            const baseU = 0.22 + k * 0.18;
            const baseX = side === 'L' ? (w - 1) * (1 - baseU) : (w - 1) * baseU;
            for (let yy = 0; yy <= h; yy += 12) {
              let wob = Math.sin(yy * (0.014 + 0.004 * k) + t * (0.45 + 0.8 * energy) + k) * (3 + 7 * energy);
              wob += Math.sin(yy * 0.041 - t * 0.7 + k * 1.3) * (1.5 + 3 * energy);
              const xv = Math.min(w - 3, Math.max(3, baseX + wob));
              if (yy === 0) ctx.moveTo(xv, yy);
              else ctx.lineTo(xv, yy);
            }
          }
        },
        c,
        70 + 110 * energy,
        1.05,
      );
    }

    // 9 emanating energy streams leaving the spine outward (batched into 2 color paths instead of 9)
    const nStream = 9;
    const reach = 0.55 + 0.4 * energy;
    for (let usePrimary = 0; usePrimary < 2; usePrimary++) {
      const c = usePrimary ? primary : secondary;
      strokeGlow(
        () => {
          ctx.beginPath();
          const steps = 20;
          for (let k = 0; k < nStream; k++) {
            const isPrim = k % 3 !== 1;
            if ((usePrimary === 1) !== isPrim) continue;
            const sy0 = ((k + 0.5) * h) / nStream;
            for (let s = 0; s <= steps; s++) {
              const f = s / steps;
              const dist = f * reach * (w - 18);
              let wave = Math.sin(f * Math.PI * (1.6 + 0.4 * k) + t * (0.8 + 1.6 * energy) + k * 0.9);
              wave += 0.45 * Math.sin(f * 9.0 - t * (1.1 + energy) + k);
              const amp = (2.0 + 10.0 * energy) * Math.sin(f * Math.PI);
              const yyv = sy0 + wave * amp * 0.55;
              const xv = side === 'L' ? innerX - dist : innerX + dist;
              if (s === 0) ctx.moveTo(xv, yyv);
              else ctx.lineTo(xv, yyv);
            }
          }
        },
        c,
        55 + 150 * energy,
        0.9 + 0.5 * energy,
      );
    }

    // Outward pulse arcs centered on inner edge
    const nArc = energy < 0.5 ? 5 : 7;
    for (let k = 0; k < nArc; k++) {
      const phase = (t * (0.12 + 0.28 * energy) + k / nArc) % 1;
      const radius = 18 + phase * (w * (0.72 + 0.22 * energy));
      const fade = Math.pow(1 - phase, 1.3);
      const cy = h * (0.18 + 0.64 * ((k * 0.37 + 0.15) % 1));
      const c = k % 2 === 0 ? primary : secondary;
      const startAngle = side === 'L' ? (100 * Math.PI) / 180 : (-80 * Math.PI) / 180;
      const endAngle = side === 'L' ? (260 * Math.PI) / 180 : (80 * Math.PI) / 180;
      strokeGlow(
        () => {
          ctx.beginPath();
          ctx.ellipse(innerX, cy, radius, radius * 0.72, 0, startAngle, endAngle);
        },
        c,
        (40 + 140 * energy) * fade,
        1.15,
      );
    }

    // Small lights + chorus cross sparks (cached 32x32 halo sprites, zero per-frame radial gradients!)
    const nLights = energy < 0.5 ? 16 : 28;
    const haloPrimary = this.haloSprite(primary);
    const haloSecondary = this.haloSprite(secondary);
    const haloCore = this.haloSprite(CORE);
    const haloMul = 3.5 + 2.5 * energy;
    for (let k = 0; k < nLights; k++) {
      const fu = 0.08 + 0.84 * ((k * 0.618 + 0.13) % 1);
      const fv = (k * 0.381 + 0.07 + 0.015 * Math.sin(t * 0.5 + k)) % 1;
      const tw = 0.55 + 0.45 * Math.sin(t * (1.1 + 1.8 * energy) + k * 1.7);
      const xv = side === 'L' ? (w - 1) * (1 - fu) : (w - 1) * fu;
      const yv = fv * h;
      const r = (1.1 + 1.6 * energy) * (0.7 + 0.6 * tw);
      const c = k % 4 === 0 ? CORE : k % 2 === 0 ? primary : secondary;
      const sp = k % 4 === 0 ? haloCore : k % 2 === 0 ? haloPrimary : haloSecondary;
      const a = ((70 + 150 * energy) * tw * glowScale) / 255;

      // Soft halo from cached sprite
      const hr = r * haloMul;
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sp, xv - hr, yv - hr, hr * 2, hr * 2);

      // Core dot
      ctx.globalAlpha = 1;
      ctx.fillStyle = colStr(c, Math.min(1, a * 1.2));
      ctx.beginPath();
      ctx.arc(xv, yv, r, 0, Math.PI * 2);
      ctx.fill();

      if (energy > 0.55 && k % 5 === 0) {
        const arm = r * 3.2;
        ctx.strokeStyle = colStr(CORE, a * 0.7);
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(xv - arm, yv);
        ctx.lineTo(xv + arm, yv);
        ctx.moveTo(xv, yv - arm);
        ctx.lineTo(xv, yv + arm);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawPhoneMeter(
    canvas: HTMLCanvasElement,
    energy: number,
    t: number,
    accent: Rgb,
    dpr: number,
  ): void {
    const W = canvas.clientWidth || 55;
    const H = canvas.clientHeight || 20;
    const pw = Math.max(1, Math.round(W * dpr));
    const ph = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const washGrad = ctx.createLinearGradient(0, 0, W, H);
    const washA = (0.08 + 0.16 * energy) * (energy < 0.35 ? 0.95 : 1);
    washGrad.addColorStop(0, colStr(accent, washA * 0.3));
    washGrad.addColorStop(0.35, colStr(accent, washA));
    washGrad.addColorStop(0.7, colStr(PINK, washA * 0.85));
    washGrad.addColorStop(1, colStr(accent, washA * 0.3));
    ctx.fillStyle = washGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mid = H / 2;
    const amp = (0.22 + 0.34 * energy) * H;
    const dim = energy < 0.35 ? 0.74 : 1;

    const strokeWave = (pts: Array<readonly [number, number]>, c: Rgb, alpha255: number, lw: number) => {
      const a = (alpha255 / 255) * dim;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = colStr(c, a * (0.4 + 0.35 * energy));
      ctx.lineWidth = lw + 2.4;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();

      ctx.strokeStyle = colStr(c, a);
      ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };

    const pts1: Array<readonly [number, number]> = [];
    const pts2: Array<readonly [number, number]> = [];
    const steps = Math.max(24, Math.round(W));
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const x = f * W;
      const v1 = Math.sin(f * Math.PI * 3.2 + t * (1.2 + 2.0 * energy)) + 0.45 * Math.sin(f * Math.PI * 7.0 - t * (1.6 + energy));
      pts1.push([x, mid + v1 * amp * 0.62]);
      const v2 = Math.sin(f * Math.PI * 2.4 - t * (0.9 + 1.5 * energy) + 1.2);
      pts2.push([x, mid + v2 * amp * 0.42]);
    }
    strokeWave(pts1, accent, 200 + 55 * energy, 1.25);
    strokeWave(pts2, PINK, 150 + 90 * energy, 0.95);

    const n = energy < 0.5 ? 4 : 7;
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const tw = 0.6 + 0.4 * Math.sin(t * (1.4 + energy) + k);
      const xv = f * W;
      const yv = mid + Math.sin(f * 8 + t) * amp * 0.28;
      const r = (0.9 + 0.85 * energy) * (0.75 + 0.35 * tw);
      const a = ((140 + 90 * energy * tw) * dim) / 255;
      ctx.fillStyle = colStr(CORE, a);
      ctx.beginPath();
      ctx.arc(xv, yv, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const gl = ctx.createLinearGradient(0, 0, 8, 0);
    gl.addColorStop(0, 'rgba(0,0,0,1)');
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, 8, H);
    const gr = ctx.createLinearGradient(W - 6, 0, W, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = gr;
    ctx.fillRect(W - 6, 0, 6, H);
    ctx.restore();
  }
}
