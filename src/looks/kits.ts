/**
 * The buttons, portraits and stage borders of the four Y2K looks. A look with a kit has one outline for everyone,
 * so the dancer shows in the colors and the portrait instead of the shape.
 */
import { discPlate, type WorldId } from './worlds';
import type { LookId } from './index';

type G = CanvasRenderingContext2D;
type Stop = readonly [number, string];
export interface KitPiece {
  w: number;
  h: number;
  /** The outline, grown by this many pixels. */
  edge(by: number): Path2D;
  color: string;
  lanes: readonly string[];
  kind: 'cast' | 'song' | 'play' | 'tour' | 'small';
  on: boolean;
}

export const hasKit = (look: LookId): look is WorldId => look === 'disc' || look === 'player' || look === 'flip' || look === 'chrome';

/** Corner size of a button, a portrait or the stage border. */
export function cornerOf(look: WorldId, part: 'button' | 'cast' | 'stage', w: number, h: number): number {
  if (look === 'player') return 0;
  const small = Math.min(w, h);
  if (part === 'stage') return look === 'disc' ? 24 : look === 'flip' ? 30 : 12;
  if (part === 'cast') return look === 'disc' ? 4 : look === 'flip' ? small * 0.42 : 8;
  return look === 'disc' ? Math.min(small / 2, 22) : look === 'flip' ? small * 0.44 : Math.min(12, small * 0.3);
}

function mix(a: string, b: string, t: number): string {
  const at = (c: string, i: number): number => parseInt(c.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}
function down(g: G, h: number, ...stops: Stop[]): CanvasGradient {
  const q = g.createLinearGradient(0, 0, 0, h);
  for (const [at, c] of stops) q.addColorStop(at, c);
  return q;
}
function metal(g: G, x: number, y: number, w: number, h: number): CanvasGradient {
  const q = g.createLinearGradient(x, y, x + w, y + h);
  for (const [at, c] of [[0, '#ffffff'], [0.22, '#8a8fa3'], [0.45, '#f8f8ff'], [0.7, '#6f7488'], [1, '#eef0f8']] as const) q.addColorStop(at, c);
  return q;
}
/** The raised or pressed edge of an old window. */
export function bevel(g: G, x: number, y: number, w: number, h: number, light: string, dark: string, pressed = false, n = 2): void {
  g.fillStyle = pressed ? dark : light;
  g.fillRect(x, y, w, n);
  g.fillRect(x, y, n, h);
  g.fillStyle = pressed ? light : dark;
  g.fillRect(x, y + h - n, w, n);
  g.fillRect(x + w - n, y, n, h);
}
const across = (g: G, w: number, lanes: readonly string[], toward: string, t: number): CanvasGradient => {
  const q = g.createLinearGradient(0, 0, w, 0);
  lanes.forEach((lane, i) => q.addColorStop(i / Math.max(1, lanes.length - 1), mix(lane, toward, t)));
  return q;
};

function plastic(g: G, p: KitPiece): void {
  const { w, h, edge, color: c, on } = p;
  g.fillStyle = down(g, h, [0, '#8d97b8'], [0.14, '#454c62'], [1, '#1b1e2a']);
  g.fill(edge(0));
  g.fillStyle = p.kind === 'play' ? across(g, w, p.lanes, '#0b1020', 0.3) : on ? down(g, h, [0, mix(c, '#0b1524', 0.25)], [1, mix(c, '#05101c', 0.62)]) : down(g, h, [0, mix('#0b1524', c, 0.12)], [1, mix('#1a2438', c, 0.24)]);
  g.fill(edge(-3));
  g.strokeStyle = c;
  g.globalAlpha = on ? 1 : 0.6;
  g.lineWidth = 1.6;
  g.stroke(edge(-3));
  g.globalAlpha = 1;
}

function pressed(g: G, p: KitPiece): void {
  const { w, h, color: c, on, kind } = p;
  if (kind === 'song') {
    g.fillStyle = on ? mix(c, '#ffffff', 0.55) : '#fbfaff';
    g.fillRect(0, 0, w, h);
    bevel(g, 0, 0, w, h, '#3a3660', '#f4f2ff');
    g.fillStyle = c;
    g.fillRect(2, 2, 6, h - 4);
    return;
  }
  const down2 = on && kind !== 'play';
  g.fillStyle = kind === 'play' ? across(g, w, p.lanes, '#ffffff', 0.22) : down(g, h, [0, mix('#e4e2f6', c, on ? 0.45 : 0.1)], [1, mix('#a29dcb', c, on ? 0.6 : 0.18)]);
  g.fillRect(0, 0, w, h);
  bevel(g, 0, 0, w, h, '#ffffff', '#3a3660', down2);
  bevel(g, 2, 2, w - 4, h - 4, '#ffffff99', '#5a558a88', down2);
}

function candy(g: G, p: KitPiece): void {
  const { w, h, edge, on } = p;
  const c = p.kind === 'play' ? '#ff3d8a' : on ? mix(p.color, '#ffffff', 0.12) : mix(p.color, '#fff0f8', 0.45);
  g.save();
  g.translate(0, 4);
  g.fillStyle = mix(c, '#2a0620', 0.6);
  g.fill(edge(0));
  g.restore();
  g.fillStyle = down(g, h, [0, mix(c, '#ffffff', 0.3)], [0.5, c], [1, mix(c, '#ffffff', 0.4)]);
  g.fill(edge(0));
  g.strokeStyle = '#ffffff';
  g.globalAlpha = on ? 1 : 0.65;
  g.lineWidth = on ? 2.6 : 1.5;
  g.stroke(edge(0));
  g.globalAlpha = 1;
  // The wet shine across the top.
  g.fillStyle = down(g, h * 0.42, [0, '#ffffffc0'], [1, '#ffffff10']);
  g.beginPath();
  g.roundRect(w * 0.06, h * 0.07, w * 0.88, h * 0.3, h * 0.15);
  g.fill();
}

function silver(g: G, p: KitPiece): void {
  const { w, h, edge, color: c, on } = p;
  g.fillStyle = '#0c1030';
  g.fill(edge(0));
  g.fillStyle = metal(g, 0, 0, w, h);
  g.fill(edge(-1.5));
  g.fillStyle = p.kind === 'play' ? across(g, w, p.lanes, '#ffffff', 0.3)
    : on ? down(g, h, [0, mix(c, '#ffffff', 0.75)], [0.48, mix(c, '#ffffff', 0.3)], [0.52, mix(c, '#ffffff', 0.08)], [1, mix(c, '#ffffff', 0.45)])
      : down(g, h, [0, '#ffffff'], [0.47, '#dfe4f1'], [0.52, '#b4bdd6'], [1, '#f1f4ff']);
  g.fill(edge(-5));
  if (p.kind === 'play') {
    g.fillStyle = down(g, h, [0, '#ffffffb0'], [0.48, '#ffffff40'], [0.5, '#ffffff00'], [1, '#ffffff40']);
    g.fill(edge(-5));
  }
  if (!on) {
    g.fillStyle = c;
    g.fillRect(7, h * 0.24, 4, h * 0.52);
  }
}

/** The frame around a portrait. Its middle is filled with the dancer's color for the portrait to stand on. */
function portraitFrame(g: G, look: WorldId, p: KitPiece): void {
  const { w, h, edge, color: c, on } = p;
  if (look === 'flip') {
    g.fillStyle = '#5a1240';
    g.globalAlpha = 0.6;
    g.save();
    g.translate(0, 4);
    g.fill(edge(0));
    g.restore();
    g.globalAlpha = 1;
  }
  g.fillStyle = look === 'disc' ? '#0d0f1a' : look === 'player' ? down(g, h, [0, '#dcd9f2'], [1, '#8f8ac0'])
    : look === 'flip' ? down(g, h, [0, '#ffffff'], [0.3, on ? c : '#ffb3d9'], [1, on ? mix(c, '#4a0f38', 0.4) : '#e0438c']) : metal(g, 0, 0, w, h);
  g.fill(edge(0));
  g.fillStyle = down(g, h, [0, mix(c, '#0a0716', on ? 0.1 : 0.35)], [1, mix(c, '#0a0716', 0.7)]);
  g.fill(edge(look === 'disc' ? -2 : -5));
  if (look === 'player') {
    bevel(g, 0, 0, w, h, '#ffffff', '#3a3660');
    bevel(g, 4, 4, w - 8, h - 8, '#3a3660', '#f4f2ff', false, 1);
  } else {
    g.strokeStyle = look === 'chrome' ? '#33374e' : look === 'disc' ? (on ? c : '#c8d2e8') : '#ffffff';
    g.lineWidth = look === 'chrome' ? 1.2 : on ? 2.4 : 1.2;
    g.stroke(edge(0));
  }
}

export function paintKit(g: G, look: WorldId, p: KitPiece): void {
  if (p.kind === 'cast') portraitFrame(g, look, p);
  else if (look === 'disc') plastic(g, p);
  else if (look === 'player') pressed(g, p);
  else if (look === 'flip') candy(g, p);
  else silver(g, p);
}

/** Over the portrait: the spine and glare of a disc case, or a bubble's highlight. */
export function paintCover(g: G, look: WorldId, w: number, h: number): void {
  if (look === 'disc') {
    const q = g.createLinearGradient(0, 0, w, h);
    for (const [at, c] of [[0, '#ffffff66'], [0.34, '#ffffff10'], [0.35, '#ffffff00'], [1, '#ffffff00']] as const) q.addColorStop(at, c);
    g.fillStyle = q;
    g.fillRect(2, 2, w - 4, h - 4);
    g.fillStyle = '#59607a';
    g.fillRect(2, 2, 5, h - 4);
    g.fillStyle = '#ffffff50';
    g.fillRect(7, 2, 1, h - 4);
  } else if (look === 'flip') {
    g.fillStyle = '#ffffff4a';
    g.beginPath();
    g.ellipse(w * 0.36, h * 0.13, w * 0.26, h * 0.07, -0.12, 0, Math.PI * 2);
    g.fill();
  }
}

/** The border around the stage and every page. The inside stays clear. */
export function paintBorder(g: G, look: WorldId, w: number, h: number, edge: (by: number) => Path2D, c: string): void {
  const line = (by: number, width: number, style: string | CanvasGradient): void => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.stroke(edge(by));
  };
  if (look === 'disc') {
    line(-1, 14, down(g, h, [0, '#6d7694'], [0.1, '#2c303f'], [0.86, '#191b26'], [1, '#4a5068']));
    line(5.5, 1.5, '#b9c2dd');
    line(-8, 2, '#05060b');
  } else if (look === 'player') {
    line(-1, 14, down(g, h, [0, '#c9c6e6'], [0.12, '#9d98c8'], [1, '#6f6a9c']));
    g.fillStyle = '#ffffff';
    bevel(g, -8, -8, w + 16, h + 16, '#f4f2ff', '#3a3660');
    bevel(g, 6, 6, w - 12, h - 12, '#3a3660', '#d9d6f2');
  } else if (look === 'flip') {
    line(-1, 15, down(g, h, [0, '#ffd3e8'], [0.12, '#ff8fc4'], [0.6, '#e0438c'], [1, '#96205e']));
    line(6, 1.6, '#ffffff');
    line(-8.5, 1.4, '#ffffffa0');
    g.globalAlpha = 0.8;
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(34, 1);
    g.lineTo(w * 0.4, 1);
    g.moveTo(w * 0.44, 1);
    g.lineTo(w * 0.47, 1);
    g.stroke();
    g.globalAlpha = 1;
  } else {
    line(-1, 12, metal(g, 0, 0, w, h));
    line(5.2, 1.2, '#33374e');
    line(-7.2, 1.2, '#33374e');
  }
  g.globalAlpha = 0.8;
  line(-11, 1.6, c);
  g.globalAlpha = 1;
}

/** The plate behind a song's tempo. Returns false where the frames keep the dancer's shape. */
export function paintTempo(g: G, look: LookId, x: number, y: number, w: number, h: number, color: string): boolean {
  if (!hasKit(look)) return false;
  const base = g.globalAlpha;
  if (look === 'disc') {
    const r = h / 2 + 2;
    g.drawImage(discPlate(), x + w / 2 - r, y + h / 2 - r, r * 2, r * 2);
    g.globalAlpha = base * 0.86;
    g.fillStyle = '#080a14';
    g.beginPath();
    g.arc(x + w / 2, y + h / 2, r * 0.76, 0, Math.PI * 2);
    g.fill();
  } else {
    g.fillStyle = look === 'player' ? '#0c1420' : look === 'flip' ? '#3a0a2a' : '#0c1030';
    g.globalAlpha = base * 0.92;
    g.beginPath();
    g.roundRect(x, y, w, h, look === 'player' ? 0 : look === 'flip' ? h / 2 : 6);
    g.fill();
    g.globalAlpha = base;
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.stroke();
  }
  g.globalAlpha = base;
  return true;
}

/** Panels without a border of their own round their corners to match. */
export const panelCorner = (look: LookId): number => (hasKit(look) ? cornerOf(look, 'stage', 100, 100) : 22);
