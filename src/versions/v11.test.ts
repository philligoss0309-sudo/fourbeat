import { describe, expect, it } from 'vitest';
import { Run } from '../rules/game';
import { describeOffset } from '../rules/grade';
import { DEFAULT_VISUAL_SETTINGS, normalizeVisualSettings } from '../rules/settings';
import type { Note } from '../rules/types';
import {
  CHORUS_PREVIEWS,
  DEFAULT_KEYBINDS,
  HITSOUND_PRESETS,
  HITSOUND_PRESET_LIST,
  YtSkipGuard,
  addSavedPlaylist,
  applyMirrorToNotes,
  clampLift,
  clampVolume,
  classifyBeatSubdivision,
  computeHitY,
  computeOffsetCalibration,
  describeOffsetPlain,
  formatKeyLabel,
  laneForStageX,
  liveClearStatus,
  loadPersonalBests,
  loadSavedPlaylists,
  loadYtVideoMeta,
  mirrorLane,
  normalizeKeybinds,
  noteYPosition,
  pbKey,
  rebindLaneKey,
  recordPersonalBest,
  removeSavedPlaylist,
  savePersonalBests,
  saveSavedPlaylists,
  saveYtVideoMeta,
  shortYouTubeErrorReason,
  upsertYtVideoMeta,
} from './v11';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('Fourbeat v11 — Audio, Calibration & Bluetooth', () => {
  it('computes trimmed-mean offset calibration and plain-English sign labels', () => {
    // Late taps (+80ms Bluetooth delay) => negative offset (-80ms) so notes shift later
    const res = computeOffsetCalibration([0.075, 0.082, 0.08, 0.079, 0.22, 0.084, -0.05]);
    expect(res.sampleCount).toBe(7);
    expect(res.offsetMs).toBe(-80);
    expect(describeOffset(res.offsetMs)).toContain('notes feel early');
    expect(describeOffset(res.offsetMs)).toContain('later');
    expect(describeOffset(45)).toContain('notes feel late');
    expect(describeOffset(45)).toContain('earlier');
    expect(describeOffset(0)).toContain('centered');
    expect(describeOffsetPlain(-50)).toContain('Notes feel early');
    expect(describeOffsetPlain(50)).toContain('Notes feel late');
  });

  it('defines 3 crisp hitsound presets all high-pass filtered >250 Hz', () => {
    expect(HITSOUND_PRESET_LIST).toEqual(['arcade', 'rim', 'wood']);
    for (const id of HITSOUND_PRESET_LIST) {
      expect(HITSOUND_PRESETS[id].hpfHz).toBeGreaterThan(250);
      expect(HITSOUND_PRESETS[id].durationMs).toBeGreaterThan(0);
    }
    expect(clampVolume(-10)).toBe(0);
    expect(clampVolume(140)).toBe(100);
    expect(clampVolume(72.6)).toBe(73);
  });

  it('normalizes v11 visual/audio settings with safe defaults (beatSnap OFF, bluetoothMute OFF)', () => {
    const def = normalizeVisualSettings({});
    expect(def.lift).toBe(0);
    expect(def.scrollDirection).toBe('downscroll');
    expect(def.mirror).toBe(false);
    expect(def.noFail).toBe(false);
    expect(def.focusMode).toBe(false);
    expect(def.beatSnap).toBe(false);
    expect(def.bluetoothMute).toBe(false);
    expect(def.hitsoundPreset).toBe('arcade');
    expect(def.musicVolume).toBe(DEFAULT_VISUAL_SETTINGS.musicVolume);
    expect(def.hitsoundVolume).toBe(DEFAULT_VISUAL_SETTINGS.hitsoundVolume);
    expect(def.voiceVolume).toBe(DEFAULT_VISUAL_SETTINGS.voiceVolume);
    expect(def.keybinds).toEqual(['d', 'f', 'j', 'k']);
  });
});

describe('Fourbeat v11 — Mobile Touch, LIFT & Upscroll/Downscroll', () => {
  it('maps full-column vertical stage touches cleanly to lanes 0..3', () => {
    expect(laneForStageX(10, 0, 400)).toBe(0);
    expect(laneForStageX(150, 0, 400)).toBe(1);
    expect(laneForStageX(250, 0, 400)).toBe(2);
    expect(laneForStageX(395, 0, 400)).toBe(3);
    expect(laneForStageX(-5, 0, 400)).toBeNull();
    expect(laneForStageX(405, 0, 400)).toBeNull();
  });

  it('computes Receptor Height (LIFT) and note Y travel for both Downscroll and Upscroll', () => {
    expect(clampLift(-5)).toBe(0);
    expect(clampLift(50)).toBe(35);

    const downBase = computeHitY(600, 40, 'downscroll', 0);
    const downLifted = computeHitY(600, 40, 'downscroll', 25);
    expect(downLifted).toBeLessThan(downBase);
    expect(noteYPosition(downLifted, 0.5, 440, 'downscroll')).toBeLessThan(downLifted);

    const upBase = computeHitY(600, 40, 'upscroll', 0);
    const upLifted = computeHitY(600, 40, 'upscroll', 25);
    expect(upLifted).toBeGreaterThan(upBase);
    expect(noteYPosition(upLifted, 0.5, 440, 'upscroll')).toBeGreaterThan(upLifted);
  });
});

describe('Fourbeat v11 — YouTube Playlist Resilience', () => {
  it('persists and restores per-video { bpm, offsetMs } keyed by YouTube ID', () => {
    const storage = memoryStorage();
    let meta = loadYtVideoMeta(storage);
    meta = upsertYtVideoMeta(meta, 'dQw4w9WgXcQ', { bpm: 113, offsetMs: -45 }, 1000);
    saveYtVideoMeta(meta, storage);

    const reloaded = loadYtVideoMeta(storage);
    expect(reloaded['dQw4w9WgXcQ']?.bpm).toBe(113);
    expect(reloaded['dQw4w9WgXcQ']?.offsetMs).toBe(-45);
    // A title saved by an older version is dropped.
    storage.setItem('fourbeat-yt-meta-v1', JSON.stringify({ dQw4w9WgXcQ: { bpm: 113, offsetMs: -45, title: 'Test Video', updatedAt: 1 } }));
    expect(loadYtVideoMeta(storage)['dQw4w9WgXcQ']).toEqual({ bpm: 113, offsetMs: -45, updatedAt: 1 });
  });

  it('supports Saved Playlists / Favorites CRUD with URL deduplication', () => {
    const storage = memoryStorage();
    let list = addSavedPlaylist([], 'My Mix', 'https://youtube.com/playlist?list=PL123', 100);
    list = addSavedPlaylist(list, 'Second Mix', 'https://youtube.com/watch?v=abc12345678', 200);
    list = addSavedPlaylist(list, 'My Mix Renamed', 'https://youtube.com/playlist?list=PL123', 300);
    expect(list).toHaveLength(2);
    expect(list[0]?.label).toBe('My Mix Renamed');
    saveSavedPlaylists(list, storage);

    const loaded = loadSavedPlaylists(storage);
    expect(loaded).toHaveLength(2);
    const afterDel = removeSavedPlaylist(loaded, loaded[0]!.id);
    expect(afterDel).toHaveLength(1);
  });

  it('auto-skips embed-blocked / dead videos in playlists with a loop guard', () => {
    const guard = new YtSkipGuard(3);
    expect(guard.shouldAutoSkip('vid1', 0, false)).toBe(false);
    expect(guard.shouldAutoSkip('vid1', 0, true)).toBe(true);
    expect(guard.shouldAutoSkip('vid1', 0, true)).toBe(false); // same failed ID -> stop loop
    expect(guard.shouldAutoSkip('vid2', 1, true)).toBe(true);
    expect(guard.shouldAutoSkip('vid3', 2, true)).toBe(true);
    expect(guard.shouldAutoSkip('vid4', 3, true)).toBe(false); // max consecutive cap reached
    guard.markPlayable();
    expect(guard.skippedCount).toBe(0);
    expect(shortYouTubeErrorReason(150)).toBe('embed blocked');
    expect(shortYouTubeErrorReason(100)).toBe('unavailable');
  });
});

describe('Fourbeat v11 — Core Rhythm Comforts', () => {
  it('rebinds custom 4K keys with duplicate-key swap guard and reset', () => {
    const initial = normalizeKeybinds(DEFAULT_KEYBINDS);
    expect(initial).toEqual(['d', 'f', 'j', 'k']);
    const swapped = rebindLaneKey(initial, 0, 'f');
    expect(swapped).toEqual(['f', 'd', 'j', 'k']);
    const custom = rebindLaneKey(swapped, 3, 'l');
    expect(custom).toEqual(['f', 'd', 'j', 'l']);
    expect(rebindLaneKey(custom, 1, 'Escape')).toEqual(custom); // reserved key ignored
    expect(formatKeyLabel('space')).toBe('SPC');
    expect(formatKeyLabel('k')).toBe('K');
  });

  it('applies Mirror mod cleanly (0<->3, 1<->2)', () => {
    expect(mirrorLane(0, true)).toBe(3);
    expect(mirrorLane(1, true)).toBe(2);
    expect(mirrorLane(2, true)).toBe(1);
    expect(mirrorLane(3, true)).toBe(0);
    const notes: Note[] = [
      { time: 1, lane: 0, judged: false, skipped: false },
      { time: 1.5, lane: 1, judged: false, skipped: false },
    ];
    const mirrored = applyMirrorToNotes(notes, true);
    expect(mirrored.map((n) => n.lane)).toEqual([3, 2]);
    expect(notes.map((n) => n.lane)).toEqual([0, 1]);
  });

  it('protects groove and score in No-Fail / Assist mode', () => {
    const run = new Run();
    run.noFail = true;
    const notes: Note[] = Array.from({ length: 10 }, (_, i) => ({
      time: 1 + i * 0.5,
      lane: i % 4,
      judged: false,
      skipped: false,
    }));
    run.load(notes, { bpm: 120, duration: 10, difficulty: 'normal', mode: 'synth' });
    run.update(7.0); // miss all 10 notes
    expect(run.score.miss).toBe(10);
    expect(run.score.groove).toBeGreaterThanOrEqual(20);
  });

  it('transitions Live AP -> FC -> null cleanly', () => {
    expect(liveClearStatus({ perfect: 0, great: 0, good: 0, miss: 0 })).toBe('ap');
    expect(liveClearStatus({ perfect: 12, great: 0, good: 0, miss: 0 })).toBe('ap');
    expect(liveClearStatus({ perfect: 12, great: 1, good: 0, miss: 0 })).toBe('fc');
    expect(liveClearStatus({ perfect: 12, great: 1, good: 0, miss: 1 })).toBeNull();
  });

  it('stores exact 8-bar Chorus Preview windows from STUDIO_BIBLE.md §3.11 and persists PBs', () => {
    expect(CHORUS_PREVIEWS['neon-01']).toEqual({ startSec: 26.507, endSec: 38.816, fadeSec: 0.35 });
    expect(CHORUS_PREVIEWS['ginger-01']).toEqual({ startSec: 16.383, endSec: 34.496, fadeSec: 0.35 });
    expect(CHORUS_PREVIEWS['cherry-01']).toEqual({ startSec: 14.229, endSec: 29.967, fadeSec: 0.35 });
    expect(CHORUS_PREVIEWS['sage-01']).toEqual({ startSec: 23.463, endSec: 35.03, fadeSec: 0.35 });

    const storage = memoryStorage();
    let pbs = loadPersonalBests(storage);
    const first = recordPersonalBest(pbs, 'neon-01', 'normal', { score: 42000, accuracy: 96.4, grade: 'A', clear: 'fc' }, 100);
    expect(first.improved).toBe(true);
    pbs = first.next;
    const worse = recordPersonalBest(pbs, 'neon-01', 'normal', { score: 39000, accuracy: 91.0, grade: 'A', clear: null }, 200);
    expect(worse.improved).toBe(false);
    const better = recordPersonalBest(pbs, 'neon-01', 'normal', { score: 51000, accuracy: 99.1, grade: 'S', clear: 'ap' }, 300);
    expect(better.improved).toBe(true);
    savePersonalBests(better.next, storage);
    const reloaded = loadPersonalBests(storage);
    expect(reloaded[pbKey('neon-01', 'normal')]?.grade).toBe('S');
    expect(reloaded[pbKey('neon-01', 'normal')]?.clear).toBe('ap');
  });

  it('classifies Beat-Snap subdivisions accurately (quarter / eighth / sixteenth)', () => {
    // At 120 BPM, 1 beat = 0.5s
    expect(classifyBeatSubdivision(1.0, 120, 0)).toBe('quarter');
    expect(classifyBeatSubdivision(1.25, 120, 0)).toBe('eighth');
    expect(classifyBeatSubdivision(1.125, 120, 0)).toBe('sixteenth');
    expect(classifyBeatSubdivision(1.375, 120, 0)).toBe('sixteenth');
  });
});
