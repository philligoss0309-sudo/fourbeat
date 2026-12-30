/** Room around a drawn shape for its glow. */
export const PAD = 16;

/** Shapes drawn once per size and color, then stamped. A size change drops the old set. */
export class Sprites {
  private set = new Map<string, HTMLCanvasElement>();
  private size = '';

  stamp(ctx: CanvasRenderingContext2D, key: string, w: number, h: number, dpr: number, paint: (g: CanvasRenderingContext2D) => void): void {
    const size = `${w.toFixed(1)}x${h.toFixed(1)}@${dpr}`;
    if (size !== this.size) {
      this.size = size;
      this.set.clear();
    }
    let c = this.set.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.ceil((w + PAD * 2) * dpr);
      c.height = Math.ceil((h + PAD * 2) * dpr);
      const g = c.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, (w / 2 + PAD) * dpr, (h / 2 + PAD) * dpr);
      g.lineCap = g.lineJoin = 'round';
      paint(g);
      this.set.set(key, c);
    }
    ctx.drawImage(c, -w / 2 - PAD, -h / 2 - PAD, c.width / dpr, c.height / dpr);
  }
}

/** A direction arrow centred on 0,0. */
export function chevron(g: CanvasRenderingContext2D, lane: number, s: number): void {
  const p = [[0.7, -1, -0.8, 0, 0.7, 1], [-1, -0.6, 0, 0.8, 1, -0.6], [-1, 0.6, 0, -0.8, 1, 0.6], [-0.7, -1, 0.8, 0, -0.7, 1]][lane] ?? [0, 0, 0, 0, 0, 0];
  g.beginPath();
  g.moveTo(p[0]! * s, p[1]! * s);
  g.lineTo(p[2]! * s, p[3]! * s);
  g.lineTo(p[4]! * s, p[5]! * s);
}

const fades = new Map<string, HTMLCanvasElement>();
/** A column that goes from clear at the top to the color at the bottom, stretched to fit. */
export function laneFade(color: string): HTMLCanvasElement {
  let c = fades.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 2;
    c.height = 256;
    const g = c.getContext('2d')!;
    const fade = g.createLinearGradient(0, 0, 0, 230);
    fade.addColorStop(0, `${color}00`);
    fade.addColorStop(1, color);
    g.fillStyle = fade;
    g.fillRect(0, 0, 2, 256);
    fades.set(color, c);
  }
  return c;
}

export const MISSED = '#7A8BB0';
