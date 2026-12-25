/**
 * Drífa (sixth dancer). Wired into the build; not yet published.
 * Spec: /workspace/fourbeat/DRIFA_COMBINED_SPEC_DRAFT.md (SmokeDuck, Dec 24, 2026).
 */

export const DRIFA_ID = 'drifa' as const;
export type DrifaId = typeof DRIFA_ID;

/** Flip to true only when every required production asset is present and checked. */
export const DRIFA_PLAYABLE = true;

export const DRIFA_NAME = 'Drífa';
/** Tallest dancer by far. Height is drawn into the art; the stage never rescales her. */
export const DRIFA_HEIGHT_PERCENT = 96;
export const DRIFA_VENUE = 'Snowdrift Hall';
export const DRIFA_NOTE_SHAPE = 'three-spike-ice-crown' as const;
/** Pale glacier blue accent, recommended mockup start (not a lock). */
export const DRIFA_ACCENT = '#A8E6FF';

/** Alternate outfit. Default outfit stays the black leather stage kit. */
export const DRIFA_ALT_OUTFIT = {
  id: 'outfit-drifa-alt',
  character: DRIFA_ID,
  name: 'Frost Court Stage Coat',
  unlockHint: 'Hit 100+ Max Combo as Drífa, or clear two of her songs',
  cosmeticOnly: true as const,
};

export interface DrifaOutfitProgress {
  /** Best max combo reached in a legit run as Drífa. */
  bestComboAsDrifa: number;
  /** Distinct Drífa songs cleared (legit runs). */
  drifaSongsCleared: number;
}

/** Decided unlock: 100+ max combo as Drífa, or clear two of her songs. */
export function drifaAltOutfitUnlocked(p: DrifaOutfitProgress): boolean {
  return p.bestComboAsDrifa >= 100 || p.drifaSongsCleared >= 2;
}

/** Working titles from the music recommendations; titles are not locked. Audio and charts not produced. */
export const DRIFA_SONG_HOOKS = [
  { id: 'drifa-01', title: 'Glacier Crown', targetBpm: 152, audioSrc: './audio/tracks/drifa-01-glacier-crown.mp3', chartSrc: './charts/drifa-01.json', jacketSrc: './jackets/jacket-drifa.png' },
  { id: 'drifa-02', title: 'Black Ice Procession', targetBpm: 88, audioSrc: './audio/tracks/drifa-02-black-ice-procession.mp3', chartSrc: './charts/drifa-02.json', jacketSrc: './jackets/jacket-drifa.png' },
  { id: 'drifa-03', title: 'Whiteout', targetBpm: 196, audioSrc: './audio/tracks/drifa-03-whiteout.mp3', chartSrc: './charts/drifa-03.json', jacketSrc: './jackets/jacket-drifa.png' },
] as const;

/**
 * Staged songs, copied unchanged into public/audio/tracks and public/charts.
 * SmokeDuck, 3:59 PM PT: "Yeah I like all 3 Drífa tracks".
 * NOT in TRACK_LIST / TrackId: they stay unreachable while Drífa is hidden.
 * Every chart is machine-generated, not playtested, offset not confirmed by ear. Titles are working titles.
 */
export const DRIFA_STAGED_SONGS = [
  {
    id: 'drifa-01',
    title: 'Glacier Crown',
    titleStatus: 'working title, not approved',
    bpm: 152.0,
    firstBeatOffsetSec: 0.148,
    audioSrc: './audio/tracks/drifa-01-glacier-crown.mp3',
    chartSrc: './charts/drifa-01.json',
    audioMd5: '25ef999aa3873c31752350cac9199fdc',
    chartMd5: '79e40708a726c6258e5605164b20ffa5',
    chartStatus: 'STAGED DRAFT - machine-generated chart, not playtested, offset not confirmed by ear, not in the live game',
    tempoAmbiguous: false,
    selectable: true,
  },
  {
    id: 'drifa-02',
    title: 'Black Ice Procession',
    titleStatus: 'working title, not approved',
    bpm: 87.99,
    firstBeatOffsetSec: 0.655,
    audioSrc: './audio/tracks/drifa-02-black-ice-procession.mp3',
    chartSrc: './charts/drifa-02.json',
    audioMd5: '10bdbafc79e080849e4a2ebb57d40ee7',
    chartMd5: '9a072ef6149e6ca22d86cc897d654dac',
    chartStatus: 'STAGED DRAFT - machine-generated chart, not playtested, offset not confirmed by ear, not in the live game',
    /** Tempo analysis reads 176 about as strongly as 88; offset is the weakest of the three. */
    tempoAmbiguous: true,
    selectable: true,
  },
  {
    id: 'drifa-03',
    title: 'Whiteout',
    titleStatus: 'working title, not approved',
    bpm: 196.0,
    firstBeatOffsetSec: 0.276,
    audioSrc: './audio/tracks/drifa-03-whiteout.mp3',
    chartSrc: './charts/drifa-03.json',
    audioMd5: '2eccc0e44ee72b25bba41a8b61e51e57',
    chartMd5: 'eb8c9a5aa2857d2b923373b0f6202cc8',
    chartStatus: 'STAGED DRAFT - machine-generated chart, not playtested, offset not confirmed by ear, not in the live game',
    tempoAmbiguous: false,
    selectable: true,
  },
] as const;

/** Frost Court Stage Coat: all 28 alt frames (6/6/8/8) are staged from the production delivery. Unreferenced while hidden. */
export const DRIFA_ALT_OUTFIT_COMPLETE = true;

const tiers = (prefix: string, counts: Record<string, number> = { dismal: 6, neutral: 6, high: 12, peak: 16 }): string[] => {
  const out: string[] = [];
  for (const [tier, n] of Object.entries(counts)) for (let i = 1; i <= n; i++) out.push(`${prefix}-${tier}-${i}.png`);
  return out;
};

export const DRIFA_ALT_FRAMES_STAGED: readonly string[] = tiers('./dancers/alt/drifa-alt', { dismal: 6, neutral: 6, high: 8, peak: 8 });

/** Expected production paths, following the live naming conventions. None of these files exist yet. */
export const DRIFA_ASSET_HOOKS = {
  soloFrames: tiers('./dancers/drifa'),
  // Parity: 28 alt frames (6/6/8/8), as Cadence and Ginger ship.
  altFrames: tiers('./dancers/alt/drifa-alt', { dismal: 6, neutral: 6, high: 8, peak: 8 }),
  victoryFrames: [1, 2, 3, 4].map((i) => `./dancers/victory/drifa-default-victory-${i}.png`),
  lossFrames: [1, 2, 3, 4, 5, 6].map((i) => `./dancers/loss/drifa-loss-${i}.png`),
  portrait: './portraits/drifa-bust.png',
  jacket: './jackets/jacket-drifa.png',
  cutinStrip: ['./cutins/drifa-default-cutin.webp', './cutins/drifa-default-cutin.png'],
  backdrop: './backdrops/stage-drifa.webp',
  venueProps: './venue/props-drifa.png',
  venueFigure: './venue/figure-drifa.png',
  visualizerLayer: './fever/visualizer-gw2-drifa-layer.png',
  voice: {
    name: './audio/names/char-drifa.mp3',
    hype: './audio/vocals/drifa-hype-1.mp3',
    peak: './audio/vocals/drifa-peak-1.mp3',
  },
} as const;

export type DrifaPartner = 'neon' | 'ginger' | 'cherry' | 'sage' | 'cadence';
export interface DrifaDuoPairRecord {
  id: `drifa-${DrifaPartner}`;
  members: readonly [DrifaId, DrifaPartner];
  /** Recommended pairing name. */
  name: string;
  dir: string;
  inFrames: 4;
  loopFrames: 8;
  outFrames: 4;
  artReady: true;
}

/** Duos with each current dancer (decided). Default-outfit duo art only; alt-costume duo variants are parked. */
export const DRIFA_DUO_PAIRS: readonly DrifaDuoPairRecord[] = (
  [
    ['neon', 'Prism Frost'],
    ['ginger', 'Rodeo Frost'],
    ['cherry', 'Velvet Frost'],
    ['sage', 'Moonlit Frost'],
    ['cadence', 'Bell Frost'],
  ] as const
).map(([partner, name]) => ({
  id: `drifa-${partner}` as const,
  members: [DRIFA_ID, partner] as const,
  name,
  dir: `./dancers/duo/drifa-${partner}/`,
  inFrames: 4 as const,
  loopFrames: 8 as const,
  outFrames: 4 as const,
  artReady: true as const,
}));

export function drifaDuoFrameSrcs(pair: DrifaDuoPairRecord): string[] {
  const base = `${pair.dir}${pair.id}`;
  return [
    ...Array.from({ length: pair.inFrames }, (_, i) => `${base}-in-${i + 1}.png`),
    ...Array.from({ length: pair.loopFrames }, (_, i) => `${base}-loop-${i + 1}.png`),
    ...Array.from({ length: pair.outFrames }, (_, i) => `${base}-out-${i + 1}.png`),
  ];
}

export function drifaDuoPickerThumbSrc(pair: DrifaDuoPairRecord): string {
  return `./ui/duo-picker/pairs/pair-${pair.id}.png`;
}

/**
 * Three-spike ice crown note (chosen by SmokeDuck over the Faceted Ice Shard).
 * Geometry from the UI & VFX crown comparison sketch (three sharp spikes up, flat base with small chamfers).
 */
export function traceDrifaIceCrown(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const c = Math.min(w * 0.08, h * 0.22);
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.42);
  ctx.lineTo(x + w * 0.14, y);
  ctx.lineTo(x + w * 0.3, y + h * 0.36);
  ctx.lineTo(x + w * 0.5, y + h * 0.02);
  ctx.lineTo(x + w * 0.7, y + h * 0.36);
  ctx.lineTo(x + w * 0.86, y);
  ctx.lineTo(x + w, y + h * 0.42);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.closePath();
}

/** Recommended combo styling: Grenze upright 900 (font not yet added to the Google Fonts link). */
export const DRIFA_COMBO_STYLE = {
  cssClass: 'combo-style-drifa',
  fontFamily: "'Grenze', 'Oxanium', serif",
  fontWeight: 900,
  letterSpacing: '0.04em',
  primaryColor: '#f4fbff',
  glowColor: '#a8e6ff',
  secondaryGlow: '#5f7fa6',
} as const;

/**
 * Six-dancer select layout: 6 across on wide screens, 3 by 2 on phones.
 * The six-card grid applies only while six roster cards are visible, so the five-dancer
 * roster keeps its current 5-across / 3+2 layout until Drífa's slot is shown.
 */
export function syncRosterLayout(grid: HTMLElement | null = typeof document === 'undefined' ? null : document.getElementById('char-grid')): number {
  if (!grid) return 0;
  const visible = Array.from(grid.querySelectorAll<HTMLElement>('.char-card')).filter((c) => !c.hidden).length;
  grid.classList.toggle('char-grid-six', visible >= 6);
  grid.closest('#app')?.classList.toggle('roster-six', visible >= 6);
  return visible;
}
