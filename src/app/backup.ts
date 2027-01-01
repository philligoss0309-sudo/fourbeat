/**
 * Progress lives only in this browser, so a player can carry it out as a file or a short code and bring it back anywhere.
 * Restoring never takes anything away: for each score, unlock and count, the better of the two stays.
 */
import { DUO_PAIR_LIST } from '../versions/v14';
import { isCharacterId } from '../dancers/characters';
import { readStored, type OwnId, type OwnSong, type SongShelf } from '../own/songs';
import type { GradeLetter } from '../rules/types';
import { carryPlayer } from '../scores/client';
import { BOARD_SIZE, loadProfile, type TourProfile, type TourScore } from '../tour/profile';
import { loadPersonalBests, loadSavedPlaylists, loadYtVideoMeta, recordPersonalBest, type PersonalBest, type SavedPlaylist } from '../versions/v11';
import { daysBetweenDateKeys, loadCosmetics, loadDailyStreak, loadGhostStore, recordGhostReplay, type CosmeticsState, type DailyStreakState, type GhostStore } from '../versions/v12';
import { loadScTrackMeta, loadStoryProgress, type StoryProgressState } from '../versions/v13_1';

type Reader = Pick<Storage, 'getItem'>;
export type Saves = Record<string, unknown>;

/** Every save a backup carries. A test fails when the game gains a save that is in neither list. */
export const BACKED_UP = [
  'fourbeat-pb-v1',
  'fourbeat-streak-v1',
  'fourbeat-cosmetics-v1',
  'fourbeat-story-beats-v1',
  'fourbeat.tour.v1',
  'fourbeat.duoPair.v1',
  'fourbeat-prefs-v1',
  'fourbeat-menu-music',
  'fourbeat-tutorial-v1',
  'fourbeat-yt-meta-v1',
  'fourbeat-yt-playlists-v1',
  'fourbeat-sc-meta-v1',
  'fourbeat-sc-playlists-v1',
  'fourbeat-ghost-v1',
  'fourbeat-scores-v1',
] as const;
/** The photosensitivity warning is shown once per browser; sound timing belongs to one device's speakers, the callout keys only shuffle voices, and the last is this feature's own. */
export const LEFT_OUT = ['fourbeat-photosensitivity-v1', 'fourbeat-timing-setup-v1', 'fourbeat-grade-callouts-v1', 'fourbeat-versus-callouts-v1', 'fourbeat-backup-v1'] as const;
/** Settings that suit one device: its sound delay, its speed and where thumbs reach. */
export const DEVICE_PREFS = ['offsetMs', 'bluetoothMute', 'lite', 'padSize', 'padRaise', 'touchHolds'] as const;
/** Ghosts are most of the size, so the code goes without them. */
const TOO_BIG_FOR_CODE: readonly string[] = ['fourbeat-ghost-v1'];

export interface Backup {
  made: string;
  saves: Saves;
  songs: OwnSong[];
  /** Song files, by song. */
  music: Map<OwnId, Blob>;
}

/** Why a backup can't be used, in words for the player. */
export class BackupError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function collectSaves(store: Reader): Saves {
  const out: Saves = {};
  for (const key of BACKED_UP) {
    const raw = store.getItem(key);
    if (raw === null) continue;
    try {
      out[key] = JSON.parse(raw);
    } catch {
      out[key] = raw; // the duo pick is a bare word
    }
  }
  return out;
}

const asReader = (saves: Saves): Reader => ({
  getItem: (key) => {
    const value = Object.hasOwn(saves, key) ? saves[key] : undefined;
    return value === undefined ? null : typeof value === 'string' ? value : JSON.stringify(value);
  },
});

// ---- merging -----------------------------------------------------------------------------------

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...new Set([...a, ...b])];

/** The larger number for every name in either. */
function most<T extends object>(a: T, b: T): T {
  const out = { ...a } as Record<string, number>;
  for (const [key, value] of Object.entries(b)) out[key] = Math.max(out[key] ?? 0, value as number);
  return out as T;
}

const GRADES: readonly GradeLetter[] = ['S', 'A', 'B', 'C', 'D'];

function mergeBests(here: Record<string, PersonalBest>, from: Record<string, PersonalBest>): Record<string, PersonalBest> {
  let out = here;
  for (const [key, best] of Object.entries(from)) {
    const cut = key.lastIndexOf(':');
    if (cut < 1 || !GRADES.includes(best.grade)) continue;
    const id = key.slice(0, cut) as Parameters<typeof recordPersonalBest>[1];
    const level = key.slice(cut + 1) as Parameters<typeof recordPersonalBest>[2];
    out = recordPersonalBest(out, id, level, best, best.updatedAt).next;
  }
  return out;
}

export function mergeStreak(here: DailyStreakState, from: DailyStreakState): DailyStreakState {
  const [late, early] = (here.lastPlayedDate ?? '') >= (from.lastPlayedDate ?? '') ? [here, from] : [from, here];
  let current = late.currentStreak;
  if (late.lastPlayedDate && early.lastPlayedDate) {
    // Days played on the old device run on into days played on the new one.
    const gap = daysBetweenDateKeys(early.lastPlayedDate, late.lastPlayedDate);
    if (gap <= late.currentStreak) current = Math.max(current, gap + early.currentStreak);
  }
  return {
    currentStreak: current,
    bestStreak: Math.max(here.bestStreak, from.bestStreak, current),
    lastPlayedDate: late.lastPlayedDate,
    totalClears: Math.max(here.totalClears, from.totalClears),
    clearedTracks: union(here.clearedTracks, from.clearedTracks),
    bestCombo: Math.max(here.bestCombo, from.bestCombo),
    fcCount: Math.max(here.fcCount, from.fcCount),
    apCount: Math.max(here.apCount, from.apCount),
  };
}

/** What is worn comes from the backup. */
const mergeCosmetics = (here: CosmeticsState, from: CosmeticsState): CosmeticsState => ({
  ...from,
  unlocked: union(here.unlocked, from.unlocked),
  seen: union(here.seen, from.seen),
});

const mergeStory = (here: StoryProgressState, from: StoryProgressState): StoryProgressState => ({
  clearsByChar: most(here.clearsByChar, from.clearsByChar),
  gradeBPlusByChar: most(here.gradeBPlusByChar, from.gradeBPlusByChar),
  peakRunsByChar: most(here.peakRunsByChar, from.peakRunsByChar),
  acc85ClearsByChar: most(here.acc85ClearsByChar, from.acc85ClearsByChar),
  bestComboByChar: most(here.bestComboByChar, from.bestComboByChar),
  clearedTracks: union(here.clearedTracks, from.clearedTracks),
  duoLinkUps: Math.max(here.duoLinkUps ?? 0, from.duoLinkUps ?? 0),
  duoLinkUpPairs: union(here.duoLinkUpPairs ?? [], from.duoLinkUpPairs ?? []),
  unlocked: union(here.unlocked, from.unlocked),
  seen: union(here.seen, from.seen),
  read: union(here.read, from.read),
});

const isTourScore = (r: TourScore): boolean =>
  isCharacterId(r.lead) && (r.guest === null || isCharacterId(r.guest)) && Number.isFinite(r.stops) && typeof r.won === 'boolean' && typeof r.date === 'string';

export function mergeTour(here: TourProfile, from: TourProfile): TourProfile {
  const boards = { ...here.boards };
  for (const level of Object.keys(boards) as (keyof typeof boards)[]) {
    const rows = new Map<string, TourScore>();
    for (const r of [...here.boards[level], ...from.boards[level]]) {
      if (!isTourScore(r)) continue;
      const row: TourScore = { score: r.score, lead: r.lead, guest: r.guest, stops: r.stops, won: r.won, date: r.date.slice(0, 32) };
      rows.set(JSON.stringify(row), row);
    }
    boards[level] = [...rows.values()].sort((a, b) => b.score - a.score).slice(0, BOARD_SIZE);
  }
  return {
    stats: most(here.stats, from.stats),
    wonWith: union(here.wonWith, from.wonWith).filter(isCharacterId),
    signs: union(here.signs, from.signs),
    wearing: union(here.wearing, from.wearing),
    restored: Math.max(here.restored, from.restored),
    read: union(here.read, from.read),
    boards,
    // An old backup must not bring back a tour that has since ended here. Tours count from their first stop.
    run: here.run ?? (here.stats.tours < from.stats.tours ? from.run : null),
  };
}

function mergeGhosts(here: GhostStore, from: GhostStore): GhostStore {
  let out = here;
  for (const replay of Object.values(from)) out = recordGhostReplay(out, replay).next;
  return out;
}

function newest<T extends { updatedAt: number }>(here: Record<string, T>, from: Record<string, T>): Record<string, T> {
  const out = { ...here };
  for (const [key, value] of Object.entries(from)) if (!out[key] || value.updatedAt > out[key].updatedAt) out[key] = value;
  return out;
}

const mergePlaylists = (here: SavedPlaylist[], from: SavedPlaylist[]): SavedPlaylist[] =>
  [...here, ...from.filter((p) => !here.some((h) => h.id === p.id || h.url === p.url))].slice(0, 24);

/** SoundCloud lists are stored just like the YouTube ones, under another name. */
const playlistsAt = (store: Reader, key: string): SavedPlaylist[] => loadSavedPlaylists({ getItem: () => store.getItem(key) });

function prefsOf(store: Reader): Record<string, unknown> {
  try {
    const raw: unknown = JSON.parse(store.getItem('fourbeat-prefs-v1') ?? '{}');
    return isObject(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** What to write so that this device holds the best of itself and the backup. Everything read here goes through the game's own checks. */
export function mergeSaves(here: Reader, saves: Saves): Record<string, string> {
  const from = asReader(saves);
  const out: Record<string, string> = {};
  const put = (key: (typeof BACKED_UP)[number], make: () => unknown): void => {
    if (from.getItem(key) === null) return;
    const value = make();
    if (value !== null) out[key] = typeof value === 'string' ? value : JSON.stringify(value);
  };
  put('fourbeat-pb-v1', () => mergeBests(loadPersonalBests(here), loadPersonalBests(from)));
  put('fourbeat-streak-v1', () => mergeStreak(loadDailyStreak(here), loadDailyStreak(from)));
  put('fourbeat-cosmetics-v1', () => mergeCosmetics(loadCosmetics(here), loadCosmetics(from)));
  put('fourbeat-story-beats-v1', () => mergeStory(loadStoryProgress(here), loadStoryProgress(from)));
  put('fourbeat.tour.v1', () => mergeTour(loadProfile(here as Storage), loadProfile(from as Storage)));
  put('fourbeat.duoPair.v1', () => DUO_PAIR_LIST.find((id) => id === from.getItem('fourbeat.duoPair.v1')) ?? null);
  put('fourbeat-prefs-v1', () => {
    const mine = prefsOf(here);
    const prefs = { ...mine, ...prefsOf(from) };
    for (const key of DEVICE_PREFS) {
      if (key in mine) prefs[key] = mine[key];
      else delete prefs[key];
    }
    return prefs;
  });
  put('fourbeat-menu-music', () => (from.getItem('fourbeat-menu-music') === '0' ? '0' : '1'));
  put('fourbeat-tutorial-v1', () => (from.getItem('fourbeat-tutorial-v1') === '1' ? '1' : null));
  put('fourbeat-yt-meta-v1', () => newest(loadYtVideoMeta(here), loadYtVideoMeta(from)));
  put('fourbeat-yt-playlists-v1', () => mergePlaylists(loadSavedPlaylists(here), loadSavedPlaylists(from)));
  put('fourbeat-sc-meta-v1', () => newest(loadScTrackMeta(here), loadScTrackMeta(from)));
  put('fourbeat-sc-playlists-v1', () => mergePlaylists(playlistsAt(here, 'fourbeat-sc-playlists-v1'), playlistsAt(from, 'fourbeat-sc-playlists-v1')));
  put('fourbeat-ghost-v1', () => mergeGhosts(loadGhostStore(here), loadGhostStore(from)));
  put('fourbeat-scores-v1', () => carryPlayer(here, from));
  return out;
}

/** All or nothing: when the browser runs out of room, what was there comes back. */
export function writeSaves(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, values: Record<string, string>): void {
  const before = Object.keys(values).map((key) => [key, store.getItem(key)] as const);
  try {
    for (const [key, value] of Object.entries(values)) store.setItem(key, value);
  } catch {
    for (const [key] of before) store.removeItem(key); // make room first
    for (const [key, value] of before) if (value !== null) store.setItem(key, value);
    throw new BackupError('This browser has no room for the backup. Nothing was changed.');
  }
}

// ---- the player's own songs --------------------------------------------------------------------

const numbers = (v: unknown, size: number): boolean => Array.isArray(v) && v.length === size && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** A backup can come from anyone, so a song is checked more closely than one this browser stored itself. */
export function readSong(raw: unknown): OwnSong | null {
  const s = readStored(raw);
  if (!s || !/^own:[a-z0-9]{1,40}$/.test(s.id) || !s.hits.every((h) => numbers(h, 3)) || !numbers(s.preview, 2)) return null;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
  return {
    v: 1, id: s.id, title: text(s.title, 80), artist: text(s.artist, 80), file: text(s.file, 300), size: num(s.size), duration: s.duration, bpm: s.bpm, offset: s.offset,
    steadiness: num(s.steadiness), preview: s.preview, hits: s.hits, charts: s.charts, base: s.base, added: num(s.added),
  };
}

/** Adds the songs that aren't here. A song that is here keeps its own notes and only gains levels it has none for. Returns how many failed. */
export async function restoreSongs(shelf: SongShelf, backup: Pick<Backup, 'songs' | 'music'>): Promise<number> {
  if (!backup.songs.length) return 0;
  let held: OwnSong[];
  try {
    held = await shelf.all();
  } catch {
    return backup.songs.length;
  }
  let failed = 0;
  for (const song of backup.songs) {
    try {
      const mine = held.find((s) => s.id === song.id);
      const sameBeat = mine && mine.bpm === song.bpm && mine.offset === song.offset;
      const next = mine ? { ...mine, charts: sameBeat && (song.charts || mine.charts) ? { ...song.charts, ...mine.charts } : mine.charts } : song;
      const music = song.base || (mine && (await shelf.file(song.id))) ? null : backup.music.get(song.id);
      // Plain bytes: a slice of a picked file can stop being readable later.
      if (music) await shelf.add(next, new Blob([await music.arrayBuffer()], { type: music.type }));
      else await shelf.save(next);
    } catch {
      failed += 1;
    }
  }
  return failed;
}

// ---- the file ----------------------------------------------------------------------------------

const MAGIC = 'FOURBEAT-BACKUP';
const VERSION = 1;
const NOT_OURS = 'That isn’t a Fourbeat backup.';
const TOO_NEW = 'This backup is from a newer version of Fourbeat. Update the game here first.';
const CUT_SHORT = 'That backup is damaged or was cut short.';
const MAX_HEAD = 100_000_000;

/** One line of plain text, then the saves as JSON, then the song files one after another. */
export function packFile(backup: Backup): Blob {
  const music = [...backup.music];
  const head = new Blob([JSON.stringify({ made: backup.made, saves: backup.saves, songs: backup.songs, music: music.map(([id, b]) => [id, b.size, b.type]) })]);
  return new Blob([`${MAGIC} ${VERSION} ${head.size}\n`, head, ...music.map(([, b]) => b)], { type: 'application/octet-stream' });
}

const checkSongs = (raw: unknown): OwnSong[] => (Array.isArray(raw) ? raw.map(readSong).filter((s): s is OwnSong => s !== null) : []);

export async function readFile(file: Blob): Promise<Backup> {
  const line = /^FOURBEAT-BACKUP (\d{1,6}) (\d{1,12})\n/.exec(await file.slice(0, 64).text());
  if (!line) throw new BackupError(NOT_OURS);
  if (Number(line[1]) > VERSION) throw new BackupError(TOO_NEW);
  const start = line[0].length;
  const size = Number(line[2]);
  if (size > MAX_HEAD || start + size > file.size) throw new BackupError(CUT_SHORT);
  let head: unknown;
  try {
    head = JSON.parse(await file.slice(start, start + size).text());
  } catch {
    throw new BackupError(CUT_SHORT);
  }
  if (!isObject(head) || !isObject(head.saves)) throw new BackupError(CUT_SHORT);
  const music = new Map<OwnId, Blob>();
  let at = start + size;
  for (const row of Array.isArray(head.music) ? head.music : []) {
    const [id, bytes, type] = Array.isArray(row) ? (row as unknown[]) : [];
    if (typeof id !== 'string' || !Number.isInteger(bytes) || (bytes as number) < 0 || at + (bytes as number) > file.size) throw new BackupError(CUT_SHORT);
    const kind = typeof type === 'string' && /^audio\/[\w.+-]+$/.test(type) ? type : 'audio/mpeg';
    music.set(id as OwnId, file.slice(at, at + (bytes as number), kind));
    at += bytes as number;
  }
  return { made: typeof head.made === 'string' ? head.made : '', saves: head.saves, songs: checkSongs(head.songs), music };
}

// ---- the code ----------------------------------------------------------------------------------

const CODE = 'FB1';
const MAX_CODE = 400_000;
const MAX_TEXT = 8_000_000;

export const codesWork = (): boolean => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** Scores, unlocks, Tour, stories and settings, squeezed into text short enough to paste into a message. */
export async function packCode(backup: Pick<Backup, 'made' | 'saves'>): Promise<string> {
  const saves = Object.fromEntries(Object.entries(backup.saves).filter(([key]) => !TOO_BIG_FOR_CODE.includes(key)));
  const squeezed = new Blob([JSON.stringify([backup.made, saves])]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(squeezed).arrayBuffer());
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return CODE + btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The packed text ends in a checksum, so a code with a letter missing is refused instead of half read. */
export async function readCode(text: string): Promise<Backup> {
  const code = text.replace(/\s+/g, '');
  if (!/^FB\d+[\w-]+$/.test(code)) throw new BackupError('That isn’t a Fourbeat code. It starts with FB1.');
  if (!code.startsWith(CODE)) throw new BackupError(TOO_NEW);
  if (code.length > MAX_CODE) throw new BackupError(CUT_SHORT);
  try {
    const bytes = Uint8Array.from(atob(code.slice(CODE.length).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_TEXT) throw new Error('too big');
      parts.push(value as Uint8Array<ArrayBuffer>);
    }
    const [made, saves] = JSON.parse(await new Blob(parts).text()) as unknown[];
    if (!isObject(saves)) throw new Error('empty');
    return { made: typeof made === 'string' ? made : '', saves, songs: [], music: new Map() };
  } catch {
    throw new BackupError(CUT_SHORT);
  }
}

// ---- telling the player what is inside ---------------------------------------------------------

const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export function describe(backup: Backup): string[] {
  const from = asReader(backup.saves);
  const tour = loadProfile(from as Storage).stats;
  const start = loadCosmetics({ getItem: () => null }).unlocked.length;
  const lines = [
    [Object.keys(loadPersonalBests(from)).length, 'best score'],
    [loadDailyStreak(from).totalClears, 'clear'],
    [tour.tours, 'tour played', 'tours played'],
    [loadCosmetics(from).unlocked.length - start, 'unlock'],
    [Object.keys(loadGhostStore(from)).length, 'ghost run'],
    [backup.songs.length, 'song or chart of your own', 'songs and charts of your own'],
  ] as [number, string, string?][];
  return lines.filter(([n]) => n > 0).map(([n, one, many]) => count(n, one, many));
}

export const megabytes = (bytes: number): string => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);

