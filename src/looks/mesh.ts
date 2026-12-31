/** A sheet of points on springs. Pushes make it ripple; it always comes back to rest. */
export class Mesh {
  private nx = 0;
  private ny = 0;
  private left = 0;
  private top = 0;
  private step = 24;
  /** Offsets from rest and speeds: dx, dy, vx, vy for each point. */
  private p = new Float32Array(0);
  private due = 0;

  /** Cover this area. Does nothing when it already does. */
  cover(left: number, top: number, w: number, h: number, step: number): void {
    const nx = Math.ceil(w / step) + 1;
    const ny = Math.ceil(h / step) + 1;
    if (nx === this.nx && ny === this.ny && left === this.left && top === this.top && step === this.step) return;
    this.nx = nx;
    this.ny = ny;
    this.left = left;
    this.top = top;
    this.step = step;
    this.p = new Float32Array(nx * ny * 4);
  }

  get points(): number {
    return this.nx * this.ny;
  }

  /** The largest distance any point is from rest. */
  get bent(): number {
    let most = 0;
    for (let i = 0; i < this.p.length; i += 4) most = Math.max(most, Math.hypot(this.p[i]!, this.p[i + 1]!));
    return most;
  }

  push(x: number, y: number, force: number, reach: number): void {
    const { p, nx, ny, left, top, step } = this;
    const x0 = Math.max(0, Math.ceil((x - reach - left) / step));
    const x1 = Math.min(nx - 1, Math.floor((x + reach - left) / step));
    const y0 = Math.max(0, Math.ceil((y - reach - top) / step));
    const y1 = Math.min(ny - 1, Math.floor((y + reach - top) / step));
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const dx = left + i * step - x;
        const dy = top + j * step - y;
        const far = dx * dx + dy * dy;
        if (far >= reach * reach) continue;
        const d = Math.sqrt(far) + 8;
        const k = (force * (1 - d / (reach + 8))) / d;
        const q = (j * nx + i) * 4;
        p[q + 2] = p[q + 2]! + dx * k;
        p[q + 3] = p[q + 3]! + dy * k;
      }
    }
  }

  /** 60 steps a second on any screen, and never more than three at once after a hitch. */
  run(dt: number, pull?: () => void): void {
    this.due = Math.min(3, this.due + dt * 60);
    for (; this.due >= 1; this.due--) {
      pull?.();
      this.tick();
    }
  }

  private tick(): void {
    const { p, nx, ny } = this;
    const row = nx * 4;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const q = (j * nx + i) * 4;
        const l = i ? q - 4 : q;
        const r = i < nx - 1 ? q + 4 : q;
        const u = j ? q - row : q;
        const d = j < ny - 1 ? q + row : q;
        for (let a = 0; a < 2; a++) {
          const here = p[q + a]!;
          p[q + 2 + a] = (p[q + 2 + a]! + (p[l + a]! + p[r + a]! + p[u + a]! + p[d + a]! - 4 * here) * 0.16 - here * 0.035) * 0.93;
        }
      }
    }
    for (let q = 0; q < p.length; q += 4) {
      p[q] = p[q]! + p[q + 2]!;
      p[q + 1] = p[q + 1]! + p[q + 3]!;
    }
  }

  /** The lines inside x0 to x1 and y0 to y1. Every fourth line is brighter. */
  draw(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, lift: number): void {
    const { p, nx, ny, left, top, step } = this;
    const i0 = Math.max(0, Math.floor((x0 - left) / step) - 1);
    const i1 = Math.min(nx - 1, Math.ceil((x1 - left) / step) + 1);
    const j0 = Math.max(0, Math.floor((y0 - top) / step) - 1);
    const j1 = Math.min(ny - 1, Math.ceil((y1 - top) / step) + 1);
    const at = (i: number, j: number, first: boolean): void => {
      const q = (j * nx + i) * 4;
      const x = left + i * step + p[q]!;
      const y = top + j * step + p[q + 1]!;
      if (first) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    };
    for (const bright of [false, true]) {
      ctx.beginPath();
      for (let j = j0; j <= j1; j++) if ((j % 4 === 0) === bright) for (let i = i0; i <= i1; i++) at(i, j, i === i0);
      for (let i = i0; i <= i1; i++) if ((i % 4 === 0) === bright) for (let j = j0; j <= j1; j++) at(i, j, j === j0);
      ctx.strokeStyle = bright ? '#3b6bff' : '#2436b8';
      ctx.lineWidth = bright ? 1.8 : 1;
      ctx.globalAlpha = Math.min(1, (bright ? 0.7 : 0.5) + lift);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
