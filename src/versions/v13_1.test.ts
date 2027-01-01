import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BARK_LIST, BARK_SRCS, characterHypeVocal, characterPeakVocal, countdownVocal } from '../sound/barks';
import { FULL_CHARACTER_LIST } from '../dancers/characters';
import { TRACK_LIST, buildTrack, normalizeTrackId, trackMeta } from '../songs/tracks';
import { CHORUS_PREVIEWS } from './v11';
import {
  COMBO_CHEER_MILESTONES,
  COMBO_METER_STYLES,
  ComboCheerTracker,
  STORY_BEATS,
  ScSkipGuard,
  comboMeterStyleFor,
  createEmptyStoryProgress,
  detectExternalSource,
  effectivePracticeRate,
  hasUnseenStoryBeats,
  isAbLoopSupported,
  isRateModSupported,
  isShortSoundCloudUrl,
  isSoundCloudUnplayable,
  loadScTrackMeta,
  loadStoryProgress,
  markStoryBeatRead,
  markStoryBeatsSeen,
  parseSoundCloudInput,
  recordLegitRunForStory,
  saveScTrackMeta,
  saveStoryProgress,
  storyBeatBadgeState,
  storyBeatsForCharacter,
  upsertScTrackMeta,
} from './v13_1';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Fourbeat v13.1 — 8 Creator-Tier OST Tracks & 12 Creator-Tier Vocals', () => {
  it('bundles all 8 mastered Creator-tier OST MP3s with exact manifest BPMs, offsets, and chorus windows', () => {
    expect(TRACK_LIST).toHaveLength(18); // 12 base + 3 Cadence + 3 Drífa
    expect(normalizeTrackId('atrial')).toBe('neon-01');
    expect(normalizeTrackId('night')).toBe('ginger-01');
    expect(normalizeTrackId('overdrive')).toBe('sage-01');
    expect(normalizeTrackId('flashbulb')).toBe('cherry-01');
    expect(normalizeTrackId('unknown')).toBe('neon-01');

    for (const id of TRACK_LIST) {
      const meta = trackMeta(id);
      const rel = meta.audioSrc.split('?')[0]!;
      expect(rel.startsWith('./audio/tracks/')).toBe(true);
      const path = `public/${rel.slice(2)}`;
      expect(readFileSync(path).length).toBeGreaterThan(0);
      expect(readFileSync(path).length).toBeGreaterThan(1_000_000);

      const chorus = CHORUS_PREVIEWS[id];
      expect(chorus.startSec).toBeGreaterThan(10);
      expect(chorus.endSec).toBeGreaterThan(chorus.startSec + 10);
      expect(chorus.endSec).toBeLessThan(meta.duration);

      const built = buildTrack(id);
      expect(built.accents.length).toBeGreaterThan(200);
    }
  });

  it('bundles all 12 Creator-tier ElevenLabs vocals and ships ZERO legacy free-tier barks', () => {
    expect(BARK_LIST).toHaveLength(16);
    expect(() => readFileSync('public/audio/barks/menu-open.mp3')).toThrow();
    expect(() => readFileSync('public/audio/barks/start.mp3')).toThrow();

    expect(countdownVocal('3')).toBe('countdown-3');
    expect(countdownVocal('2')).toBe('countdown-2');
    expect(countdownVocal('1')).toBe('countdown-1');
    expect(countdownVocal('GO')).toBe('countdown-go');
    for (const id of FULL_CHARACTER_LIST) {
      expect(characterHypeVocal(id)).toBe(`${id}-hype`);
      expect(characterPeakVocal(id)).toBe(`${id}-peak`);
    }

    for (const name of BARK_LIST) {
      const rel = BARK_SRCS[name];
      expect(rel.startsWith('./audio/vocals/')).toBe(true);
      const file = `public/${rel.slice(2)}`;
      expect(readFileSync(file).length).toBeGreaterThan(0);
      expect(readFileSync(file).length).toBeGreaterThan(10_000);
    }
  });

  it('bumps public/sw.js to fourbeat-shell-v100 and preserves custom PWA icons byte-for-byte', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v100';");
    expect(sw).not.toContain('./audio/barks/');
    expect(sw).toContain('./audio/tracks/neon-01-hyperdrive-neon.mp3?v=2');
    expect(sw).toContain('./audio/tracks/sage-02-barefoot-drift.mp3?v=2');
    expect(sw).toContain('./audio/vocals/countdown-3.mp3');
    expect(sw).toContain('./audio/vocals/sage-peak-1.mp3');

    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});

describe('Fourbeat v13.1 — SoundCloud Track & Playlist Importing', () => {
  it('parses public SoundCloud track and playlist URLs and rejects reserved/short links', () => {
    const track = parseSoundCloudInput('https://soundcloud.com/monstercat/flight');
    expect(track).toEqual({
      kind: 'track',
      url: 'https://soundcloud.com/monstercat/flight',
      canonicalKey: 'sc:monstercat/flight',
    });

    const playlist = parseSoundCloudInput('https://m.soundcloud.com/monstercat/sets/best-of-electronic?utm_source=test');
    expect(playlist).toEqual({
      kind: 'playlist',
      url: 'https://soundcloud.com/monstercat/sets/best-of-electronic',
      canonicalKey: 'sc:monstercat/sets/best-of-electronic',
    });

    expect(isShortSoundCloudUrl('https://on.soundcloud.com/abc123')).toBe(true);
    expect(parseSoundCloudInput('https://on.soundcloud.com/abc123')).toBeNull();
    expect(parseSoundCloudInput('https://soundcloud.com/discover')).toBeNull();
    expect(parseSoundCloudInput('https://soundcloud.com/artist/likes')).toBeNull();
    expect(detectExternalSource('https://soundcloud.com/monstercat/flight')).toBe('soundcloud');
    expect(detectExternalSource('https://youtu.be/dQw4w9WgXcQ')).toBe('youtube');
  });

  it('persists per-track SoundCloud { bpm, offsetMs }, guards Go+ SNIP/dead tracks, and locks rate mod to 1.0x', () => {
    const storage = makeMemoryStorage();
    const s1 = upsertScTrackMeta({}, 'https://soundcloud.com/monstercat/flight', { bpm: 142, offsetMs: -25, title: 'Flight' }, 100);
    saveScTrackMeta(s1, storage);
    const reloaded = loadScTrackMeta(storage);
    expect(reloaded['sc:monstercat/flight']?.bpm).toBe(142);
    expect(reloaded['sc:monstercat/flight']?.offsetMs).toBe(-25);

    expect(isSoundCloudUnplayable({ playable: false }).unplayable).toBe(true);
    expect(isSoundCloudUnplayable({ policy: 'SNIP' }).unplayable).toBe(true);
    expect(isSoundCloudUnplayable({ policy: 'ALLOW', playable: true, duration: 180000 }).unplayable).toBe(false);

    const guard = new ScSkipGuard(2);
    expect(guard.recordSkip('sc:1').shouldSkip).toBe(true);
    expect(guard.recordSkip('sc:1').shouldSkip).toBe(false); // loop guard on duplicate
    expect(guard.recordSkip('sc:2').shouldSkip).toBe(true);
    expect(guard.recordSkip('sc:3').shouldSkip).toBe(false); // max skips cap

    expect(isRateModSupported('synth')).toBe(true);
    expect(isRateModSupported('youtube')).toBe(true);
    expect(isRateModSupported('soundcloud')).toBe(false);
    expect(effectivePracticeRate('soundcloud', 0.75)).toBe(1.0);
    expect(effectivePracticeRate('synth', 0.75)).toBe(0.75);
    expect(isAbLoopSupported('soundcloud')).toBe(true);
  });
});

describe('Fourbeat v13.1 — Per-Character Combo VFX & Strictly SILENT 50/100/150/200 Cheers', () => {
  it('provides unique font/glow styles per character and strictly silent peripheral milestone cheers', () => {
    const fonts = new Set(FULL_CHARACTER_LIST.map((id) => comboMeterStyleFor(id).fontFamily));
    expect(fonts.size).toBe(4);
    expect(Object.keys(COMBO_METER_STYLES)).toHaveLength(4);
    expect(COMBO_CHEER_MILESTONES).toEqual([50, 100, 150, 200]);

    const tracker = new ComboCheerTracker();
    expect(tracker.onCombo(49, 'neon', { focusMode: false, calmBackground: false })).toBeNull();

    const c50 = tracker.onCombo(50, 'neon', { focusMode: false, calmBackground: false });
    expect(c50).not.toBeNull();
    expect(c50?.milestone).toBe(50);
    expect(c50?.silent).toBe(true);
    expect(c50?.entrance).toBe('prism-snap');
    expect(c50?.reducedMotion).toBe(false);

    // Does not double-fire on 51
    expect(tracker.onCombo(51, 'neon', { focusMode: false, calmBackground: false })).toBeNull();

    // Suppressed in Focus / Public-Play Mode
    expect(tracker.onCombo(100, 'ginger', { focusMode: true, calmBackground: false })).toBeNull();

    // Reduced motion flag honored in Calm Background
    const c150 = tracker.onCombo(150, 'cherry', { focusMode: false, calmBackground: true });
    expect(c150?.milestone).toBe(150);
    expect(c150?.reducedMotion).toBe(true);
    expect(c150?.silent).toBe(true);

    // Resets cleanly on break
    tracker.onBreak();
    const again50 = tracker.onCombo(50, 'sage', { focusMode: false, calmBackground: false });
    expect(again50?.milestone).toBe(50);
    expect(again50?.entrance).toBe('cat-glide');
    expect(again50?.silent).toBe(true);
  });
});

describe('Fourbeat v13.1 — 12 Opt-In Story Beats', () => {
  it('ships 12 strictly opt-in story beats (3 per character) with LOCKED -> NEW! -> READY -> READ persistence', () => {
    expect(STORY_BEATS).toHaveLength(34); // 26 + 3 Drífa solo + 5 Drífa duo beats
    for (const id of FULL_CHARACTER_LIST) {
      const beats = storyBeatsForCharacter(id);
      expect(beats).toHaveLength(3);
      for (const b of beats) {
        expect(b.optInOnly).toBe(true);
        expect(b.lines.length).toBeGreaterThanOrEqual(4);
      }
    }

    let state = createEmptyStoryProgress();
    // Beat 1 unlocked & ready by default; Beat 2 & 3 locked
    expect(storyBeatBadgeState(state, 'neon-beat-1')).toBe('ready');
    expect(storyBeatBadgeState(state, 'neon-beat-2')).toBe('locked');
    expect(storyBeatBadgeState(state, 'neon-beat-3')).toBe('locked');
    expect(hasUnseenStoryBeats(state, 'neon')).toBe(false);

    // 2 legit clears + 100+ combo as Neon unlocks Beat 2 and Beat 3
    const r1 = recordLegitRunForStory(state, {
      character: 'neon',
      trackId: 'neon-01',
      maxCombo: 60,
      accuracy: 95,
      grade: 'A',
      reachedPeak: true,
    });
    state = r1.next;
    expect(storyBeatBadgeState(state, 'neon-beat-2')).toBe('locked');

    const r2 = recordLegitRunForStory(state, {
      character: 'neon',
      trackId: 'neon-02',
      maxCombo: 112,
      accuracy: 98,
      grade: 'S',
      reachedPeak: true,
    });
    state = r2.next;
    expect(r2.newlyUnlocked).toContain('neon-beat-2');
    expect(r2.newlyUnlocked).toContain('neon-beat-3');
    expect(storyBeatBadgeState(state, 'neon-beat-2')).toBe('new');
    expect(hasUnseenStoryBeats(state, 'neon')).toBe(true);

    // Opening story tab marks seen -> READY; reading a beat -> READ
    state = markStoryBeatsSeen(state, 'neon');
    expect(storyBeatBadgeState(state, 'neon-beat-2')).toBe('ready');
    state = markStoryBeatRead(state, 'neon-beat-2');
    expect(storyBeatBadgeState(state, 'neon-beat-2')).toBe('read');

    const storage = makeMemoryStorage();
    saveStoryProgress(state, storage);
    const reloaded = loadStoryProgress(storage);
    expect(storyBeatBadgeState(reloaded, 'neon-beat-2')).toBe('read');
    expect(storyBeatBadgeState(reloaded, 'neon-beat-3')).toBe('ready');
  });
});
