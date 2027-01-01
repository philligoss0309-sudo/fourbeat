import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { OwnId, OwnSong, SongShelf } from '../own/songs';
import { emptyProfile, loadProfile } from '../tour/profile';
import { newTour } from '../tour/run';
import { loadPersonalBests } from '../versions/v11';
import { EMPTY_STREAK, loadCosmetics, loadDailyStreak } from '../versions/v12';
import { BACKED_UP, collectSaves, LEFT_OUT, mergeSaves, mergeStreak, mergeTour, packCode, packFile, readCode, readFile, readSong, restoreSongs, writeSaves, type Backup } from './backup';

const store = (values: Record<string, unknown> = {}) => {
  const map = new Map(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};
const best = (score: number, extra = {}) => ({ score, accuracy: 90, grade: 'A', clear: null, updatedAt: 5, chart: 2, ...extra });
const song = (extra: Partial<OwnSong> = {}): OwnSong => ({
  v: 1, id: 'own:abc1', title: 'Mine', artist: 'Me', file: 'mine.mp3', size: 5, duration: 60, bpm: 120, offset: 0.1,
  steadiness: 1, preview: [1, 9], hits: [[1, 0, 1]], charts: { normal: [[0, 1]] }, added: 3, ...extra,
});
const backup = (extra: Partial<Backup> = {}): Backup => ({ made: '2026-12-31T00:00:00.000Z', saves: {}, songs: [], music: new Map(), ...extra });

describe('what a backup carries', () => {
  it('knows every save the game makes', () => {
    const found = new Set<string>();
    for (const name of readdirSync('src', { recursive: true }) as string[]) {
      if (!name.endsWith('.ts') || name.endsWith('.test.ts') || name.endsWith('backup.ts')) continue;
      for (const [, key] of readFileSync(`src/${name}`).toString('utf8').matchAll(/'(fourbeat[-.][\w.-]+)'/g)) {
        if (/v\d+$/.test(key!) || key === 'fourbeat-menu-music') found.add(key!);
      }
    }
    expect([...found].sort()).toEqual([...BACKED_UP, ...LEFT_OUT].sort());
  });
});

describe('merging', () => {
  it('fills an empty device', () => {
    const old = store({ 'fourbeat-pb-v1': { 'neon-01:hard': best(900) }, 'fourbeat.duoPair.v1': 'neon-ginger', 'fourbeat-menu-music': '0', 'fourbeat-tutorial-v1': '1' });
    const out = mergeSaves(store(), collectSaves(old));
    expect(JSON.parse(out['fourbeat-pb-v1']!)).toEqual({ 'neon-01:hard': best(900) });
    expect(out['fourbeat.duoPair.v1']).toBe('neon-ginger');
    expect(out['fourbeat-menu-music']).toBe('0');
    expect(out['fourbeat-tutorial-v1']).toBe('1');
    expect(Object.keys(out)).toHaveLength(4);
  });

  it('takes an older backup that still holds SoundCloud saves, and leaves those out', () => {
    const out = mergeSaves(store(), {
      'fourbeat-pb-v1': { 'neon-01:hard': best(900) },
      'fourbeat-sc-meta-v1': { 'sc:1': { bpm: 120, offsetMs: 0, updatedAt: 1 } },
      'fourbeat-sc-playlists-v1': [{ id: 'a', label: 'A', url: 'u', addedAt: 1 }],
    });
    expect(Object.keys(out)).toEqual(['fourbeat-pb-v1']);
  });

  it('keeps the better score from either side', () => {
    const here = store({ 'fourbeat-pb-v1': { 'neon-01:hard': best(900), 'neon-02:hard': best(100) } });
    const out = mergeSaves(here, { 'fourbeat-pb-v1': { 'neon-01:hard': best(500), 'neon-02:hard': best(800), 'sage-01:chill': best(1) } });
    const bests = loadPersonalBests(store(out));
    expect([bests['neon-01:hard']!.score, bests['neon-02:hard']!.score, bests['sage-01:chill']!.score]).toEqual([900, 800, 1]);
  });

  it('changes nothing when the same backup is added twice', () => {
    const profile = { ...emptyProfile(), restored: 2 };
    profile.stats.tours = 4;
    profile.boards.hard = [{ score: 9, lead: 'neon', guest: null, stops: 3, won: false, date: '2026-12-30' }];
    const here = store({
      'fourbeat-pb-v1': { 'neon-01:hard': best(900) },
      'fourbeat-streak-v1': { ...EMPTY_STREAK, currentStreak: 3, bestStreak: 5, lastPlayedDate: '2026-12-30', totalClears: 7 },
      'fourbeat.tour.v1': profile,
      'fourbeat-yt-playlists-v1': [{ id: 'a', label: 'A', url: 'u', addedAt: 1 }],
      'fourbeat-prefs-v1': { offsetMs: 40, scrollSpeed: 1.5 },
    });
    writeSaves(here, mergeSaves(here, collectSaves(here)));
    const once = new Map(here.map);
    writeSaves(here, mergeSaves(here, collectSaves(here)));
    expect(here.map).toEqual(once);
    expect(loadProfile(here as unknown as Storage)).toEqual(profile);
    expect(loadDailyStreak(here).totalClears).toBe(7);
  });

  it('joins streaks that run on from one device to the next', () => {
    const s = (currentStreak: number, lastPlayedDate: string) => ({ ...EMPTY_STREAK, currentStreak, bestStreak: currentStreak, lastPlayedDate });
    expect(mergeStreak(s(1, '2027-01-01'), s(10, '2026-12-31'))).toMatchObject({ currentStreak: 11, bestStreak: 11, lastPlayedDate: '2027-01-01' });
    expect(mergeStreak(s(8, '2026-12-08'), s(5, '2026-12-05')).currentStreak).toBe(8);
    expect(mergeStreak(s(1, '2026-12-20'), s(9, '2026-12-10'))).toMatchObject({ currentStreak: 1, bestStreak: 9 });
    expect(mergeStreak({ ...EMPTY_STREAK }, s(4, '2026-12-10')).currentStreak).toBe(4);
  });

  it('brings a tour in progress along, but not one that has ended here since', () => {
    const from = { ...emptyProfile(), run: newTour(1, 'neon', 'normal') };
    from.stats = { ...from.stats, tours: 3 };
    expect(mergeTour(emptyProfile(), from).run).not.toBeNull();
    const ended = emptyProfile();
    ended.stats.tours = 3;
    expect(mergeTour(ended, from).run).toBeNull();
  });

  it('takes settings but leaves sound timing and touch layout alone', () => {
    const from = { 'fourbeat-prefs-v1': { offsetMs: 90, padSize: 150, lite: true, look: 'disc' } };
    expect(JSON.parse(mergeSaves(store({ 'fourbeat-prefs-v1': { offsetMs: 10, look: 'stage' } }), from)['fourbeat-prefs-v1']!)).toEqual({ offsetMs: 10, look: 'disc' });
    expect(JSON.parse(mergeSaves(store(), from)['fourbeat-prefs-v1']!)).toEqual({ look: 'disc' });
  });

  it('drops what the game would not have written', () => {
    const out = mergeSaves(store(), {
      'fourbeat-pb-v1': { 'neon-01:hard': best(5, { grade: '"><img src=x>' }) },
      'fourbeat-cosmetics-v1': { unlocked: ['<b>'], equippedFrame: '<b>' },
      'fourbeat.tour.v1': { boards: { hard: [{ score: 5, lead: '<b>', guest: null, stops: 1, won: false, date: '' }] } },
      'fourbeat.duoPair.v1': '<b>',
      'someone-elses-key': 1,
    });
    expect(JSON.stringify(out)).not.toMatch(/<b>|<img|someone/);
    expect(loadCosmetics(store(out)).equippedFrame).toBe('frame-default');
  });

  it('puts everything back when there is no room', () => {
    const here = store({ a: 'one' });
    const full = { ...here, setItem: (k: string, v: string) => { if (v === 'big') throw new Error('quota'); here.setItem(k, v); } };
    expect(() => writeSaves(full, { a: 'two', b: 'big' })).toThrow(/no room/);
    expect([...here.map]).toEqual([['a', 'one']]);
  });
});

describe('the file', () => {
  it('comes back as it went in, music included', async () => {
    const made = backup({ saves: { 'fourbeat-pb-v1': { 'neon-01:hard': best(1) } }, songs: [song(), song({ id: 'own:abc2', title: 'Ünï' })], music: new Map<OwnId, Blob>([['own:abc1', new Blob(['12345'], { type: 'audio/mpeg' })], ['own:abc2', new Blob(['xyz'], { type: 'text/html' })]]) });
    const back = await readFile(packFile(made));
    expect([back.made, back.saves, back.songs]).toEqual([made.made, made.saves, made.songs]);
    expect(await back.music.get('own:abc1')!.text()).toBe('12345');
    expect(await back.music.get('own:abc2')!.text()).toBe('xyz');
    expect(back.music.get('own:abc2')!.type).toBe('audio/mpeg');
  });

  it('refuses other files, cut files and newer ones', async () => {
    const whole = packFile(backup({ songs: [song()], music: new Map<OwnId, Blob>([['own:abc1', new Blob(['12345'])]]) }));
    await expect(readFile(new Blob(['hello']))).rejects.toThrow(/isn’t a Fourbeat backup/);
    await expect(readFile(whole.slice(0, whole.size - 1))).rejects.toThrow(/cut short/);
    await expect(readFile(whole.slice(0, 60))).rejects.toThrow(/cut short/);
    await expect(readFile(new Blob(['FOURBEAT-BACKUP 2 5\n{}'])) ).rejects.toThrow(/newer version/);
  });

  it('checks songs from strangers', () => {
    expect(readSong(song())).toEqual(song());
    expect(readSong(song({ id: 'own:"><b>' as OwnId }))).toBeNull();
    expect(readSong({ ...song(), hits: [['x', 0, 1]] })).toBeNull();
  });
});

describe('the code', () => {
  it('survives being wrapped over lines, and leaves ghosts out', async () => {
    const saves = { 'fourbeat-pb-v1': { 'neon-01:hard': best(1) }, 'fourbeat-ghost-v1': { a: 1 } };
    const code = await packCode(backup({ saves }));
    const back = await readCode(` ${code.replace(/(.{20})/g, '$1\n')} `);
    expect(back.saves).toEqual({ 'fourbeat-pb-v1': saves['fourbeat-pb-v1'] });
  });

  it('refuses a code with a letter missing or changed', async () => {
    const code = await packCode(backup({ saves: { 'fourbeat-pb-v1': { 'neon-01:hard': best(1) } } }));
    await expect(readCode(code.slice(0, -1))).rejects.toThrow(/cut short/);
    await expect(readCode(code.slice(0, 30) + code.slice(31))).rejects.toThrow(/cut short/);
    await expect(readCode('hello')).rejects.toThrow(/starts with FB1/);
    await expect(readCode('FB2abcd')).rejects.toThrow(/newer version/);
  });
});

describe('bringing songs back', () => {
  const shelf = (held: OwnSong[]) => {
    const songs = new Map(held.map((s) => [s.id, s]));
    const files = new Map<string, Blob>();
    return {
      songs, files,
      all: async () => [...songs.values()],
      file: async (id: OwnId) => files.get(id) ?? null,
      save: async (s: OwnSong) => void songs.set(s.id, s),
      add: async (s: OwnSong, f: Blob) => { if (s.title === 'full') throw new Error('quota'); files.set(s.id, f); songs.set(s.id, s); },
    };
  };

  it('adds new ones, keeps notes drawn here, and counts what did not fit', async () => {
    const here = shelf([song({ charts: { normal: [[24, 2]] } })]);
    const failed = await restoreSongs(here as unknown as SongShelf, {
      songs: [song({ charts: { normal: [[0, 1]], hard: [[0, 3]] } }), song({ id: 'own:new' }), song({ id: 'own:big', title: 'full' })],
      music: new Map<OwnId, Blob>([['own:abc1', new Blob(['m'])], ['own:new', new Blob(['n'])], ['own:big', new Blob(['b'])]]),
    });
    expect(failed).toBe(1);
    expect(here.songs.get('own:abc1')!.charts).toEqual({ normal: [[24, 2]], hard: [[0, 3]] });
    expect(here.files.has('own:abc1') && here.files.has('own:new')).toBe(true);
  });
});
