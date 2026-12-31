import type { CharacterId } from '../dancers/characters';
import { showLayer } from '../stage/layer';
import { shardTailLength, shardTuning, stepShard, type ShardState } from '../versions/v13';

/**
 * The game's hit burst, for buttons. Same shard tuning as a note hit, on its own top layer so it
 * shows over every menu. The layer only animates while something is burning.
 */
interface Shard extends ShardState {
  max: number;
  size: number;
  color: string;
  drag: number;
  gravity: number;
}
interface Ring {
  x: number;
  y: number;
  life: number;
  max: number;
  size: number;
  color: string;
}
export type BurstKind = 'perfect' | 'great' | 'big';
const MAX_SHARDS = 260;

export class MenuFx {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private shards: Shard[] = [];
  private rings: Ring[] = [];
  private raf = 0;
  private last = 0;

  constructor(private look: () => { character: CharacterId; calm: boolean }) {
    this.canvas.id = 'menu-fx';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.canvas);
    showLayer(this.canvas, false);
  }

  get alive(): number {
    return this.shards.length + this.rings.length;
  }

  burst(x: number, y: number, color: string, kind: BurstKind): void {
    const { calm } = this.look();
    if (calm) return;
    const tune = shardTuning(kind === 'great' ? 'great' : 'perfect', false);
    const count = kind === 'big' ? 46 : kind === 'perfect' ? 20 : tune.count;
    const boost = kind === 'big' ? 1.7 : 1.15;
    for (let i = 0; i < count && this.shards.length < MAX_SHARDS; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
      const speed = (tune.speedMin + Math.random() * (tune.speedMax - tune.speedMin)) * boost;
      const life = tune.life * (0.82 + Math.random() * 0.4) * (kind === 'big' ? 1.5 : 1);
      this.shards.push({
        x, y, life, max: life,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        size: kind === 'great' ? 2 : 2.6,
        color: i % 5 === 0 ? '#ffe56a' : color,
        drag: tune.drag, gravity: tune.gravity,
      });
    }
    const life = kind === 'big' ? 0.45 : 0.28;
    this.rings.push({ x, y, life, max: life, size: kind === 'big' ? 26 : 16, color });
    if (!this.raf) {
      showLayer(this.canvas, true);
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.step);
    }
  }

  private step = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const g = this.ctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const s of this.shards) stepShard(s, dt, s.drag, s.gravity);
    for (const r of this.rings) r.life -= dt;
    this.shards = this.shards.filter((s) => s.life > 0);
    this.rings = this.rings.filter((r) => r.life > 0);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const s of this.shards) this.drawShard(s);
    for (const r of this.rings) this.drawRing(r);
    g.globalAlpha = 1;
    this.raf = this.alive ? requestAnimationFrame(this.step) : 0;
    if (!this.raf) showLayer(this.canvas, false);
  };

  private drawShard(s: Shard): void {
    const g = this.ctx;
    const alpha = s.life / s.max;
    const speed = Math.hypot(s.vx, s.vy) || 1;
    const len = shardTailLength(s.vx, s.vy, 0.06);
    const dx = (s.vx / speed) * len;
    const dy = (s.vy / speed) * len;
    const line = (part: number, color: string, width: number, a: number): void => {
      g.globalAlpha = Math.min(1, a);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(s.x - dx * part, s.y - dy * part);
      g.lineTo(s.x, s.y);
      g.stroke();
    };
    line(1, s.color, s.size * 3.2, alpha * 0.32);
    line(1, s.color, s.size * 1.25, alpha * 0.9);
    line(0.45, '#ffffff', Math.max(0.9, s.size * 0.5), alpha * 1.1);
  }

  private drawRing(ring: Ring): void {
    const g = this.ctx;
    const alpha = ring.life / ring.max;
    const r = ring.size + (1 - alpha) * 42;
    g.strokeStyle = ring.color;
    for (const [width, a] of [[9, 0.28], [2.6, 1]] as const) {
      g.globalAlpha = alpha * a;
      g.lineWidth = width;
      g.beginPath();
      g.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      if (this.look().character === 'neon') {
        g.moveTo(ring.x - r * 1.15, ring.y);
        g.lineTo(ring.x + r * 1.15, ring.y);
        g.moveTo(ring.x, ring.y - r * 1.15);
        g.lineTo(ring.x, ring.y + r * 1.15);
      }
      g.stroke();
    }
    g.globalAlpha = alpha * alpha * 0.9;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ring.x, ring.y, 3 + alpha * 4, 0, Math.PI * 2);
    g.fill();
  }
}
