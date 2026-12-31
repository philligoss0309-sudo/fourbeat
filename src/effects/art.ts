/** Colours, crops and pictures for the versus and Tour effects. All of it is the game's own art. */
import { characterTierFrameSrcs, cutinStripCandidates, LOSS_VERSION, versionedAsset, victoryFrameSrcs, type CharacterId, type OutfitId } from '../dancers/characters';
import { dialogueBustSrc } from '../dancers/story-dialogue';

export const INK = '#07050f';
export const CREAM = '#fffaf0';
export const GOLD = '#ffe56a';
export const RED = '#ff3048';
export const ACID = '#b6ff1a';
export const LAST_RED = '#b00028';
export const LANES = ['#2ee9ff', '#e040fb', '#ffd23f', '#38f2a8'] as const;

/** Flat field, its shadow, and one clashing accent. */
export const PALETTE: Record<CharacterId, readonly [string, string, string]> = {
  neon: ['#5b2be8', '#1c0f5c', '#2ee9ff'],
  ginger: ['#ff8416', '#7a2c00', '#1f7bff'],
  cherry: ['#e40f3e', '#560418', '#ffe3c2'],
  sage: ['#2fae7c', '#0a3f33', '#ff3d8f'],
  cadence: ['#c21353', '#1c0d18', '#ff9ccc'],
  drifa: ['#7fc4f2', '#0c1f30', '#fff3d6'],
};
/** Dark enough for white words on top. */
export const DEEP: Record<CharacterId, string> = { neon: '#5b2be8', ginger: '#d95f00', cherry: '#e40f3e', sage: '#16845a', cadence: '#c21353', drifa: '#2f7fb5' };

/** Where her eyes are in the bust, her face in the cut-in strip, which way her pose points, and the top of her hair in it. */
export const EYES: Record<CharacterId, readonly [number, number]> = { neon: [0.479, 0.425], ginger: [0.458, 0.44], cherry: [0.477, 0.36], sage: [0.447, 0.425], cadence: [0.496, 0.392], drifa: [0.486, 0.25] };
export const FACE: Record<CharacterId, readonly [number, number]> = { neon: [0.45, 0.42], ginger: [0.38, 0.43], cherry: [0.52, 0.35], sage: [0.42, 0.38], cadence: [0.49, 0.45], drifa: [0.5, 0.45] };
export const AIM: Record<CharacterId, 1 | -1> = { neon: -1, ginger: 1, cherry: 1, sage: 1, cadence: -1, drifa: -1 };
export const TOP: Record<CharacterId, number> = { neon: 0.119, ginger: 0.135, cherry: 0.1, sage: 0.127, cadence: 0.193, drifa: 0.067 };

const POSE: Record<CharacterId, readonly ['high' | 'peak', number]> = { neon: ['high', 1], ginger: ['peak', 13], cherry: ['peak', 4], sage: ['high', 11], cadence: ['high', 3], drifa: ['high', 11] };
/** Just passed, and still behind. */
const SHOCK: Record<CharacterId, number> = { neon: 2, ginger: 3, cherry: 2, sage: 1, cadence: 5, drifa: 4 };
const SULK: Record<CharacterId, number> = { neon: 3, ginger: 4, cherry: 4, sage: 5, cadence: 6, drifa: 6 };
const LOSS: Record<CharacterId, number> = { neon: 3, ginger: 2, cherry: 2, sage: 1, cadence: 3, drifa: 3 };

export type ArtKind = 'pose' | 'bust' | 'cut' | 'win' | 'loss' | 'shock' | 'sulk';

function sources(kind: ArtKind, id: CharacterId, outfit: OutfitId): string[] {
  if (kind === 'pose') return [characterTierFrameSrcs(id, POSE[id][0])[POSE[id][1] - 1]!];
  if (kind === 'bust') return [dialogueBustSrc(id)];
  if (kind === 'win') return [victoryFrameSrcs(id)[0]!];
  const lost = { loss: LOSS, shock: SHOCK, sulk: SULK };
  if (kind in lost) return [versionedAsset(`./dancers/loss/${id}-loss-${lost[kind as keyof typeof lost][id]}.png`, LOSS_VERSION[id])];
  return cutinStripCandidates(id, outfit);
}

export type Picture = HTMLImageElement | HTMLCanvasElement;

/** Loads pictures when they are first wanted, and cuts the big poses out like stickers once. */
export class ArtShelf {
  private images = new Map<string, HTMLImageElement>();
  private made = new Map<string, HTMLCanvasElement>();

  load(kind: ArtKind, id: CharacterId, outfit: OutfitId = 'default'): HTMLImageElement {
    const key = `${kind}|${id}|${outfit}`;
    let img = this.images.get(key);
    if (!img) {
      const urls = sources(kind, id, outfit).map((src) => new URL(src, document.baseURI).href);
      img = new Image();
      img.decoding = 'async';
      let i = 0;
      img.onerror = () => {
        if (++i < urls.length) img!.src = urls[i]!;
      };
      img.src = urls[0]!;
      this.images.set(key, img);
    }
    return img;
  }

  /** The picture, or null until it can be drawn. */
  get(kind: ArtKind, id: CharacterId, outfit: OutfitId = 'default'): HTMLImageElement | null {
    const img = this.load(kind, id, outfit);
    return img.complete && img.naturalWidth > 1 ? img : null;
  }

  /** One flat colour in her shape, for the hard shadows behind her. */
  tint(kind: ArtKind, id: CharacterId, color: string): HTMLCanvasElement | null {
    const img = this.get(kind, id);
    return img && this.make(`${kind}|${id}|${color}`, 512, (g) => {
      g.drawImage(img, 0, 0, 512, 512);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, 512, 512);
    });
  }

  /** The picture with a cream edge all round, like a cut-out. */
  sticker(kind: ArtKind, id: CharacterId): HTMLCanvasElement | null {
    const img = this.get(kind, id);
    const edge = img && this.tint(kind, id, CREAM);
    return img && edge && this.make(`${kind}|${id}|sticker`, 1024, (g) => {
      g.imageSmoothingQuality = 'high';
      for (let i = 0; i < 20; i += 1) g.drawImage(edge, Math.cos((i * Math.PI) / 10) * 7, Math.sin((i * Math.PI) / 10) * 7, 1024, 1024);
      g.drawImage(img, 0, 0, 1024, 1024);
    });
  }

  private make(key: string, size: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement | null {
    let canvas = this.made.get(key);
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    if (!g) return null;
    canvas.width = canvas.height = size;
    draw(g);
    this.made.set(key, canvas);
    return canvas;
  }

  /** The large cut-outs are only needed around a match. The small pictures stay with the browser. */
  clear(): void {
    for (const canvas of this.made.values()) canvas.width = canvas.height = 0;
    this.made.clear();
    this.images.clear();
  }
}
