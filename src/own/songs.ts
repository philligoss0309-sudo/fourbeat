/**
 * The player's own music. The files stay in this browser (IndexedDB) and are never sent anywhere.
 * A song here becomes a normal Track, so counts, rewinds, sections, bests and looks all work on it.
 */
import { BAR_BEATS, barStart, isTrackId, type Track } from '../songs/tracks';
import { placeGlides, placeSwipes } from '../rules/swipes';
import type { Accent, Difficulty, TrackId } from '../rules/types';
import { chartFromAccents } from '../songs/chart';
import { fromNotes, readCharts, type DrawnCharts, type DrawnNote } from './chart';
import { OWN_BPM_MAX, OWN_BPM_MIN } from './tempo';

export type OwnId = `own:${string}`;

export interface OwnSong {
  v: 1;
  id: OwnId;
  title: string;
  artist: string;
  /** Name and size of the file, to spot the same song being added twice. */
  file: string;
  size: number;
  duration: number;
  bpm: number;
  offset: number;
  steadiness: number;
  preview: [number, number];
  /** Hits found in the music: time, kind, strong. */
  hits: Array<[number, number, 0 | 1]>;
  /** Charts drawn by hand. A level without one uses the hits. */
  charts?: DrawnCharts;
  /** Set when this is a new chart for one of the game's own songs, which needs no file. */
  base?: TrackId;
  added: number;
}

const KINDS: Accent['kind'][] = ['kick', 'snare', 'hat', 'bass', 'lead'];
/** Seconds to a beat 1. A chart made for a built-in song counts from that song's grid, whose bars start elsewhere. */
export const barOf = (song: Pick<OwnSong, 'bpm' | 'offset' | 'base'>): number =>
  (song.base ? barStart(song.bpm, song.offset, BAR_BEATS[song.base] ?? 0) : song.offset);

export const packHits = (accents: Accent[]): OwnSong['hits'] => accents.map((a) => [a.time, KINDS.indexOf(a.kind), a.strong ? 1 : 0]);
export const unpackHits = (hits: OwnSong['hits']): Accent[] => hits.map(([time, kind, strong]) => ({ time, kind: KINDS[kind] ?? 'kick', strong: strong === 1 }));

/** The notes Fourbeat makes for a level, with the same swipes, slams and glides as when the song is played. */
export function madeChart(song: OwnSong, level: Difficulty): DrawnNote[] {
  const seed = `synth:${song.id}`;
  const plain = chartFromAccents(unpackHits(song.hits), level, seed, song.bpm, barOf(song));
  return fromNotes(placeGlides(placeSwipes(plain, song.bpm, level, seed, song.offset), song.bpm, level), song);
}

export const isOwnId = (id: unknown): id is OwnId => typeof id === 'string' && id.startsWith('own:');

export const MAX_SECONDS = 12 * 60;
export const MIN_SECONDS = 10;

/**
 * Songs added before silence was recognised can have a few false hits in it, long after the music. Drops them.
 * A real part after a break has more than a hit every two seconds.
 */
export function dropStrays(hits: OwnSong['hits'], duration: number): OwnSong['hits'] {
  for (let i = 1; i < hits.length; i++) {
    const at = hits[i][0];
    if (at - hits[i - 1][0] > 10 && hits.length - i < (duration - at) / 2) return hits.slice(0, i);
  }
  return hits;
}

/** A stored song, checked before it is trusted. Returns null when it can't be used. */
export function readStored(raw: unknown): OwnSong | null {
  const s = raw as OwnSong | null;
  if (!s || typeof s !== 'object' || !isOwnId(s.id) || typeof s.title !== 'string') return null;
  const fine = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (![s.duration, s.bpm, s.offset].every(fine) || s.duration <= 0 || s.bpm < OWN_BPM_MIN / 2 || s.bpm > OWN_BPM_MAX * 2 || !Array.isArray(s.hits)) return null;
  return { ...s, artist: typeof s.artist === 'string' ? s.artist : '', offset: Math.max(0, s.offset), hits: dropStrays(s.hits, s.duration), charts: readCharts(s.charts), base: isTrackId(s.base) ? s.base : undefined };
}

export function asTrack(song: OwnSong, audioSrc: string): Track {
  return {
    id: song.id as unknown as TrackId,
    title: song.title,
    subtitle: song.artist || 'Your song',
    bpm: song.bpm,
    firstBeatOffset: song.offset,
    barOffset: barOf(song),
    duration: song.duration,
    audioSrc,
    accents: unpackHits(song.hits),
    jacket: 'neon',
    lazyAudio: true,
    chorusPreview: song.preview,
  };
}

// ---- names -------------------------------------------------------------------------------------

function text(bytes: Uint8Array): string {
  const kind = bytes[0];
  const body = bytes.subarray(1);
  const label = kind === 1 ? 'utf-16' : kind === 2 ? 'utf-16be' : kind === 3 ? 'utf-8' : 'windows-1252';
  const skip = kind === 1 && body[0] === 0xfe ? new TextDecoder('utf-16be').decode(body.subarray(2)) : new TextDecoder(label).decode(body);
  return skip.split('\0')[0].replace(/^\uFEFF/, '').trim();
}

/** Title and artist from the tag at the start of an MP3, if it has one. */
export function readTag(data: ArrayBuffer): { title?: string; artist?: string } {
  const b = new Uint8Array(data);
  if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return {};
  const version = b[3];
  if (version < 3) return {};
  const synchsafe = (i: number) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  const plain = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const end = Math.min(b.length, 10 + synchsafe(6));
  const out: { title?: string; artist?: string } = {};
  for (let i = 10; i + 10 < end && b[i]; ) {
    const name = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
    const size = version === 4 ? synchsafe(i + 4) : plain(i + 4);
    if (size <= 0 || i + 10 + size > b.length) break;
    if (name === 'TIT2') out.title = text(b.subarray(i + 10, i + 10 + size));
    if (name === 'TPE1') out.artist = text(b.subarray(i + 10, i + 10 + size));
    i += 10 + size;
  }
  return out;
}

/** "03 - Some Artist - Some Song (Official Audio).mp3" becomes a title and an artist. */
export function nameFromFile(file: string): { title: string; artist: string } {
  const stem = file.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ');
  const bare = (/\s/.test(stem) ? stem : stem.replace(/-/g, ' '))
    .replace(/^(\d{1,3}\s*[-.)]\s+|0\d\s+)/, '')
    .replace(/\s*[([](official|lyrics?|audio|video|hd|hq|4k|free download)[^)\]]*[)\]]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cut = bare.split(/\s+[-–—]\s+/);
  if (cut.length >= 2) return { artist: cut[0].trim(), title: cut.slice(1).join(' - ').trim() };
  return { artist: '', title: bare || 'Untitled song' };
}

// ---- storage -----------------------------------------------------------------------------------

const DB = 'fourbeat-own-songs';

/** Sites on one host share storage, so each address keeps its own songs. */
const dbName = (): string => (location.pathname.startsWith('/fourbeat/') ? DB : `${DB}@${location.pathname.replace(/[^/]*$/, '')}`);

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export class SongShelf {
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName(), 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('songs', { keyPath: 'id' });
        request.result.createObjectStore('files');
      };
      request.onsuccess = () => {
        const db = request.result;
        // Phones close idle databases. The next call opens it again.
        db.onclose = () => { this.db = null; };
        db.onversionchange = () => { db.close(); this.db = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('blocked'));
    }).catch((error) => {
      this.db = null;
      throw error;
    });
    return this.db;
  }

  private async write(name: 'songs' | 'files', run: (store: IDBObjectStore) => void): Promise<void> {
    const tx = (await this.open()).transaction(name, 'readwrite');
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      run(tx.objectStore(name));
    });
  }

  async all(): Promise<OwnSong[]> {
    const tx = (await this.open()).transaction('songs');
    const rows = await done(tx.objectStore('songs').getAll());
    return rows.map(readStored).filter((s): s is OwnSong => s !== null).sort((a, b) => a.added - b.added);
  }

  /** A handle on the file. The bytes are only read when the song plays. */
  async file(id: OwnId): Promise<Blob | null> {
    const tx = (await this.open()).transaction('files');
    const held = await done(tx.objectStore('files').get(id));
    if (held instanceof ArrayBuffer) return new Blob([held], { type: 'audio/mpeg' });
    return held instanceof Blob ? held : null;
  }

  /** One store at a time: when a write to two stores fails, Safari's engine never says so and blocks all later ones. */
  async add(song: OwnSong, file: Blob): Promise<void> {
    try {
      await this.write('files', (files) => files.put(file, song.id));
    } catch {
      // Private windows in Safari refuse files but take plain bytes.
      const bytes = await file.arrayBuffer();
      await this.write('files', (files) => files.put(bytes, song.id));
    }
    await this.save(song);
  }

  save(song: OwnSong): Promise<void> {
    return this.write('songs', (songs) => songs.put(song));
  }

  async remove(id: OwnId): Promise<void> {
    await this.write('songs', (songs) => songs.delete(id));
    await this.write('files', (files) => files.delete(id));
  }
}
