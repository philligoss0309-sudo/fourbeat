import { describe, expect, it } from 'vitest';
import { asTrack, dropStrays, isOwnId, nameFromFile, packHits, readStored, readTag, unpackHits, type OwnSong } from './songs';
import { buildTrack, isTrackId, setOwnTracks, trackMeta } from '../songs/tracks';
import type { TrackId } from '../rules/types';

const song: OwnSong = {
  v: 1, id: 'own:abc', title: 'Night Drive', artist: 'Someone', file: 'a.mp3', size: 9, duration: 100, bpm: 120, offset: 0.4,
  steadiness: 0.8, preview: [20, 36], hits: [[1.4, 0, 1], [1.9, 1, 0]], added: 1,
};

describe('own songs', () => {
  it('reads names out of file names', () => {
    expect(nameFromFile('03 - Some Artist - Some Song (Official Audio).mp3')).toEqual({ artist: 'Some Artist', title: 'Some Song' });
    expect(nameFromFile('night_drive.wav')).toEqual({ artist: '', title: 'night drive' });
    expect(nameFromFile('07-night-drive.mp3').title).toBe('night drive');
    expect(nameFromFile('.mp3').title).toBe('Untitled song');
  });

  it('drops false hits far into a silent ending, but keeps a part after a break', () => {
    const beat = (from: number, to: number): OwnSong['hits'] => Array.from({ length: (to - from) * 2 }, (_, i) => [from + i / 2, 0, 1]);
    const music = beat(1, 60);
    expect(dropStrays([...music, [95, 0, 1], [110, 2, 0]], 120)).toEqual(music);
    const twoParts = [...music, ...beat(75, 110)];
    expect(dropStrays(twoParts, 120)).toEqual(twoParts);
    expect(dropStrays([...music, [64, 0, 1]], 70)).toHaveLength(music.length + 1); // one last hit after a pause
    expect(readStored({ ...song, duration: 120, hits: [...music, [100, 0, 1]] })?.hits).toEqual(music);
  });

  it('reads the title and artist tag of an MP3', () => {
    const frame = (name: string, value: string) => [...name].map((c) => c.charCodeAt(0)).concat([0, 0, 0, value.length + 1, 0, 0, 3], [...value].map((c) => c.charCodeAt(0)));
    const frames = [...frame('TIT2', 'Night Drive'), ...frame('TPE1', 'Someone')];
    const bytes = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, frames.length, ...frames, 0, 0, 0, 0]);
    expect(readTag(bytes.buffer)).toEqual({ title: 'Night Drive', artist: 'Someone' });
    expect(readTag(new Uint8Array([1, 2, 3, 4]).buffer)).toEqual({});
  });

  it('keeps hits through storage and refuses broken songs', () => {
    expect(packHits(unpackHits(song.hits))).toEqual(song.hits);
    expect(readStored(song)).toEqual(song);
    expect(readStored({ ...song, bpm: Number.NaN })).toBeNull();
    expect(readStored({ ...song, id: 'neon-01' })).toBeNull();
  });

  it('becomes a normal track without joining the shipped songs', () => {
    const id = song.id as unknown as TrackId;
    setOwnTracks([asTrack(song, 'blob:x')]);
    expect(trackMeta(id)).toMatchObject({ title: 'Night Drive', bpm: 120, audioSrc: 'blob:x' });
    expect(buildTrack(id).accents).toHaveLength(2);
    expect(isTrackId(song.id)).toBe(false);
    expect(isOwnId(song.id)).toBe(true);
    setOwnTracks([]);
    expect(trackMeta(id).id).toBe('neon-01'); // a removed song never leaves a hole
  });
});
