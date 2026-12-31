import { describe, expect, it } from 'vitest';
import { loadStoryProgress } from './v13_1';
import { Run } from '../rules/game';
import { DEFAULT_VISUAL_SETTINGS, normalizeVisualSettings } from '../rules/settings';
import type { Note } from '../rules/types';
import {
  CHARACTER_STINGS,
  COSMETIC_CATALOG,
  DEFAULT_COSMETICS,
  EMPTY_AB_LOOP,
  EMPTY_STREAK,
  GamepadPoller,
  bucketHeatmapSamples,
  canSaveLegitProgress,
  clampPracticeRate,
  collectAutoPlayHits,
  computeTimingStats,
  cosmeticBadgeState,
  decodeGhostBlob,
  encodeGhostBlob,
  encodeYoutubeChartHash,
  equipCosmetic,
  evaluateCosmeticUnlocks,
  loadDailyStreak,
  formatPracticeBadge,
  ghostPaceDelta,
  hasUnseenCosmetics,
  isAbLoopActive,
  markCosmeticsSeen,
  nearestYoutubeRate,
  parseYoutubeChartHash,
  recordLegitRunInStreak,
  setLoopPointA,
  setLoopPointB,
  shouldPlayCharacterSting,
  shouldTriggerAbLoop,
  type GhostReplay,
  type HitSample,
} from './v12';

describe('Fourbeat v12 — Practice Mode (A-B Loop & Pitch-Preserved Rate Mod)', () => {
  it('clamps practice rates to supported 0.5x-1.5x steps and maps YouTube rates cleanly', () => {
    expect(clampPracticeRate(0.2)).toBe(0.5);
    expect(clampPracticeRate(0.74)).toBe(0.75);
    expect(clampPracticeRate(0.9)).toBe(0.9);
    expect(clampPracticeRate(1.0)).toBe(1.0);
    expect(clampPracticeRate(1.25)).toBe(1.25);
    expect(clampPracticeRate(2.5)).toBe(1.5);
    expect(clampPracticeRate('bad')).toBe(1.0);

    expect(nearestYoutubeRate(0.5)).toBe(0.5);
    expect(nearestYoutubeRate(0.75)).toBe(0.75);
    expect(nearestYoutubeRate(0.9)).toBe(1);
    expect(nearestYoutubeRate(1.1)).toBe(1);
    expect(nearestYoutubeRate(1.25)).toBe(1.25);
    expect(nearestYoutubeRate(1.5)).toBe(1.5);
  });

  it('validates A-B loop bounds, triggers loop wrap, and excludes Practice/Auto-Play from legit saves', () => {
    const withA = setLoopPointA(EMPTY_AB_LOOP, 12.5);
    expect(withA).toEqual({ a: 12.5, b: null });
    expect(isAbLoopActive(withA)).toBe(false);

    const withAB = setLoopPointB(withA, 28.0, 60);
    expect(withAB).toEqual({ a: 12.5, b: 28 });
    expect(isAbLoopActive(withAB)).toBe(true);
    expect(shouldTriggerAbLoop(withAB, 27.9)).toBe(false);
    expect(shouldTriggerAbLoop(withAB, 28.0)).toBe(true);

    // Setting A past B clears B
    const resetB = setLoopPointA(withAB, 30);
    expect(resetB).toEqual({ a: 30, b: null });

    // Legit progress guard
    expect(canSaveLegitProgress({ rate: 1.0, loop: EMPTY_AB_LOOP, autoPlay: false })).toBe(true);
    expect(canSaveLegitProgress({ rate: 0.75, loop: EMPTY_AB_LOOP, autoPlay: false })).toBe(false);
    expect(canSaveLegitProgress({ rate: 1.0, loop: withAB, autoPlay: false })).toBe(false);
    expect(canSaveLegitProgress({ rate: 1.0, loop: EMPTY_AB_LOOP, autoPlay: true })).toBe(false);

    expect(formatPracticeBadge(0.75, withAB)).toContain('0.75×');
    expect(formatPracticeBadge(0.75, withAB)).toContain('A–B');
  });

  it('resets notes cleanly from loop point A onward via Run.seekLoop', () => {
    const notes: Note[] = [
      { time: 5, lane: 0, judged: true, skipped: false, judgement: 'perfect' },
      { time: 12.5, lane: 1, judged: true, skipped: false, judgement: 'great' },
      { time: 14.0, lane: 2, judged: true, skipped: false, judgement: 'miss' },
    ];
    const run = new Run();
    run.load(notes, { bpm: 120, duration: 30, difficulty: 'normal', mode: 'synth' });
    run.seekLoop(12.5);
    expect(run.notes[0].skipped).toBe(true);
    expect(run.notes[1].judged).toBe(false);
    expect(run.notes[1].skipped).toBe(false);
    expect(run.notes[2].judged).toBe(false);
  });
});

describe('Fourbeat v12 — Timing Heatmap, Ghost Replay & YouTube Chart Seed', () => {
  it('computes mean ms, std dev, Early/Perfect/Late distribution, and heatmap buckets', () => {
    const samples: HitSample[] = [
      { time: 2, deltaMs: -50, judgement: 'great', lane: 0 },
      { time: 10, deltaMs: 0, judgement: 'perfect', lane: 1 },
      { time: 20, deltaMs: 10, judgement: 'perfect', lane: 2 },
      { time: 30, deltaMs: 40, judgement: 'great', lane: 3 },
      { time: 40, deltaMs: 0, judgement: 'miss', lane: 0 },
    ];
    const stats = computeTimingStats(samples);
    expect(stats.count).toBe(5);
    expect(stats.hitCount).toBe(4);
    expect(stats.missCount).toBe(1);
    expect(stats.meanMs).toBe(0);
    expect(stats.stdDevMs).toBeGreaterThan(30);
    expect(stats.earlyCount).toBe(1);
    expect(stats.perfectCount).toBe(2);
    expect(stats.lateCount).toBe(1);
    expect(stats.earlyPct + stats.perfectPct + stats.latePct).toBe(100);

    const buckets = bucketHeatmapSamples(samples, 60, 12);
    expect(buckets).toHaveLength(12);
    expect(buckets.reduce((acc, b) => acc + b.count, 0)).toBe(5);
    expect(buckets.reduce((acc, b) => acc + b.missCount, 0)).toBe(1);
  });

  it('round-trips shareable Ghost blobs safely, rejects malformed input, and interpolates pace delta', () => {
    const ghost: GhostReplay = {
      v: 1,
      trackKey: 'neon-01',
      trackTitle: 'Arcade Afterglow',
      difficulty: 'normal',
      characterId: 'neon',
      score: 42500,
      accuracy: 98.4,
      grade: 'S',
      maxCombo: 64,
      samples: [
        { t: 0, s: 0, c: 0, g: 60 },
        { t: 10, s: 10000, c: 20, g: 85 },
        { t: 20, s: 25000, c: 45, g: 100 },
      ],
      createdAt: '2026-12-21',
    };
    const encoded = encodeGhostBlob(ghost);
    const decoded = decodeGhostBlob(`https://philligoss0309-sudo.github.io/fourbeat/#ghost=${encoded}`);
    expect(decoded).not.toBeNull();
    expect(decoded?.score).toBe(42500);
    expect(decoded?.characterId).toBe('neon');
    expect(decoded?.samples).toHaveLength(3);

    // Midpoint interpolation at t = 15 -> ghost score 17500
    expect(ghostPaceDelta(18000, decoded as GhostReplay, 15)).toBe(500);
    expect(ghostPaceDelta(17000, decoded as GhostReplay, 15)).toBe(-500);

    // Malformed / tampered input rejected cleanly
    expect(decodeGhostBlob('')).toBeNull();
    expect(decodeGhostBlob('not-valid-base64!!!')).toBeNull();
    expect(decodeGhostBlob(btoa(JSON.stringify({ v: 99, trackKey: 'x' })))).toBeNull();
  });

  it('encodes and parses ToS-compliant YouTube Chart-Seed URL hashes', () => {
    const hash = encodeYoutubeChartHash({
      videoId: 'dQw4w9WgXcQ',
      bpm: 113,
      offsetMs: -15,
      difficulty: 'hard',
    });
    expect(hash).toBe('#yt=dQw4w9WgXcQ&bpm=113&offset=-15&diff=hard');
    const parsed = parseYoutubeChartHash(hash);
    expect(parsed).toEqual({
      videoId: 'dQw4w9WgXcQ',
      bpm: 113,
      offsetMs: -15,
      difficulty: 'hard',
    });
    // Clamps out-of-range values & rejects invalid video IDs
    expect(parseYoutubeChartHash('#yt=dQw4w9WgXcQ&bpm=999&offset=-999&diff=unknown')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      bpm: 220,
      offsetMs: -200,
      difficulty: 'normal',
    });
    expect(parseYoutubeChartHash('#yt=bad')).toBeNull();
  });
});

describe('Fourbeat v12 — Character Hit Stings, Daily Streak, Cosmetics, Gamepad & Auto-Play', () => {
  it('defines distinct Web Audio hit stings for all 4 characters and respects Bluetooth Hitsound-Mute', () => {
    expect(Object.keys(CHARACTER_STINGS).sort()).toEqual(['cherry', 'ginger', 'neon', 'sage']);
    for (const spec of Object.values(CHARACTER_STINGS)) {
      expect(spec.hpfHz).toBeGreaterThanOrEqual(260);
      expect(spec.freqs).toHaveLength(3);
    }
    expect(shouldPlayCharacterSting({ enabled: true, bluetoothMute: false, hitsoundVolume: 80, combo: 10, judgement: 'perfect' })).toBe(true);
    expect(shouldPlayCharacterSting({ enabled: true, bluetoothMute: true, hitsoundVolume: 80, combo: 10, judgement: 'perfect' })).toBe(false);
    expect(shouldPlayCharacterSting({ enabled: true, bluetoothMute: false, hitsoundVolume: 0, combo: 10, judgement: 'perfect' })).toBe(false);
    expect(shouldPlayCharacterSting({ enabled: false, bluetoothMute: false, hitsoundVolume: 80, combo: 10, judgement: 'perfect' })).toBe(false);
    expect(shouldPlayCharacterSting({ enabled: true, bluetoothMute: false, hitsoundVolume: 80, combo: 11, judgement: 'perfect' })).toBe(false);
    expect(shouldPlayCharacterSting({ enabled: true, bluetoothMute: false, hitsoundVolume: 80, combo: 10, judgement: 'great' })).toBe(false);
  });

  it('tracks Daily Streak rollover/reset and Cosmetic LOCKED -> NEW! -> READY -> EQUIPPED flow', () => {
    const day1 = recordLegitRunInStreak(EMPTY_STREAK, { dateKey: '2026-12-19', trackId: 'neon-01', maxCombo: 55, clear: null });
    expect(day1.currentStreak).toBe(1);
    expect(day1.totalClears).toBe(1);

    // Same day does not double-increment streak
    const day1Again = recordLegitRunInStreak(day1, { dateKey: '2026-12-19', trackId: 'ginger-01', maxCombo: 60, clear: null });
    expect(day1Again.currentStreak).toBe(1);
    expect(day1Again.totalClears).toBe(2);

    // Next consecutive day increments
    const day2 = recordLegitRunInStreak(day1Again, { dateKey: '2026-12-20', trackId: 'sage-01', maxCombo: 110, clear: 'fc' });
    expect(day2.currentStreak).toBe(2);
    expect(day2.bestStreak).toBe(2);

    // Skipping a day resets currentStreak to 1 while preserving bestStreak
    const day4 = recordLegitRunInStreak(day2, { dateKey: '2026-12-22', trackId: 'cherry-01', maxCombo: 80, clear: null });
    expect(day4.currentStreak).toBe(1);
    expect(day4.bestStreak).toBe(2);

    // Cosmetics flow: LOCKED -> NEW! -> READY -> EQUIPPED
    expect(cosmeticBadgeState(DEFAULT_COSMETICS, 'frame-prism')).toBe('locked');
    const { next: afterUnlock, newlyUnlocked } = evaluateCosmeticUnlocks(DEFAULT_COSMETICS, day1);
    expect(newlyUnlocked).toContain('frame-prism');
    expect(newlyUnlocked).toContain('title-weaver');
    expect(cosmeticBadgeState(afterUnlock, 'frame-prism')).toBe('new');
    expect(hasUnseenCosmetics(afterUnlock)).toBe(true);

    const afterSeen = markCosmeticsSeen(afterUnlock);
    expect(cosmeticBadgeState(afterSeen, 'frame-prism')).toBe('ready');
    expect(hasUnseenCosmetics(afterSeen)).toBe(false);

    const afterEquip = equipCosmetic(afterSeen, 'frame-prism');
    expect(cosmeticBadgeState(afterEquip, 'frame-prism')).toBe('equipped');
    expect(afterEquip.equippedFrame).toBe('frame-prism');
    expect(COSMETIC_CATALOG.length).toBeGreaterThanOrEqual(8);
  });

  it('remembers every cleared song, and gives the headliner title to players who already earned it', () => {
    const tracks = ['neon-03', 'ginger-03', 'cherry-03', 'sage-03', 'drifa-01'] as const;
    const saved = JSON.stringify({ ...EMPTY_STREAK, clearedTracks: [...tracks, 'no-such-song'] });
    expect(loadDailyStreak({ getItem: () => saved }).clearedTracks).toEqual(tracks);

    // A save the old version trimmed: only the story save still knows.
    const story = { ...loadStoryProgress({ getItem: () => null }), clearedTracks: [...tracks] };
    expect(evaluateCosmeticUnlocks(DEFAULT_COSMETICS, EMPTY_STREAK, story).newlyUnlocked).toContain('title-encore-headliner');
    expect(evaluateCosmeticUnlocks(DEFAULT_COSMETICS, EMPTY_STREAK).newlyUnlocked).not.toContain('title-encore-headliner');
  });

  it('ignores a Start press a menu already used until it is released', () => {
    const poller = new GamepadPoller();
    const pad = (start: boolean) => [
      { id: 'Standard Pad', connected: true, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: start && i === 9, value: start && i === 9 ? 1 : 0 })) },
    ];
    poller.ignoreHeldStart();
    expect(poller.poll(pad(true)).pausePressed).toBe(false);
    expect(poller.poll(pad(true)).pausePressed).toBe(false);
    expect(poller.poll(pad(false)).pausePressed).toBe(false);
    expect(poller.poll(pad(true)).pausePressed).toBe(true);
  });

  it('edge-triggers Gamepad 4-lane buttons + Start without double-firing and supports Auto-Play Showcase', () => {
    const poller = new GamepadPoller();
    const makeButtons = (pressedIndices: number[]) =>
      Array.from({ length: 16 }, (_, idx) => ({ pressed: pressedIndices.includes(idx), value: pressedIndices.includes(idx) ? 1 : 0 }));

    // Press D-pad Left (14 -> Lane 0), B (1 -> Lane 3), and Start (9)
    const r1 = poller.poll([{ id: 'Standard Pad', connected: true, buttons: makeButtons([14, 1, 9]) }]);
    expect(r1.connected).toBe(true);
    expect(r1.laneDown).toEqual([0, 3]);
    expect(r1.pausePressed).toBe(true);

    // Holding same buttons produces no duplicate edge events
    const r2 = poller.poll([{ id: 'Standard Pad', connected: true, buttons: makeButtons([14, 1, 9]) }]);
    expect(r2.laneDown).toEqual([]);
    expect(r2.laneUp).toEqual([]);
    expect(r2.pausePressed).toBe(false);

    // Releasing triggers laneUp
    const r3 = poller.poll([{ id: 'Standard Pad', connected: true, buttons: makeButtons([]) }]);
    expect(r3.laneUp).toEqual([0, 3]);

    // Auto-Play Showcase note collection & Run.hitExact
    const notes: Note[] = [
      { time: 1.0, lane: 0, judged: false, skipped: false },
      { time: 1.0, lane: 2, judged: false, skipped: false },
      { time: 2.0, lane: 1, judged: false, skipped: false },
    ];
    const run = new Run();
    run.load(notes, { bpm: 120, duration: 10, difficulty: 'normal', mode: 'synth' });
    const hits = collectAutoPlayHits(run.notes, 1.0);
    expect(hits).toHaveLength(2);
    for (const n of hits) run.hitExact(n);
    expect(run.score.perfect).toBe(2);
    expect(run.hitSamples).toHaveLength(2);

    // Settings normalize v12 defaults cleanly
    const norm = normalizeVisualSettings({});
    expect(norm.characterStings).toBe(DEFAULT_VISUAL_SETTINGS.characterStings);
    expect(norm.showGhost).toBe(DEFAULT_VISUAL_SETTINGS.showGhost);
    expect(norm.autoPlay).toBe(false);
    expect(norm.practiceRate).toBe(1.0);
  });
});
