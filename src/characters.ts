import type { VisualTier } from './visual';

export type CharacterId = 'neon' | 'ginger' | 'cherry' | 'sage';

export const CHARACTER_LIST: readonly CharacterId[] = ['neon', 'ginger', 'cherry', 'sage'];
export const DEFAULT_CHARACTER: CharacterId = 'neon';
export const FRAME_TIERS: readonly VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];
export const PNG_FRAME_COUNT = 6;

/** Appends the cache-busting version query, e.g. ./dancers/ginger-neutral-1.png?v=4 */
export function versionedAsset(src: string, version: number): string {
  return src + '?v=' + version;
}

export function spriteVersion(id: CharacterId): number {
  return CHARACTERS[id].spriteVersion;
}

export interface CharacterMeta {
  id: CharacterId;
  name: string;
  badge: string;
  accessory: string;
  primary: string;
  secondary: string;
  accent: string;
  kind: 'sheet' | 'frames';
  /** Bump when this character's art (sprites, portrait, jacket) is replaced so every cache fetches fresh files. */
  spriteVersion: number;
  previewSrc: string;
  /**
   * PNG frames per tier for 'frames' characters. Most tiers use PNG_FRAME_COUNT (6);
   * Ginger HD v4 draws 8 frames on high and peak.
   */
  tierFrames?: Partial<Record<VisualTier, number>>;
}

export const CHARACTERS: Record<CharacterId, CharacterMeta> = {
  neon: {
    id: 'neon',
    name: 'Neon',
    badge: 'LEAD',
    accessory: 'Purple twin tails',
    primary: '#b07cff',
    secondary: '#2ee9ff',
    accent: '#ff3d8a',
    kind: 'sheet',
    spriteVersion: 1,
    previewSrc: versionedAsset('./dancers/dancer-neutral-sheet.webp', 1),
  },
  ginger: {
    id: 'ginger',
    name: 'Ginger',
    badge: 'UNLOCK',
    accessory: 'Blue visor goggles',
    primary: '#ff8a2b',
    secondary: '#e3c98d',
    accent: '#2a7bff',
    kind: 'frames',
    spriteVersion: 4,
    previewSrc: versionedAsset('./dancers/ginger-neutral-1.png', 4),
    tierFrames: { high: 8, peak: 8 },
  },
  cherry: {
    id: 'cherry',
    name: 'Cherry',
    badge: 'UNLOCK',
    accessory: 'Twin-cherry bow',
    primary: '#e63252',
    secondary: '#f7e8d8',
    accent: '#6b1830',
    kind: 'frames',
    spriteVersion: 2,
    previewSrc: versionedAsset('./dancers/cherry-neutral-1.png', 2),
  },
  sage: {
    id: 'sage',
    name: 'Sage',
    badge: 'UNLOCK',
    accessory: 'Mint cat ears & tail',
    primary: '#6ee7b7',
    secondary: '#9ca3af',
    accent: '#ff5fa8',
    kind: 'frames',
    spriteVersion: 1,
    previewSrc: versionedAsset('./dancers/sage-neutral-1.png', 1),
  },
};

export function isCharacterId(value: unknown): value is CharacterId {
  return value === 'neon' || value === 'ginger' || value === 'cherry' || value === 'sage';
}

export function characterMeta(id: CharacterId): CharacterMeta {
  return CHARACTERS[id] ?? CHARACTERS.neon;
}

/** Frame count for one tier of a PNG-frame character (6 by default, Ginger high/peak 8). */
export function tierFrameCount(id: Exclude<CharacterId, 'neon'>, tier: VisualTier): number {
  return CHARACTERS[id].tierFrames?.[tier] ?? PNG_FRAME_COUNT;
}

/** Returns every frame URL for one tier of a PNG-frame character, grouped by tier index 0..3. */
export function characterTierFrameSrcs(id: Exclude<CharacterId, 'neon'>, tier: VisualTier): string[] {
  const out: string[] = [];
  for (let frame = 1; frame <= tierFrameCount(id, tier); frame++) {
    out.push(versionedAsset(`./dancers/${id}-${tier}-${frame}.png`, CHARACTERS[id].spriteVersion));
  }
  return out;
}

/** All static dancer asset paths for service worker precaching. */
export function allCharacterAssetSrcs(): string[] {
  const out: string[] = [];
  for (const id of ['ginger', 'cherry', 'sage'] as const) {
    for (const tier of FRAME_TIERS) {
      out.push(...characterTierFrameSrcs(id, tier));
    }
  }
  return out;
}

/** Versioned Neon sprite sheet URL for a tier. */
export function neonSheetSrc(tier: VisualTier): string {
  return versionedAsset('./dancers/dancer-' + tier + '-sheet.webp', CHARACTERS.neon.spriteVersion);
}

export function portraitSrc(id: CharacterId): string {
  return versionedAsset('./portraits/' + id + '-bust.png', CHARACTERS[id].spriteVersion);
}

export function jacketSrc(id: CharacterId): string {
  return versionedAsset('./jackets/jacket-' + id + '.png', CHARACTERS[id].spriteVersion);
}
