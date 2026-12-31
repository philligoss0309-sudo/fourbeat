import type { VisualTier } from '../rules/visual';

/** Characters with a complete asset kit (STUDIO_BIBLE asset parity). */
export type FullCharacterId = 'neon' | 'ginger' | 'cherry' | 'sage';
/** Shipped: Cadence has production frames, the Final Bell Gym venue label, the taped-knuckle note shape and Anton combo styling. */
export type CharacterId = FullCharacterId | 'cadence' | 'drifa';

export const FULL_CHARACTER_LIST: readonly FullCharacterId[] = ['neon', 'ginger', 'cherry', 'sage'];
export const CHARACTER_LIST: readonly CharacterId[] = [...FULL_CHARACTER_LIST, 'cadence', 'drifa'];

/** False while kit pieces are missing: callers must skip those extras instead of borrowing another's. */
export function hasFullKit(id: CharacterId): id is FullCharacterId {
  return id !== 'cadence' && id !== 'drifa';
}
export const DEFAULT_CHARACTER: CharacterId = 'neon';
export const FRAME_TIERS: readonly VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];
export const PNG_FRAME_COUNT = 6;

/** Appends the cache-busting version query, e.g. ./dancers/ginger-neutral-1.png?v=5 */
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
  kind: 'frames';
  /** Bump when this character's art (sprites, portrait, jacket) is replaced so every cache fetches fresh files. */
  spriteVersion: number;
  previewSrc: string;
  /**
   * PNG frames per tier for 'frames' characters.
   * v15 40-frame solo sets use { dismal: 6, neutral: 6, high: 12, peak: 16 }.
   */
  tierFrames?: Partial<Record<VisualTier, number>>;
  /** Number of lazy-loaded Results Victory Loop frames (4 when v15 44f set is wired, 0 until dropped in). */
  victoryFrames: number;
  /** Cache-bust version for lazy-loaded Results Victory Loop PNGs. */
  victoryVersion: number;
  /** Cache-bust version for lazy-loaded 1536x384 arcade cut-in strips (public/cutins/). */
  cutinVersion: number;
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
    kind: 'frames',
    spriteVersion: 7,
    previewSrc: versionedAsset('./dancers/dancer-neutral-1.png', 7),
    tierFrames: { dismal: 6, neutral: 6, high: 12, peak: 16 },
    victoryFrames: 4,
    victoryVersion: 6,
    cutinVersion: 2,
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
    spriteVersion: 7,
    previewSrc: versionedAsset('./dancers/ginger-neutral-1.png', 7),
    tierFrames: { dismal: 6, neutral: 6, high: 12, peak: 16 },
    victoryFrames: 4,
    victoryVersion: 7,
    cutinVersion: 2,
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
    spriteVersion: 4,
    previewSrc: versionedAsset('./dancers/cherry-neutral-1.png', 4),
    tierFrames: { dismal: 6, neutral: 6, high: 12, peak: 16 },
    victoryFrames: 4,
    victoryVersion: 4,
    cutinVersion: 2,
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
    spriteVersion: 5,
    previewSrc: versionedAsset('./dancers/sage-neutral-1.png', 5),
    tierFrames: { dismal: 6, neutral: 6, high: 12, peak: 16 },
    victoryFrames: 4,
    victoryVersion: 4,
    cutinVersion: 2,
  },
  cadence: {
    id: 'cadence',
    name: 'Cadence',
    badge: 'UNLOCK',
    accessory: 'Spiral-swirl glasses',
    // Colours sampled from the approved art (black vest, hot-pink trim, red wraps); not a locked UI identity.
    primary: '#ff2d7e',
    secondary: '#f4f4f6',
    accent: '#c8102e',
    kind: 'frames',
    spriteVersion: 3,
    previewSrc: versionedAsset('./dancers/cadence-neutral-1.png', 3),
    tierFrames: { dismal: 6, neutral: 6, high: 12, peak: 16 },
    victoryFrames: 4,
    victoryVersion: 2,
    cutinVersion: 1,
  },
  drifa: {
    id: 'drifa',
    name: 'Drífa',
    badge: 'READY',
    accessory: 'Corpse paint',
    primary: '#f4fbff',
    secondary: '#a8e6ff',
    accent: '#5f7fa6',
    kind: 'frames',
    spriteVersion: 1,
    previewSrc: versionedAsset('./dancers/drifa-neutral-1.png', 1),
    tierFrames: { dismal: 6, neutral: 6, high: 12, peak: 16 },
    victoryFrames: 4,
    victoryVersion: 1,
    cutinVersion: 1,
  },
};

export function isCharacterId(value: unknown): value is CharacterId {
  return value === 'neon' || value === 'ginger' || value === 'cherry' || value === 'sage' || value === 'cadence' || value === 'drifa';
}

export function characterMeta(id: CharacterId): CharacterMeta {
  return CHARACTERS[id] ?? CHARACTERS.neon;
}

/** File prefix for a character's PNG frames (Neon ships as dancer-{tier}-{n}.png). */
export function framePrefix(id: CharacterId): string {
  return id === 'neon' ? 'dancer' : id;
}

/** Frame count for one tier of a character's default solo set. */
export function tierFrameCount(id: CharacterId, tier: VisualTier): number {
  return CHARACTERS[id].tierFrames?.[tier] ?? PNG_FRAME_COUNT;
}

/** Returns every frame URL for one tier of a character, grouped by tier index 0..3. */
export function characterTierFrameSrcs(id: CharacterId, tier: VisualTier): string[] {
  const out: string[] = [];
  for (let frame = 1; frame <= tierFrameCount(id, tier); frame++) {
    out.push(versionedAsset(`./dancers/${framePrefix(id)}-${tier}-${frame}.png`, CHARACTERS[id].spriteVersion));
  }
  return out;
}

/** All static default solo dancer asset paths for service worker precaching. */
export function allCharacterAssetSrcs(): string[] {
  const out: string[] = [];
  for (const id of CHARACTER_LIST) {
    for (const tier of FRAME_TIERS) {
      out.push(...characterTierFrameSrcs(id, tier));
    }
  }
  return out;
}

export function portraitSrc(id: CharacterId): string {
  return versionedAsset('./portraits/' + id + '-bust.png', CHARACTERS[id].spriteVersion);
}

export function jacketSrc(id: CharacterId): string {
  return versionedAsset('./jackets/jacket-' + id + '.png', CHARACTERS[id].spriteVersion);
}

/**
 * Lazy-loaded Results Victory Loop frame URLs (4 frames, 512x512).
 * Strictly excluded from SW SHELL precache; loaded on demand when Results opens.
 */
export function victoryFrameSrcs(id: CharacterId, outfit: OutfitId = 'default'): string[] {
  const meta = CHARACTERS[id];
  if (!meta || meta.victoryFrames <= 0) return [];
  const safeOutfit = outfit === 'default' ? 'default' : 'default'; // alt victory loops fall back to default until shipped
  const out: string[] = [];
  for (let i = 1; i <= meta.victoryFrames; i++) {
    out.push(versionedAsset(`./dancers/victory/${id}-${safeOutfit}-victory-${i}.png`, meta.victoryVersion));
  }
  return out;
}

/**
 * Ordered fallback candidates for a character's 1536x384 animated arcade cut-in strip.
 * Strictly excluded from SW SHELL precache; lazy-loaded after stage is ready.
 */
export function cutinStripCandidates(id: CharacterId, outfit: OutfitId = 'default'): string[] {
  const ver = CHARACTERS[id].cutinVersion;
  const list: string[] = [];
  if (outfit !== 'default') {
    list.push(versionedAsset(`./cutins/${id}-${outfit}-cutin.webp`, ver));
    list.push(versionedAsset(`./cutins/${id}-${outfit}-cutin.png`, ver));
  }
  list.push(versionedAsset(`./cutins/${id}-default-cutin.webp`, ver));
  list.push(versionedAsset(`./cutins/${id}-default-cutin.png`, ver));
  return list;
}

export type OutfitId = 'default' | 'alt';

export interface AltOutfitMeta {
  id: string;
  character: CharacterId;
  name: string;
  description: string;
  unlockHint: string;
  /** Version query for cache-busting lazy-loaded alt sprites. */
  version: number;
  /** Per-tier frame counts for alt outfit sprites (independent of default 40f upgrades until alt 40f ships). */
  tierFrames?: Partial<Record<VisualTier, number>>;
  /** 100% cosmetic guardrail — zero gameplay stats or skills. */
  cosmeticOnly: true;
}

export const ALT_OUTFITS: Record<CharacterId, AltOutfitMeta> = {
  neon: {
    id: 'outfit-neon-alt',
    character: 'neon',
    name: 'Overclock Arcade Varsity',
    description: 'Cropped cyber-varsity jacket with glowing cyan/magenta LED piping and holographic micro-skirt.',
    unlockHint: 'Hit 100+ Max Combo as Neon, or clear both Neon OST tracks',
    version: 2,
    cosmeticOnly: true,
  },
  ginger: {
    id: 'outfit-ginger-alt',
    character: 'ginger',
    name: 'Southside Bounce Tracksuit',
    description: 'Oversized flame-orange & cobalt velour club tracksuit with chrome hoop earrings.',
    unlockHint: 'Clear 5 songs (Grade B+) as Ginger, or clear both Ginger OST tracks',
    version: 2,
    tierFrames: { high: 8, peak: 8 },
    cosmeticOnly: true,
  },
  cherry: {
    id: 'outfit-cherry-alt',
    character: 'cherry',
    name: 'Velvet After-Hours',
    description: 'Crimson velvet corseted evening set with sheer opera gloves and pearl choker.',
    unlockHint: 'Reach Peak tier in 3 runs as Cherry, or clear both Cherry OST tracks',
    version: 2,
    cosmeticOnly: true,
  },
  sage: {
    id: 'outfit-sage-alt',
    character: 'sage',
    name: 'Rooftop Sunset Streetwear',
    description: 'Off-the-shoulder mesh sunset hoodie, cargo joggers, and pink ankle wraps.',
    unlockHint: 'Clear 3 songs (85%+ Accuracy) as Sage, or clear both Sage OST tracks',
    version: 2,
    cosmeticOnly: true,
  },
  cadence: {
    id: 'outfit-cadence-alt',
    character: 'cadence',
    name: 'Pink Robe & White Shorts',
    description: 'Open pink satin boxing robe with white trim, white top and shorts, white lace-up boots.',
    unlockHint: 'Hit 100+ Max Combo as Cadence, or clear Ring the Bell and Round Three',
    version: 2,
    tierFrames: { high: 8, peak: 8 },
    cosmeticOnly: true,
  },
  drifa: {
    id: 'outfit-drifa-alt',
    character: 'drifa',
    name: 'Frost Court Stage Coat',
    description: 'Her alternate stage look. The black leather stage kit stays the default.',
    unlockHint: 'Hit 100+ Max Combo as Drífa, or clear two of her songs',
    version: 1,
    tierFrames: { high: 8, peak: 8 },
    cosmeticOnly: true,
  },
};

/** Frame count for one tier of a character's alternate outfit set. */
export function altTierFrameCount(id: CharacterId, tier: VisualTier): number {
  return ALT_OUTFITS[id].tierFrames?.[tier] ?? PNG_FRAME_COUNT;
}

/** Returns every lazy-loaded alt-outfit frame URL for one tier of a character (excluded from SW SHELL precache). */
export function characterAltTierFrameSrcs(id: CharacterId, tier: VisualTier): string[] {
  const out: string[] = [];
  const ver = ALT_OUTFITS[id].version;
  for (let frame = 1; frame <= altTierFrameCount(id, tier); frame++) {
    out.push(versionedAsset(`./dancers/alt/${id}-alt-${tier}-${frame}.png`, ver));
  }
  return out;
}

/** All alt-outfit sprite asset paths across every character (lazy-loaded on equip; NOT precached in SW SHELL). */
export function allAltOutfitAssetSrcs(): string[] {
  const out: string[] = [];
  for (const id of CHARACTER_LIST) {
    for (const tier of FRAME_TIERS) {
      out.push(...characterAltTierFrameSrcs(id, tier));
    }
  }
  return out;
}

/** 256px WebP copy of a jacket for the menu's song list; the full PNG loads only where drawn large. */
export function jacketThumbSrc(id: CharacterId): string {
  return versionedAsset('./jackets/thumb-' + id + '.webp', CHARACTERS[id].spriteVersion);
}

/** Art version of each dancer's losing poses; raise it when any of the six pictures changes. */
export const LOSS_VERSION: Record<CharacterId, number> = { neon: 3, ginger: 2, cherry: 2, sage: 2, cadence: 2, drifa: 1 };
