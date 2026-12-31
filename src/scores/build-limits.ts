/** Works out `limits.ts` from the real charts. Used by `npm run scores:limits` and by the test that keeps the table true. */
import { noteToken } from '../rules/game';
import { forThumbs, noteEnd, shareThumbs } from '../rules/holds';
import { placeMoves } from '../rules/moves';
import { DIFFICULTIES, type Note } from '../rules/types';
import { builtInNotes } from '../songs/charts';
import { TRACK_LIST, buildTrack, trackMeta } from '../songs/tracks';
import { parseVocalChartNotes, type VocalChartFileRaw } from '../versions/v15';
import { replay } from './log';

/** Every note perfect and every hold kept, in the order the game would settle them. */
export function perfectLog(notes: readonly Note[]): string {
  const events = notes.map((note) => ({ at: note.time, token: noteToken(note, 'perfect') }));
  for (const note of notes) if (note.hold) events.push({ at: noteEnd(note), token: 'H' });
  return events.sort((a, b) => a.at - b.at).map((e) => e.token).join('');
}

/** `read` returns the text of a chart file in `public/`. */
export function buildLimits(read: (path: string) => string): Record<string, string> {
  const table: Record<string, string> = {};
  for (const id of TRACK_LIST) {
    const track = buildTrack(id);
    const src = trackMeta(id).chartSrc;
    const file = src ? (JSON.parse(read(src.replace(/^\.\//, '').replace(/\?.*/, ''))) as VocalChartFileRaw) : null;
    for (const level of DIFFICULTIES) {
      const plain = file ? parseVocalChartNotes(file, level) : builtInNotes(track, level);
      if (!plain?.length) throw new Error(`no chart: ${id} ${level}`);
      const moves = placeMoves(plain, { id, bpm: track.bpm, firstBeat: track.firstBeatOffset }, level);
      // With and without special moves, and each as it plays by touch, where holds are taps.
      const kinds = [plain, moves, shareThumbs(forThumbs(plain)), shareThumbs(forThumbs(moves))].map((notes) => {
        const run = replay(perfectLog(notes))!;
        // Holds settle a frame or so late, which moves a few points around. Leave room for that.
        return [run.shape.notes, run.shape.worth, run.shape.tails, run.shape.holds, Math.ceil(run.score.score * 1.005)].join(' ');
      });
      table[`${id}:${level}`] = [...new Set(kinds)].join('|');
    }
  }
  return table;
}
