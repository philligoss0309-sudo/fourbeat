import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FULL_CHARACTER_LIST,
  FRAME_TIERS,
  allCharacterAssetSrcs,
  characterTierFrameSrcs,
  cutinStripCandidates,
  tierFrameCount,
  victoryFrameSrcs,
} from '../dancers/characters';
import { blockingAmplitudeForMode, emptyBlocking, sampleBlocking } from '../dancers/dancer';
import { SCROLLABLE_OVERLAY_SELECTOR } from '../rules/input';
import {
  DEFAULT_VISUAL_SETTINGS,
  clampDancerOpacity,
  effectiveDancerOpacity,
  normalizeVisualSettings,
} from '../rules/settings';
import { TRACK_LIST, trackMeta } from '../songs/tracks';
import { COSMETIC_CATALOG, DEFAULT_COSMETICS, evaluateCosmeticUnlocks, type DailyStreakState } from './v12';
import {
  CHARACTER_CHEER_LINES,
  ComboCheerTracker,
  STORY_BEATS,
  createEmptyStoryProgress,
  loadStoryProgress,
  recordLegitRunForStory,
  saveStoryProgress,
  storyBeatsForCharacter,
} from './v13_1';
import { DuoController } from './v14';
import {
  CREW_FINALE_BEAT_ID,
  CUTIN_DURATION_MS,
  DUO_BONUS_BEAT_ID,
  DUO_LINK_UP_TAGS,
  MAX_RESIDENT_SOLO_SETS,
  RESULTS_VICTORY_QUIPS,
  SHOWCASE_TOUR_TITLE_ID,
  SoloFrameLruCache,
  VOCAL_ANTHEM_IDS,
  canRunBakedDuo,
  computeBackdropBakeRect,
  cutinPingPongFrame,
  cutinStepIntervalMs,
  duoLinkUpBannerFor,
  isShowcaseTourComplete,
  isVocalAnthem,
  parseVocalChartNotes,
  resolveCutinVisualMode,
  resultsVictoryQuip,
  shouldFireResultsPeakVocal,
  showcaseTourProgress,
  soloCacheKey,
  type VocalChartFileRaw,
} from './v15';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
  };
}

describe('Fourbeat v15 — 4 Flagship Creator-Tier Vocal OST Anthems & 4-Difficulty Charts', () => {
  it('wires all 4 vocal anthems on disk as lazy-loaded, excluded from sw.js SHELL precache, with valid 4-difficulty tap-only charts', () => {
    expect(VOCAL_ANTHEM_IDS).toEqual(['neon-03', 'ginger-03', 'cherry-03', 'sage-03']);
    const sw = readFileSync('public/sw.js').toString('utf8');

    for (const id of VOCAL_ANTHEM_IDS) {
      expect(TRACK_LIST).toContain(id);
      expect(isVocalAnthem(id)).toBe(true);
      const meta = trackMeta(id);
      expect(meta.vocal).toBe(true);
      expect(meta.lazyAudio).toBe(true);
      expect(meta.chorusPreview).toHaveLength(2);
      expect(meta.vocalCharts?.easy.noteCount).toBeGreaterThan(50);
      expect(meta.vocalCharts?.normal.noteCount).toBeGreaterThan(meta.vocalCharts!.easy.noteCount);
      expect(meta.vocalCharts?.hard.noteCount).toBeGreaterThan(meta.vocalCharts!.normal.noteCount);
      expect(meta.vocalCharts?.expert.noteCount).toBeGreaterThan(meta.vocalCharts!.hard.noteCount);

      const audioPath = 'public/' + meta.audioSrc.slice(2).split('?')[0]!;
      expect(readFileSync(audioPath).length).toBeGreaterThan(1_500_000);
      expect(sw).not.toContain(meta.audioSrc.split('?')[0]!);

      const chartPath = 'public/' + meta.chartSrc!.slice(2).split('?')[0]!;
      const rawChart = JSON.parse(readFileSync(chartPath).toString('utf8')) as VocalChartFileRaw;
      const chillNotes = parseVocalChartNotes(rawChart, 'chill');
      const hardNotes = parseVocalChartNotes(rawChart, 'hard');
      const expertNotes = parseVocalChartNotes(rawChart, 'expert');
      expect(chillNotes.length).toBe(meta.vocalCharts!.easy.noteCount);
      expect(hardNotes.length).toBe(meta.vocalCharts!.hard.noteCount);
      expect(expertNotes.length).toBe(meta.vocalCharts!.expert.noteCount);
      // Tap-only invariant: every note has valid lane 0..3 and non-negative time
      for (const n of hardNotes) {
        expect(n.lane).toBeGreaterThanOrEqual(0);
        expect(n.lane).toBeLessThanOrEqual(3);
        expect(n.time).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('Fourbeat v15 — All 4 Base-Roster 44f Masters (40f Solo + 4f Victory) & 4 Cut-In Strips', () => {
  it('ships 40 solo frames (6/6/12/16) + 4 lazy Victory Loop frames for Neon, Ginger, Cherry, and Sage', () => {
    expect(allCharacterAssetSrcs()).toHaveLength(240);
    const sw = readFileSync('public/sw.js').toString('utf8');

    for (const id of FULL_CHARACTER_LIST) {
      expect(tierFrameCount(id, 'dismal')).toBe(6);
      expect(tierFrameCount(id, 'neutral')).toBe(6);
      expect(tierFrameCount(id, 'high')).toBe(12);
      expect(tierFrameCount(id, 'peak')).toBe(16);
      for (const tier of FRAME_TIERS) {
        const srcs = characterTierFrameSrcs(id, tier);
        expect(srcs).toHaveLength(tierFrameCount(id, tier));
        for (const src of srcs) {
          const clean = 'public/' + src.slice(2).split('?')[0]!;
          expect(readFileSync(clean).length).toBeGreaterThan(1000);
        }
      }

      const victory = victoryFrameSrcs(id, 'default');
      expect(victory).toHaveLength(4);
      for (const src of victory) {
        const clean = 'public/' + src.slice(2).split('?')[0]!;
        expect(readFileSync(clean).length).toBeGreaterThan(1000);
        expect(sw).not.toContain(src.split('?')[0]!);
      }
    }
  });

  it('ships all 4 1536x384 animated arcade cut-in strips (.webp + .png) on disk and excludes them from sw.js SHELL', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).not.toContain('./cutins/');
    for (const id of FULL_CHARACTER_LIST) {
      const candidates = cutinStripCandidates(id, 'default');
      expect(candidates[0]).toContain(`./cutins/${id}-default-cutin.webp`);
      expect(candidates[1]).toContain(`./cutins/${id}-default-cutin.png`);
      expect(readFileSync(`public/cutins/${id}-default-cutin.webp`).length).toBeGreaterThan(5000);
      expect(readFileSync(`public/cutins/${id}-default-cutin.png`).length).toBeGreaterThan(5000);
    }
  });
});

describe('Fourbeat v15 — Narrative Pack, 4-Venue Showcase Tour, Results Quips & Silent Callouts', () => {
  it('unlocks Encore Headliner title + 4-girl finale banter beat upon clearing all 4 vocal anthems', () => {
    expect(COSMETIC_CATALOG.some((c) => c.id === SHOWCASE_TOUR_TITLE_ID && c.kind === 'title')).toBe(true);
    expect(isShowcaseTourComplete(['neon-03', 'ginger-03', 'cherry-03'])).toBe(false);
    expect(isShowcaseTourComplete(['neon-03', 'ginger-03', 'cherry-03', 'sage-03'])).toBe(true);

    const prog = showcaseTourProgress(['neon-03', 'sage-03']);
    expect(prog.cleared).toBe(2);
    expect(prog.total).toBe(4);
    expect(prog.complete).toBe(false);

    const streak: DailyStreakState = {
      currentStreak: 1,
      bestStreak: 1,
      lastPlayedDate: '2026-12-21',
      totalClears: 4,
      bestCombo: 80,
      fcCount: 0,
      apCount: 0,
      clearedTracks: ['neon-03', 'ginger-03', 'cherry-03', 'sage-03'],
    };
    const { newlyUnlocked } = evaluateCosmeticUnlocks(DEFAULT_COSMETICS, streak);
    expect(newlyUnlocked).toContain(SHOWCASE_TOUR_TITLE_ID);

    let story = createEmptyStoryProgress();
    for (const tid of VOCAL_ANTHEM_IDS) {
      story = recordLegitRunForStory(story, {
        character: 'neon',
        trackId: tid,
        maxCombo: 60,
        accuracy: 92,
        grade: 'A',
        reachedPeak: true,
        triggeredDuoLinkUp: tid === 'neon-03',
      }).next;
    }
    expect(story.unlocked).toContain(CREW_FINALE_BEAT_ID);
    expect(story.unlocked).toContain(DUO_BONUS_BEAT_ID);

    const storage = memoryStorage();
    saveStoryProgress(story, storage);
    const reloaded = loadStoryProgress(storage);
    expect(reloaded.clearedTracks).toEqual(VOCAL_ANTHEM_IDS);
    expect(reloaded.duoLinkUps).toBe(1);
    expect(reloaded.unlocked).toContain(CREW_FINALE_BEAT_ID);
    expect(reloaded.unlocked).toContain(DUO_BONUS_BEAT_ID);
  });

  it('ships 12 polished solo beats + crew finale + bonus duo beat, 12 Results Victory quips, and peak vocal pop policy', () => {
    expect(STORY_BEATS).toHaveLength(34); // 26 + 3 Drífa solo + 5 Drífa duo beats
    for (const id of FULL_CHARACTER_LIST) {
      expect(storyBeatsForCharacter(id)).toHaveLength(3);
      expect(RESULTS_VICTORY_QUIPS[id].s_fc.length).toBeGreaterThan(20);
      expect(RESULTS_VICTORY_QUIPS[id].clear.length).toBeGreaterThan(20);
      expect(RESULTS_VICTORY_QUIPS[id].retry.length).toBeGreaterThan(20);
    }
    expect(resultsVictoryQuip('neon', 'S', null).tier).toBe('s_fc');
    expect(resultsVictoryQuip('ginger', 'A', 'fc').tier).toBe('s_fc');
    expect(resultsVictoryQuip('cherry', 'B', null).tier).toBe('clear');
    expect(resultsVictoryQuip('sage', 'D', null).tier).toBe('retry');

    expect(
      shouldFireResultsPeakVocal({ legit: true, grade: 'S', clear: null, focusMode: false, voicesVolume: 0.8, muted: false }),
    ).toBe(true);
    expect(
      shouldFireResultsPeakVocal({ legit: true, grade: 'A', clear: 'fc', focusMode: false, voicesVolume: 0.8, muted: false }),
    ).toBe(true);
    // Excluded on non-legit (Practice / Auto-Play), Focus Mode, muted, or plain A/B/C/D clear
    expect(
      shouldFireResultsPeakVocal({ legit: false, grade: 'S', clear: 'ap', focusMode: false, voicesVolume: 0.8, muted: false }),
    ).toBe(false);
    expect(
      shouldFireResultsPeakVocal({ legit: true, grade: 'S', clear: 'ap', focusMode: true, voicesVolume: 0.8, muted: false }),
    ).toBe(false);
    expect(
      shouldFireResultsPeakVocal({ legit: true, grade: 'S', clear: 'ap', focusMode: false, voicesVolume: 0, muted: false }),
    ).toBe(false);
    expect(
      shouldFireResultsPeakVocal({ legit: true, grade: 'A', clear: null, focusMode: false, voicesVolume: 0.8, muted: false }),
    ).toBe(false);
  });

  it('ships all 16 strictly silent v15 combo cut-in callouts (1200ms) + silent Duo Link-Up tag', () => {
    expect(CHARACTER_CHEER_LINES.neon[50]).toBe('LOCKED IN!');
    expect(CHARACTER_CHEER_LINES.neon[200]).toBe('ELECTRIC ENCORE!');
    expect(CHARACTER_CHEER_LINES.ginger[200]).toBe('BOUNCE QUEEN!');
    expect(CHARACTER_CHEER_LINES.cherry[200]).toBe('BESO DE FUEGO!');
    expect(CHARACTER_CHEER_LINES.sage[200]).toBe('FLOATING FREE!');

    const tracker = new ComboCheerTracker();
    const ev = tracker.onCombo(50, 'neon', { focusMode: false, calmBackground: false });
    expect(ev?.silent).toBe(true);
    expect(ev?.durationMs).toBe(CUTIN_DURATION_MS);
    expect(ev?.line).toBe('LOCKED IN!');

    expect(DUO_LINK_UP_TAGS['neon-ginger'].silent).toBe(true);
    expect(duoLinkUpBannerFor('neon-ginger', false)?.headline).toContain('PRISM × RODEO');
    expect(duoLinkUpBannerFor('neon-ginger', true)).toBeNull();
  });
});

describe('Fourbeat v15 — Engine, Stage Blocking, GPU RAM Hardening, Duo Safety & Dancer Opacity', () => {
  it('lets a selected duo run regardless of alternate outfits, and stays solo with no pair', () => {
    expect(canRunBakedDuo('neon-ginger', 'default', 'default')).toBe(true);
    // A selected duo takes priority over alternate outfits.
    expect(canRunBakedDuo('neon-ginger', 'alt', 'default')).toBe(true);
    expect(canRunBakedDuo('neon-ginger', 'default', 'alt')).toBe(true);
    expect(canRunBakedDuo('neon-ginger', 'alt', 'alt')).toBe(true);
    expect(canRunBakedDuo('cadence-neon', 'alt', 'alt')).toBe(true);
    expect(canRunBakedDuo(null, 'default', 'default')).toBe(false);
  });

  it('evicts least-recently-used solo sets beyond cap=2 and releases img.src', () => {
    const cache = new SoloFrameLruCache<{ src: string }>(MAX_RESIDENT_SOLO_SETS);
    const makeSet = (label: string) => [[{ src: `${label}-1.png` }, { src: `${label}-2.png` }]];
    const sNeon = makeSet('neon');
    const sGinger = makeSet('ginger');
    const sSage = makeSet('sage');

    cache.set(soloCacheKey('neon', 'default'), sNeon);
    cache.set(soloCacheKey('ginger', 'default'), sGinger);
    expect(cache.size).toBe(2);
    // Touch neon so ginger becomes LRU
    cache.get(soloCacheKey('neon', 'default'));
    const evicted = cache.set(soloCacheKey('sage', 'default'), sSage);
    expect(evicted).toEqual(['ginger:default']);
    expect(cache.size).toBe(2);
    expect(sGinger[0]![0]!.src).toBe('');
    expect(sGinger[0]![1]!.src).toBe('');
    expect(sNeon[0]![0]!.src).toBe('neon-1.png');
  });

  it('computes viewport-baked backdrop rects well below 2048x2048 on iPhone Safari', () => {
    const rect = computeBackdropBakeRect(2048, 2048, 374, 641, 2);
    expect(rect.bakeWidth).toBe(748);
    expect(rect.bakeHeight).toBe(1282);
    expect(rect.dw).toBeGreaterThanOrEqual(rect.bakeWidth);
    expect(rect.dh).toBeGreaterThanOrEqual(rect.bakeHeight);
  });

  it('computes Hybrid 2D stage blocking with safe bounds and smooth ARMED re-centering', () => {
    expect(blockingAmplitudeForMode({ focusMode: false, reducedMotion: false, calmBackground: false })).toBe(1);
    expect(blockingAmplitudeForMode({ focusMode: false, reducedMotion: false, calmBackground: true })).toBe(0.45);
    expect(blockingAmplitudeForMode({ focusMode: true, reducedMotion: false, calmBackground: false })).toBe(0);
    expect(blockingAmplitudeForMode({ focusMode: false, reducedMotion: true, calmBackground: false })).toBe(0);

    const out = emptyBlocking();
    sampleBlocking('peak', 3, 664, 280, 1, out, 0);
    expect(Math.abs(out.dx)).toBeGreaterThan(0);
    expect(Math.abs(out.dx)).toBeLessThanOrEqual(56);
    expect(out.scale).toBeGreaterThanOrEqual(0.94);
    expect(out.scale).toBeLessThanOrEqual(1.08);

    // At converge01 = 1 (end of ARMED), dancer is cleanly centered for Duo LOAD_IN
    sampleBlocking('peak', 3, 664, 280, 1, out, 1);
    expect(out.dx).toBe(0);
    expect(out.dy).toBe(0);
    expect(out.scale).toBe(1);

    // DuoController exposes smoothstep armedProgress 0..1 during ARMED
    const duo = new DuoController();
    const armed1 = duo.update({
      beatPos: 2.0, bpm: 120, now: 1000, tier: 'peak', comboBroken: false,
      focusMode: false, duoShowcase: false, assetsReady: true, combo: 55,
    });
    expect(armed1.state).toBe('ARMED');
    expect(armed1.armedProgress).toBe(0);
    const armedMid = duo.update({
      beatPos: 3.0, bpm: 120, now: 1500, tier: 'peak', comboBroken: false,
      focusMode: false, duoShowcase: false, assetsReady: true, combo: 56,
    });
    expect(armedMid.state).toBe('ARMED');
    expect(armedMid.armedProgress).toBeGreaterThan(0.4);
    expect(armedMid.armedProgress).toBeLessThan(0.6);
  });

  it('steps Part 5 Arcade Cut-Ins with beat-synced ping-pong, reduced-motion hero Frame 2, and fallback chain', () => {
    expect(cutinStepIntervalMs(128)).toBe(125);
    expect(cutinStepIntervalMs(168)).toBe(125);
    expect(cutinPingPongFrame(0, false)).toBe(0);
    expect(cutinPingPongFrame(1, false)).toBe(1);
    expect(cutinPingPongFrame(3, false)).toBe(3);
    expect(cutinPingPongFrame(4, false)).toBe(2);
    expect(cutinPingPongFrame(0, true)).toBe(1); // Frame 2 hero static in reduced motion
    expect(resolveCutinVisualMode(true, true, false)).toBe('strip');
    expect(resolveCutinVisualMode(false, true, false)).toBe('portrait-fallback');
    expect(resolveCutinVisualMode(false, false, false)).toBe('text-only');
    expect(resolveCutinVisualMode(true, true, true)).toBe('text-only'); // compact + upscroll
  });

  it('supports Part 6 Dancer Opacity slider (default 100%, 5% step, persisted, Focus override, 0% hides all idols)', () => {
    expect(DEFAULT_VISUAL_SETTINGS.dancerOpacity).toBe(1);
    expect(clampDancerOpacity(0.52)).toBe(0.5);
    expect(clampDancerOpacity(-0.3)).toBe(0);
    expect(clampDancerOpacity(1.4)).toBe(1);
    expect(normalizeVisualSettings({ dancerOpacity: 0.5 }).dancerOpacity).toBe(0.5);
    expect(normalizeVisualSettings({}).dancerOpacity).toBe(1);

    // Multiplicative alpha contract & Focus Mode precedence
    expect(effectiveDancerOpacity(0.5, false)).toBe(0.5);
    expect(effectiveDancerOpacity(0, false)).toBe(0);
    expect(effectiveDancerOpacity(0.85, true)).toBe(0); // Focus Mode overrides without erasing saved 0.85
  });

  it('fixes the iPhone Safari Pause Menu Scroll Trap in CSS and touch guards, bumps sw.js to v25, and preserves PWA icons', () => {
    const css = readFileSync('src/style.css').toString('utf8');
    expect(css).toContain('calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 32px)');
    expect(css).toContain('-webkit-overflow-scrolling: touch');
    expect(css).toContain('overscroll-behavior: contain');
    expect(SCROLLABLE_OVERLAY_SELECTOR).toContain('#pause-layer');
    expect(SCROLLABLE_OVERLAY_SELECTOR).toContain('.pause-card');

    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v106';");
    expect(sw).toContain('pruneStaleVersionedEntries');
    expect(sw).not.toContain('./backdrops/');
    expect(sw).not.toContain('./dancers/alt/');
    expect(sw).not.toContain('./dancers/duo/');
    expect(sw).not.toContain('./dancers/victory/');
    expect(sw).not.toContain('./cutins/');
    expect(sw).not.toContain('./charts/');

    // Custom PWA icons untouched byte-for-byte
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});
