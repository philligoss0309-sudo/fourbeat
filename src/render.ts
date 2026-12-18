import type { Difficulty, JudgementName, Note } from './types';
import { APPROACH, LANE_COLORS } from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  ring: number;
}

export interface Frame {
  chartTime: number;
  bpm: number;
  notes: Note[];
  pressed: boolean[];
  difficulty: Difficulty;
  now: number;
  dt: number;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function withAlpha(hex: string, alpha: number): string {
  const value = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, '0');
  return `${hex}${value}`;
}

function makeSprite(color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  roundRect(ctx, 34, 22, 112, 66, 18);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowBlur = 0;
  roundRect(ctx, 42, 28, 96, 28, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.fill();
  return canvas;
}

function drawChevron(ctx: CanvasRenderingContext2D, lane: number, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h) * 0.26;
  ctx.beginPath();
  if (lane === 0) {
    ctx.moveTo(cx + s * 0.75, cy - s);
    ctx.lineTo(cx - s * 0.85, cy);
    ctx.lineTo(cx + s * 0.75, cy + s);
  } else if (lane === 1) {
    ctx.moveTo(cx - s, cy - s * 0.65);
    ctx.lineTo(cx, cy + s * 0.85);
    ctx.lineTo(cx + s, cy - s * 0.65);
  } else if (lane === 2) {
    ctx.moveTo(cx - s, cy + s * 0.65);
    ctx.lineTo(cx, cy - s * 0.85);
    ctx.lineTo(cx + s, cy + s * 0.65);
  } else {
    ctx.moveTo(cx - s * 0.75, cy - s);
    ctx.lineTo(cx + s * 0.85, cy);
    ctx.lineTo(cx - s * 0.75, cy + s);
  }
  ctx.stroke();
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[];
  private particles: Particle[] = [];
  private w = 0;
  private h = 0;
  private centers = [0, 0, 0, 0];
  private hitY = 0;
  private laneGlow = [0, 0, 0, 0];
  private missGlow = [0, 0, 0, 0];
  private bounce = [0, 0, 0, 0];
  private perfectBounce = [0, 0, 0, 0];
  private shake = 0;
  private flash = 0;
  private fever = 0.72;

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    this.ctx = context;
    this.sprites = LANE_COLORS.map((color) => makeSprite(color));
    const parent = canvas.parentElement;
    if (parent && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.resize());
      observer.observe(parent);
    }
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.w = width;
    this.h = height;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  impact(lane: number, judgement: JudgementName, groove: number): void {
    const safeLane = lane >= 0 && lane < 4 ? lane : 0;
    this.fever = Math.max(0, Math.min(1, groove / 100));
    this.bounce[safeLane] = 1;
    this.perfectBounce[safeLane] = judgement === 'perfect' ? 1 : 0;
    if (judgement === 'miss') {
      this.missGlow[safeLane] = 1;
      this.shake = 1;
      this.flash = 1;
    } else {
      this.laneGlow[safeLane] = judgement === 'perfect' ? 1 : judgement === 'great' ? 0.72 : 0.42;
      this.shake = Math.max(this.shake, judgement === 'perfect' ? 0.28 : 0.1);
    }
    this.burst(safeLane, judgement);
  }

  burst(lane: number, judgement: JudgementName): void {
    const color = judgement === 'miss' ? '#ff5d7c' : LANE_COLORS[lane] ?? '#ffffff';
    const x = this.centers[lane] || this.w / 2;
    const y = this.hitY || this.h * 0.78;
    const count = judgement === 'miss' ? 8 : judgement === 'perfect' ? 18 : judgement === 'great' ? 12 : 8;
    const life = judgement === 'perfect' ? 0.46 : 0.34;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.2;
      const speed = 70 + (i % 5) * (judgement === 'perfect' ? 36 : 22);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (judgement === 'miss' ? 10 : 50),
        life,
        max: life,
        color,
        size: judgement === 'perfect' ? 2.4 + (i % 3) : 1.6 + (i % 3),
        ring: 0,
      });
    }
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: judgement === 'perfect' ? 0.28 : 0.2,
      max: judgement === 'perfect' ? 0.28 : 0.2,
      color,
      size: judgement === 'perfect' ? 18 : 12,
      ring: 1,
    });
    if (this.particles.length > 140) this.particles.splice(0, this.particles.length - 140);
  }

  render(frame: Frame): void {
    if (this.w < 2 || this.h < 2) this.resize();
    const ctx = this.ctx;
    const { w, h } = this;
    const step = Number.isFinite(frame.dt) ? frame.dt : 0.016;
    this.shake = Math.max(0, this.shake - step * 4.8);
    this.flash = Math.max(0, this.flash - step * 3.4);
    for (let lane = 0; lane < 4; lane++) {
      this.laneGlow[lane] = Math.max(0, this.laneGlow[lane] - step * 1.8);
      this.missGlow[lane] = Math.max(0, this.missGlow[lane] - step * 2.4);
      this.bounce[lane] = Math.max(0, this.bounce[lane] - step * 5.5);
    }
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (this.shake > 0.04) {
      const amp = this.shake * 5.5;
      ctx.translate(Math.sin(frame.now * 0.09) * amp, Math.cos(frame.now * 0.13) * amp * 0.55);
    }

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#161022');
    bg.addColorStop(0.55, '#0c0816');
    bg.addColorStop(1, '#07060f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const margin = 12;
    const gap = 8;
    const laneW = (w - margin * 2 - gap * 3) / 4;
    const noteH = Math.max(28, Math.min(54, laneW * 0.62));
    const hitY = h - noteH * 0.55 - 16;
    this.hitY = hitY;
    const approach = APPROACH[frame.difficulty];
    const pxPerSec = (hitY + noteH) / approach;
    const beat = 60 / Math.max(1, frame.bpm);
    const phase = ((frame.chartTime % beat) + beat) % beat;
    const pulse = Math.exp((-phase / beat) * 7);

    for (let lane = 0; lane < 4; lane++) {
      const x = margin + lane * (laneW + gap);
      this.centers[lane] = x + laneW / 2;
      const color = LANE_COLORS[lane];
      roundRect(ctx, x, 8, laneW, h - 16, 16);
      const glow = Math.max(frame.pressed[lane] ? 0.16 : 0.025, this.laneGlow[lane] * 0.34);
      ctx.fillStyle = this.missGlow[lane] > 0.05 ? `rgba(255, 45, 80, ${0.08 + this.missGlow[lane] * 0.38})` : withAlpha(color, glow);
      ctx.fill();
      if (frame.pressed[lane]) {
        const pressWash = ctx.createLinearGradient(0, h * 0.35, 0, h);
        pressWash.addColorStop(0, withAlpha(color, 0));
        pressWash.addColorStop(1, withAlpha(color, 0.28));
        ctx.fillStyle = pressWash;
        ctx.fill();
      }
    }

    const first = lowerBound(frame.notes, frame.chartTime - 0.4);
    for (let i = first; i < frame.notes.length; i++) {
      const note = frame.notes[i];
      if (!note || note.time > frame.chartTime + approach + 0.08) break;
      if (note.skipped) continue;
      if (note.judged && note.judgement !== 'miss') continue;
      const age = note.judged && note.judgedAt ? (frame.now - note.judgedAt) / 1000 : 0;
      if (note.judged && age > 0.18) continue;
      const x = margin + note.lane * (laneW + gap);
      const y = hitY - (note.time - frame.chartTime) * pxPerSec - noteH / 2;
      if (y > h + 20 || y < -noteH - 30) continue;
      const sprite = this.sprites[note.lane];
      ctx.save();
      if (note.judged) ctx.globalAlpha = Math.max(0, 1 - age / 0.18);
      if (sprite) ctx.drawImage(sprite, x - laneW * 0.08, y - noteH * 0.18, laneW * 1.16, noteH * 1.36);
      ctx.lineWidth = Math.max(2, noteH * 0.08);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = note.judged ? '#ffd0da' : 'rgba(255,255,255,0.92)';
      drawChevron(ctx, note.lane, x, y, laneW, noteH);
      ctx.restore();
    }

    for (let lane = 0; lane < 4; lane++) {
      const x = margin + lane * (laneW + gap);
      const color = LANE_COLORS[lane];
      const y = hitY - noteH / 2;
      const pop = this.bounce[lane] * (this.perfectBounce[lane] ? 0.18 : 0.09);
      ctx.save();
      ctx.translate(this.centers[lane], hitY);
      ctx.scale(1 + pop, 1 - pop * 0.65);
      ctx.translate(-this.centers[lane], -hitY);
      ctx.globalAlpha = frame.pressed[lane] ? 1 : 0.55 + pulse * 0.25 + this.laneGlow[lane] * 0.35;
      ctx.lineWidth = frame.pressed[lane] || this.bounce[lane] > 0.2 ? 3.5 : 2;
      ctx.strokeStyle = this.missGlow[lane] > 0.2 ? '#ff5d7c' : color;
      roundRect(ctx, x + 4, y - 2, laneW - 8, noteH + 4, 14);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      drawChevron(ctx, lane, x, y, laneW, noteH);
      ctx.restore();
    }

    const line = ctx.createLinearGradient(margin, 0, w - margin, 0);
    line.addColorStop(0, 'rgba(255,255,255,0)');
    line.addColorStop(0.5, `rgba(255,255,255,${0.25 + pulse * 0.55})`);
    line.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = line;
    ctx.fillRect(margin, hitY - 1, w - margin * 2, 2);

    if (this.fever > 0.82) {
      ctx.fillStyle = `rgba(255, 229, 106, ${(this.fever - 0.82) * 0.22})`;
      ctx.fillRect(-8, -8, w + 16, h + 16);
    }
    if (this.flash > 0.02) {
      ctx.fillStyle = `rgba(255, 40, 70, ${this.flash * 0.28})`;
      ctx.fillRect(-8, -8, w + 16, h + 16);
    }

    this.drawParticles(step);
    ctx.restore();
  }

  private drawParticles(dt: number): void {
    const ctx = this.ctx;
    const step = Number.isFinite(dt) ? dt : 0.016;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const particle = this.particles[i];
      if (!particle) continue;
      particle.life -= step;
      if (particle.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      if (!particle.ring) particle.vy += 280 * step;
      ctx.globalAlpha = Math.max(0, particle.life / particle.max);
      ctx.strokeStyle = particle.color;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      if (particle.ring) {
        const grow = 1 - particle.life / particle.max;
        ctx.lineWidth = 3;
        ctx.arc(particle.x, particle.y, particle.size + grow * 46, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

function lowerBound(notes: Note[], time: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const note = notes[mid];
    if (note && note.time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
