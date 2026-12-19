import type { VisualTier } from './visual';

export type CharacterId = 'neon' | 'ginger' | 'cherry' | 'sage';

export const CHARACTER_LIST: readonly CharacterId[] = ['neon', 'ginger', 'cherry', 'sage'];
export const DEFAULT_CHARACTER: CharacterId = 'neon';
export const FRAME_TIERS: readonly VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];
export const PNG_FRAME_COUNT = 6;

export interface CharacterMeta {
  id: CharacterId;
  name: string;
  badge: string;
  accessory: string;
  primary: string;
  secondary: string;
  accent: string;
  kind: 'sheet' | 'frames';
  previewSrc: string;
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
    previewSrc: './dancers/dancer-neutral-sheet.webp',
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
    previewSrc: './dancers/ginger-neutral-1.png',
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
    previewSrc: './dancers/cherry-neutral-1.png',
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
    previewSrc: './dancers/sage-neutral-1.png',
  },
};

export function isCharacterId(value: unknown): value is CharacterId {
  return value === 'neon' || value === 'ginger' || value === 'cherry' || value === 'sage';
}

export function characterMeta(id: CharacterId): CharacterMeta {
  return CHARACTERS[id] ?? CHARACTERS.neon;
}

/** Returns all 24 frame URLs for a PNG-frame character, grouped by tier index 0..3. */
export function characterTierFrameSrcs(id: Exclude<CharacterId, 'neon'>, tier: VisualTier): string[] {
  const out: string[] = [];
  for (let frame = 1; frame <= PNG_FRAME_COUNT; frame++) {
    out.push(`./dancers/${id}-${tier}-${frame}.png`);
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
