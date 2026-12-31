import { existsSync, readdirSync } from 'node:fs';
import { trackMeta } from '../songs/tracks';
import { parseVocalChartNotes } from '../versions/v15';
import { isOnlineTrack } from '../online/view';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { characterHypeVocal, characterPeakVocal } from '../sound/barks';
import {
  CHARACTER_LIST,
  CHARACTERS,
  FRAME_TIERS,
  characterTierFrameSrcs,
  cutinStripCandidates,
  hasFullKit,
  isCharacterId,
  portraitSrc,
  victoryFrameSrcs,
} from './characters';
import { DEFAULT_COSMETICS, equippedOutfitFor } from '../versions/v12';
import { ComboCheerTracker } from '../versions/v13_1';
import { characterStageIdentity, duoPairForCharacter } from '../versions/v14';
import { IDOL_PROFILES } from './profiles';
import { createEmptyStoryProgress, recordLegitRunForStory, storyBeatsForCharacter } from '../versions/v13_1';
import { resultsVictoryQuip } from '../versions/v15';

const file = (src: string) => readFileSync(`public/${src.slice(2).split('?')[0]}`);

describe('Cadence preview (staged, not parity complete)', () => {
  it('is selectable with every frame and portrait she references present', () => {
    expect(CHARACTER_LIST).toContain('cadence');
    expect(isCharacterId('cadence')).toBe(true);
    expect(hasFullKit('cadence')).toBe(false);
    const frames = FRAME_TIERS.flatMap((t) => characterTierFrameSrcs('cadence', t));
    expect(frames).toHaveLength(40);
    for (const src of [...frames, portraitSrc('cadence'), CHARACTERS.cadence.previewSrc]) {
      expect(file(src).length).toBeGreaterThan(0);
    }
  });

  it('borrows no other character voice, strip art, venue, outfit or default duo', () => {
    expect(characterHypeVocal('cadence')).toBe('cadence-hype');
    expect(characterPeakVocal('cadence')).toBe('cadence-peak');
    expect(cutinStripCandidates('cadence').every((src) => src.includes('cadence-default-cutin'))).toBe(true);
    expect(victoryFrameSrcs('cadence')).toHaveLength(4);
    const cheer = new ComboCheerTracker().onCombo(50, 'cadence', { focusMode: false, calmBackground: false });
    expect(cheer?.line).toBe('GUARD UP!');
    expect(cheer?.silent).toBe(true);
    expect(resultsVictoryQuip('cadence', 'S', 'fc').text).toMatch(/^Clean combination/);
    expect(characterStageIdentity('cadence').backdropSrc).toContain('stage-cadence.webp');
    expect(equippedOutfitFor(DEFAULT_COSMETICS, 'cadence')).toBe('default');
    expect(duoPairForCharacter('cadence')).toBeNull();
  });

  it('has the narrative card and three opt-in beats; beat 2 at 2 clears, beat 3 matching Pink Robe & White Shorts', () => {
    expect(IDOL_PROFILES.cadence.role).toBe('Pop-Punk Boxer');
    expect(IDOL_PROFILES.cadence.quote).toBe('Guard up. Count it with me. One, two, three!');
    const beats = storyBeatsForCharacter('cadence');
    expect(beats.map((b) => b.id)).toEqual(['cadence-beat-1', 'cadence-beat-2', 'cadence-beat-3']);
    expect(beats.every((b) => b.optInOnly && b.lines.length === 4)).toBe(true);
    let state = createEmptyStoryProgress();
    expect(state.unlocked).toContain('cadence-beat-1');
    const run = { character: 'cadence' as const, trackId: null, maxCombo: 10, accuracy: 50, grade: 'D' as const, reachedPeak: false };
    for (let n = 1; n <= 4; n++) {
      state = recordLegitRunForStory(state, run).next;
      expect(state.unlocked.includes('cadence-beat-2')).toBe(n >= 2);
      expect(state.unlocked.includes('cadence-beat-3')).toBe(false);
    }
    // Beat 3: 100+ max combo as Cadence...
    const combo = recordLegitRunForStory(createEmptyStoryProgress(), { ...run, maxCombo: 99 }).next;
    expect(combo.unlocked).not.toContain('cadence-beat-3');
    const combo100 = recordLegitRunForStory(combo, { ...run, maxCombo: 100 }).next;
    expect(combo100.unlocked).toContain('cadence-beat-3');
    // ...or clearing Ring the Bell and Round Three.
    const one = recordLegitRunForStory(createEmptyStoryProgress(), { ...run, trackId: 'cadence-01' }).next;
    expect(one.unlocked).not.toContain('cadence-beat-3');
    const both = recordLegitRunForStory(one, { ...run, trackId: 'cadence-02' }).next;
    expect(both.unlocked).toContain('cadence-beat-3');
    // Another dancer's combo does not unlock it.
    const other = recordLegitRunForStory(createEmptyStoryProgress(), { ...run, character: 'neon', maxCombo: 150 }).next;
    expect(other.unlocked).not.toContain('cadence-beat-3');
  });
});

describe('Cadence staged tracks (working titles, machine charts)', () => {
  it('registers three songs whose audio and charts load', () => {
    const titles = { 'cadence-01': 'Ring the Bell', 'cadence-02': 'Round Three', 'cadence-03': 'Split Decision' } as const;
    for (const [id, title] of Object.entries(titles) as [keyof typeof titles, string][]) {
      const meta = trackMeta(id);
      expect(meta.title).toBe(title);
      expect(readFileSync('public/' + meta.audioSrc.slice(2).split('?')[0]).length).toBeGreaterThan(1_000_000);
      const chart = JSON.parse(readFileSync('public/' + meta.chartSrc!.slice(2).split('?')[0], 'utf8'));
      expect(chart.bpm).toBe(meta.bpm);
      expect(chart.firstBeatOffsetSec).toBe(meta.firstBeatOffset);
      for (const difficulty of ['chill', 'normal', 'hard'] as const) {
        const notes = parseVocalChartNotes(chart, difficulty);
        expect(notes.length).toBeGreaterThan(100);
        expect(notes[notes.length - 1]!.time).toBeLessThan(meta.duration);
      }
      // Online offers every shipped song; the relay keeps no list.
      expect(isOnlineTrack(id)).toBe(true);
    }
  });
});

describe('Cadence production frames', () => {
  it('ships the production files byte for byte and precaches her solo set', () => {
    const production = '/workspace/fourbeat-cadence-production/';
    // The manifest and production art live beside the staged copy, not in the repo, so CI skips the byte check.
    const manifest = '../cadence-production-files.txt';
    const files = existsSync(manifest) ? readFileSync(manifest, 'utf8').trim().split('\n').map((line) => line.split('\t') as [string, string]) : [];
    if (existsSync(manifest)) expect(files).toHaveLength(86);
    for (const [from, to] of files) {
      if (existsSync(production + from)) expect(readFileSync('public/' + to).toString('base64') === readFileSync(production + from).toString('base64'), to).toBe(true);
      else expect(existsSync('public/' + to)).toBe(true);
    }
    expect(readdirSync('public/dancers/alt').filter((f) => f.startsWith('cadence'))).toHaveLength(28);
    expect(FRAME_TIERS.flatMap((t) => characterTierFrameSrcs('cadence', t))).toHaveLength(40);
    const sw = readFileSync('public/sw.js', 'utf8');
    for (const src of FRAME_TIERS.flatMap((t) => characterTierFrameSrcs('cadence', t))) expect(sw).toContain(src);
  });
});
