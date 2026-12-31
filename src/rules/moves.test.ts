import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtInNotes } from '../songs/charts';
import { forThumbs, noteEnd, shareThumbs, THUMB_REST } from './holds';
import { MOVE_CUES } from './move-cues';
import { BREATHER, hasMoveCues, placeMoves } from './moves';
import { SWIPE_PLANS } from './swipes';
import { buildTrack, TRACK_LIST } from '../songs/tracks';
import { DIFFICULTIES, type Difficulty, type Note, type TrackId } from './types';
import { parseVocalChartNotes } from '../versions/v15';

const songs = TRACK_LIST.filter(hasMoveCues);
function chartOf(id: TrackId, difficulty: Difficulty): Note[] {
  const track = buildTrack(id);
  if (!track.chartSrc) return builtInNotes(track, difficulty)!;
  return parseVocalChartNotes(JSON.parse(readFileSync(`public/${track.chartSrc.replace(/^\.?\//, '').split('?')[0]}`, 'utf8')), difficulty);
}

describe('moves placed by the sound', () => {
  it('covers every built-in song', () => {
    expect(songs).toEqual([...TRACK_LIST]);
  });
  for (const difficulty of DIFFICULTIES) {
    it(`${difficulty}: only on real moments, with plain notes between, and playable`, () => {
      for (const id of songs) {
        const track = buildTrack(id);
        const before = chartOf(id, difficulty);
        const after = placeMoves(before, { id, bpm: track.bpm, firstBeat: track.firstBeatOffset }, difficulty);
        const beat = 60 / track.bpm;
        const step = (note: Note): number => Math.round((note.time - track.firstBeatOffset) / (beat / 4));
        const cues = MOVE_CUES[id]!;
        const plan = SWIPE_PLANS[difficulty];
        const times = new Set(before.map((note) => note.time));
        // Only a drop may borrow a note from the beat next to it.
        expect(after.every((note) => times.has(note.time) || (note.flick === 'slam' && Number(cues.slam[step(note)]) >= 5) || (step(note) - cues.bar) % 16 === 0), id).toBe(true);
        expect(after.reduce((sum, note) => sum + (note.worth ?? 1), 0), id).toBe(before.length);

        const heads = after.filter((note) => note.flick || note.glide?.i === 0);
        expect(heads.length, id).toBeGreaterThan(2);
        for (const note of heads) {
          if (note.flick === 'slam') {
            expect(Number(cues.slam[step(note)]), id).toBeGreaterThanOrEqual(4);
            expect((step(note) - cues.bar) % 8, id).toBe(0);
          }
          else if (note.flick) expect(Number(cues.swipe[step(note)]), id).toBeGreaterThanOrEqual(6);
        }
        for (let i = 1; i < heads.length; i += 1) {
          const from = heads[i - 1]!.glide?.to ?? heads[i - 1]!.time;
          const to = heads[i]!.time;
          expect(to - from, id).toBeGreaterThanOrEqual(BREATHER.beats * beat - 0.002);
          const plain = after.filter((note) => note.time > from + 0.001 && note.time < to - 0.001 && !note.flick && !note.glide);
          expect(new Set(plain.map((note) => Math.round(note.time * 50))).size, id).toBeGreaterThanOrEqual(BREATHER.notes);
        }
        // Gathered and checked once: an expect for every pair of notes took longer than the time limit.
        const crowded: string[] = [];
        for (const taps of [after, shareThumbs(forThumbs(after))]) {
          for (const swipe of taps.filter((note) => note.flick)) {
            for (const other of taps) {
              if (other === swipe) continue;
              const gap = other.time - swipe.time;
              const need = swipe.flick === 'slam' ? plan.board : other.lane < 2 === swipe.lane < 2 ? (gap < 0 ? plan.before : plan.after) : plan.any;
              if (!(Math.abs(gap) + 0.002 > need)) crowded.push(`${swipe.time}: note at ${other.time}`);
              if (gap < 0 && other.hold && !(noteEnd(other) < swipe.time - 0.2)) crowded.push(`${swipe.time}: hold from ${other.time}`);
            }
          }
        }
        expect(crowded, id).toEqual([]);
        // No thumb is asked for a quicker repeat than the chart already had there.
        const quick = (taps: readonly Note[]): number[] => {
          const last = [-9, -9];
          return shareThumbs(forThumbs(taps)).filter((note) => {
            const side = note.lane < 2 ? 0 : 1;
            const gap = note.time - last[side]!;
            last[side] = note.time;
            return !note.glide?.i && gap <= Math.min(THUMB_REST, 0.15);
          }).map((note) => note.time);
        };
        const had = quick(before);
        expect(quick(after).filter((time) => !had.includes(time)), id).toEqual([]);
        if (process.env.SHOW) {
          const count = (kind: string): number => heads.filter((note) => (note.glide ? 'glide' : note.flick === 'slam' ? 'slam' : 'swipe') === kind).length;
          const drops = heads.filter((note) => note.flick === 'slam' && Number(cues.slam[step(note)]) >= 5).length;
          console.log('SHOW', difficulty, id, 'notes', after.length, 'swipe', count('swipe'), 'slam', count('slam'), `(${drops} drops)`, 'glide', count('glide'), 'at bars', heads.map((note) => `${((step(note) - cues.bar) / 16).toFixed(2)}${note.glide ? 'g' : note.flick![0]}`).join(' '));
        }
      }
    });
  }
  it('turns glides the way the lanes under them climb', () => {
    let same = 0;
    let all = 0;
    for (const id of songs) {
      const track = buildTrack(id);
      const before = chartOf(id, 'hard');
      const lane = new Map(before.map((note) => [note.time, note.lane]));
      for (const note of placeMoves(before, { id, bpm: track.bpm, firstBeat: track.firstBeatOffset }, 'hard')) {
        if (note.glide?.i !== 0) continue;
        // A double at either end has no single lane to climb from.
        if ([note.glide.from, note.glide.to].some((time) => before.filter((other) => other.time === time).length !== 1)) continue;
        const climb = lane.get(note.glide.to)! - lane.get(note.glide.from)!;
        if (!climb) continue;
        all += 1;
        same += Number(climb > 0 === note.glide.dir > 0);
      }
    }
    expect(all).toBeGreaterThan(40);
    expect(same).toBe(all);
  });
  it('gives a mirrored chart the same moves the other way round, so an online match stays fair', () => {
    const flip = (notes: Note[]): Note[] => notes.map((note) => ({ ...note, lane: 3 - note.lane }));
    const song = (id: TrackId) => ({ id, bpm: buildTrack(id).bpm, firstBeat: buildTrack(id).firstBeatOffset });
    for (const id of songs) {
      const notes = chartOf(id, 'hard');
      const plain = placeMoves(notes, song(id), 'hard');
      const mirrored = placeMoves(flip(notes), { ...song(id), mirror: true }, 'hard');
      const look = (list: Note[]) => list.map((note) => `${note.time.toFixed(3)} ${note.worth ?? 1} ${note.glide ? 'glide' : note.flick === 'slam' ? 'slam' : note.flick ? 'swipe' : ''}`).sort();
      expect(look(mirrored), id).toEqual(look(plain));
    }
  });
  it('works on a cut of a song, as Tour plays it, without half a glide', () => {
    for (const id of songs) {
      const track = buildTrack(id);
      const cut = chartOf(id, 'normal').filter((note) => note.time >= 41.4 && note.time <= 99.2);
      const placed = placeMoves(cut, { id, bpm: track.bpm, firstBeat: track.firstBeatOffset }, 'normal');
      expect(placed.some((note) => note.flick || note.glide), id).toBe(true);
      placed.forEach((note, i) => {
        if (note.glide) expect(placed[i + note.glide.n - 1 - note.glide.i]?.glide?.i, id).toBe(note.glide.n - 1);
      });
      expect(placed.reduce((sum, note) => sum + (note.worth ?? 1), 0), id).toBe(cut.length);
    }
  });
  it('leaves songs without cues alone', () => {
    const notes = chartOf('neon-02', 'normal');
    expect(placeMoves(notes, { id: 'own-song' as TrackId, bpm: 164, firstBeat: 0 }, 'normal')).toEqual(notes);
  });
});
