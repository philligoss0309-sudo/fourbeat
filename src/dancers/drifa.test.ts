import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST, isCharacterId } from './characters';
import { DUO_PAIR_LIST } from '../versions/v14';
import { TRACK_LIST } from '../songs/tracks';
import { ALT_OUTFIT_COSMETICS } from '../versions/v12';
import {
  DRIFA_ALT_OUTFIT,
  DRIFA_ASSET_HOOKS,
  DRIFA_DUO_PAIRS,
  DRIFA_HEIGHT_PERCENT,
  DRIFA_PLAYABLE,
  DRIFA_SONG_HOOKS,
  DRIFA_VENUE,
  drifaAltOutfitUnlocked,
  drifaDuoFrameSrcs,
} from './drifa';

const html = readFileSync('index.html', 'utf8');
const onDisk = (src: string) => existsSync('public/' + src.slice(2).split('?')[0]);

describe('Drífa roster wiring', () => {
  it('is in the roster, tracks, duos and outfit gallery', () => {
    expect(DRIFA_PLAYABLE).toBe(true);
    expect(CHARACTER_LIST).toEqual(['neon', 'ginger', 'cherry', 'sage', 'cadence', 'drifa']);
    expect(isCharacterId('drifa')).toBe(true);
    expect(TRACK_LIST.filter((t) => t.startsWith('drifa'))).toEqual(['drifa-01', 'drifa-02', 'drifa-03']);
    expect(DUO_PAIR_LIST.filter((p) => p.includes('drifa'))).toHaveLength(5);
    expect(ALT_OUTFIT_COSMETICS).toHaveLength(6);
  });

  it('has a selectable roster card with her own art', () => {
    const card = html.match(/<button[^>]*id="char-drifa"[\s\S]*?<\/button>/)?.[0] ?? '';
    expect(card).not.toMatch(/\n\s+(hidden|disabled)\n/);
    expect(card).not.toContain('aria-disabled');
    expect(card).toContain('./dancers/drifa-neutral-1.png?v=1');
    expect(card).toContain('Drífa');
  });

  it('records the decided spec', () => {
    expect(DRIFA_HEIGHT_PERCENT).toBe(96);
    expect(DRIFA_VENUE).toBe('Snowdrift Hall');
    expect(DRIFA_ALT_OUTFIT.name).toBe('Frost Court Stage Coat');
    expect(DRIFA_ALT_OUTFIT.cosmeticOnly).toBe(true);
  });

  it('unlocks the Frost Court Stage Coat at 100+ combo as Drífa or two of her songs', () => {
    expect(drifaAltOutfitUnlocked({ bestComboAsDrifa: 99, drifaSongsCleared: 1 })).toBe(false);
    expect(drifaAltOutfitUnlocked({ bestComboAsDrifa: 100, drifaSongsCleared: 0 })).toBe(true);
    expect(drifaAltOutfitUnlocked({ bestComboAsDrifa: 0, drifaSongsCleared: 2 })).toBe(true);
  });

  it('has duo records with each current dancer, 16 frames each, with art on disk', () => {
    expect(DRIFA_DUO_PAIRS.map((p) => p.id)).toEqual(['drifa-neon', 'drifa-ginger', 'drifa-cherry', 'drifa-sage', 'drifa-cadence']);
    expect(DRIFA_DUO_PAIRS.map((p) => p.name)).toEqual(['Prism Frost', 'Rodeo Frost', 'Velvet Frost', 'Moonlit Frost', 'Bell Frost']);
    for (const p of DRIFA_DUO_PAIRS) {
      expect(drifaDuoFrameSrcs(p)).toHaveLength(16);
      expect(p.artReady).toBe(true);
      expect(drifaDuoFrameSrcs(p).every(onDisk)).toBe(true);
    }
  });

  it('lists asset hooks that follow live naming and has every production file on disk', () => {
    expect(DRIFA_ASSET_HOOKS.soloFrames).toHaveLength(40);
    expect(DRIFA_ASSET_HOOKS.altFrames).toHaveLength(28);
    expect(DRIFA_SONG_HOOKS).toHaveLength(3);
    const all = [
      ...DRIFA_ASSET_HOOKS.soloFrames,
      ...DRIFA_ASSET_HOOKS.altFrames,
      DRIFA_ASSET_HOOKS.portrait,
      DRIFA_ASSET_HOOKS.backdrop,
      ...DRIFA_SONG_HOOKS.map((s) => s.audioSrc),
    ];
    // Staged so far: full 40 solo frames, bust, all 28 Frost Court Stage Coat alt frames, all three song MP3s.
    const staged = all.filter(onDisk);
    expect(staged.filter((s) => s.includes('/dancers/drifa-'))).toHaveLength(40);
    expect(staged.filter((s) => s.includes('/alt/'))).toHaveLength(28);
    expect(staged).toContain(DRIFA_ASSET_HOOKS.portrait);
    expect(staged.filter((s) => s.includes('/audio/'))).toHaveLength(3);
    expect(DRIFA_ASSET_HOOKS.victoryFrames.every(onDisk)).toBe(true);
    expect(DRIFA_ASSET_HOOKS.lossFrames.every(onDisk)).toBe(true);
    expect(onDisk(DRIFA_ASSET_HOOKS.backdrop)).toBe(true);
    for (const src of [DRIFA_ASSET_HOOKS.venueProps, DRIFA_ASSET_HOOKS.venueFigure, DRIFA_ASSET_HOOKS.visualizerLayer]) expect(onDisk(src)).toBe(true);
  });
});

describe('Drífa staged handoffs', () => {
  it('keeps the five name callouts unchanged and stages her three voice files byte-identical', async () => {
    const { createHash } = await import('node:crypto');
    const md5 = (p: string) => createHash('md5').update(new Uint8Array(readFileSync('public/' + p.slice(2)))).digest('hex');
    expect(md5('./audio/names/char-neon.mp3')).toBe('21d89cbc5402af657846768d6f3081bf');
    expect(md5('./audio/names/char-ginger.mp3')).toBe('5a88ddb518dfdcf51b6124f3e05ff777');
    expect(md5('./audio/names/char-cherry.mp3')).toBe('1f956c071a2f5ed4ee9815367dd27db8');
    expect(md5('./audio/names/char-sage.mp3')).toBe('c7f911f6787af7db706dbb6f9988096f');
    expect(md5('./audio/names/char-cadence.mp3')).toBe('e65acb9fe5fb52df3cf19e486924d2da');
    expect(md5('./audio/names/char-drifa.mp3')).toBe('1966143694700c20691d174d6375417f');
    expect(md5('./audio/vocals/drifa-hype-1.mp3')).toBe('c4a18989dfe22a4346c46d23a7d829e1');
    expect(md5('./audio/vocals/drifa-peak-1.mp3')).toBe('e46b3a66ecff4f2ee3f4f1372e7ce14b');
  });

  it('puts her narrative copy in the live tables word for word', async () => {
    const n = await import('./drifa-narrative');
    const { STORY_BEATS } = await import('../versions/v13_1');
    const { IDOL_PROFILES } = await import('./profiles');
    const { RESULTS_VICTORY_QUIPS } = await import('../versions/v15');
    expect(n.DRIFA_PROFILE.role).toBe('Death Metal Ice Queen');
    expect(n.DRIFA_PROFILE.summary).toContain('Snowdrift Hall');
    expect(n.DRIFA_STORY_BEATS.map((b) => b.id)).toEqual([
      'drifa-beat-1', 'drifa-beat-2', 'drifa-beat-3',
      'duo-drifa-neon-1', 'duo-drifa-ginger-1', 'duo-drifa-cherry-1', 'duo-drifa-sage-1', 'duo-drifa-cadence-1',
    ]);
    expect(n.DRIFA_STORY_BEATS.every((b) => b.optInOnly && b.lines.length === 4)).toBe(true);
    for (const beat of n.DRIFA_STORY_BEATS) expect(STORY_BEATS).toContain(beat);
    expect(IDOL_PROFILES.drifa).toMatchObject({ role: n.DRIFA_PROFILE.role, quote: n.DRIFA_PROFILE.quote, summary: n.DRIFA_PROFILE.summary, crew: n.DRIFA_PROFILE.crew });
    expect(RESULTS_VICTORY_QUIPS.drifa).toEqual(n.DRIFA_RESULTS_VICTORY_QUIPS);
  });

  it('frost-stomp is silent, rests under reduced motion, and lands once', async () => {
    const { computeFrostStompMotion } = await import('./drifa-fx');
    expect(computeFrostStompMotion(300, 1200, true, -1)).toMatchObject({ offsetY: 0, crack: 0, silent: true });
    const land = computeFrostStompMotion(0.27 * 1200, 1200, false, -1);
    expect(land.offsetY).toBeCloseTo(0.06, 5);
    expect(land.scaleY).toBeLessThan(1);
    expect(land.scaleX).toBeGreaterThan(1);
    expect(computeFrostStompMotion(0.6 * 1200, 1200, false, -1).offsetY).toBe(0);
  });
});

describe('Drífa staged songs', () => {
  it('lists all three songs, with audio and charts byte-identical', async () => {
    const { createHash } = await import('node:crypto');
    const { DRIFA_STAGED_SONGS } = await import('./drifa');
    const { TRACK_LIST } = await import('../songs/tracks');
    const md5 = (p: string) => createHash('md5').update(new Uint8Array(readFileSync('public/' + p.slice(2)))).digest('hex');
    expect(DRIFA_STAGED_SONGS.map((s) => s.title)).toEqual(['Glacier Crown', 'Black Ice Procession', 'Whiteout']);
    for (const song of DRIFA_STAGED_SONGS) {
      expect(md5(song.audioSrc)).toBe(song.audioMd5);
      expect(md5(song.chartSrc)).toBe(song.chartMd5);
      const chart = JSON.parse(readFileSync('public/' + song.chartSrc.slice(2), 'utf8'));
      expect(chart.status).toBe('STAGED DRAFT - machine-generated chart, not playtested, offset not confirmed by ear, not in the live game');
      expect(chart.titleStatus).toBe('working title, not approved');
      expect(song.selectable).toBe(true);
    }
    expect(DRIFA_STAGED_SONGS[1].tempoAmbiguous).toBe(true);
    expect(TRACK_LIST).toHaveLength(18);
    const { trackMeta } = await import('../songs/tracks');
    const { parseVocalChartNotes } = await import('../versions/v15');
    for (const song of DRIFA_STAGED_SONGS) {
      const meta = trackMeta(song.id);
      expect([meta.title, meta.bpm, meta.firstBeatOffset]).toEqual([song.title, song.bpm, song.firstBeatOffsetSec]);
      const chart = JSON.parse(readFileSync('public/charts/' + song.id + '.json', 'utf8'));
      for (const [level, summary] of Object.entries(meta.vocalCharts!)) {
        expect(parseVocalChartNotes(chart, level as 'easy')).toHaveLength(summary.noteCount);
      }
    }
  });

  it('never borrows another dancer\'s voice, stage or meter', async () => {
    const { characterHypeVocal, characterPeakVocal, characterNameVocal, NAME_CALLOUT_SRCS } = await import('../sound/barks');
    const { characterStageIdentity } = await import('../versions/v14');
    const { comboMeterStyleFor } = await import('../versions/v13_1');
    expect([characterNameVocal('drifa'), characterHypeVocal('drifa'), characterPeakVocal('drifa')]).toEqual(['drifa-name', 'drifa-hype', 'drifa-peak']);
    expect(NAME_CALLOUT_SRCS.drifa).toBe('./audio/names/char-drifa.mp3');
    expect(characterStageIdentity('drifa').venueWorkingTitle).toBe('Snowdrift Hall');
    expect(comboMeterStyleFor('drifa').cssClass).toBe('combo-style-drifa');
  });
});
