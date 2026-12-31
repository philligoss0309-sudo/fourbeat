import { it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { readSong } from '../../src/own/tempo';
import { chartFromAccents } from '../../src/songs/chart';
import { BAR_BEATS, barStart } from '../../src/songs/tracks';

/** The game reads players' files at 11,025 Hz, so this does too. Runs the built-in songs through the path that players' own files take, and writes those charts to $OWN_OUT. */
it('charts the built-in songs as if they were a player\'s own', async () => {
  const songs = JSON.parse(readFileSync(process.env.CHARTS_OUT!, 'utf8'));
  const out: Record<string, unknown> = {};
  for (const id of Object.keys(songs)) {
    const file = readdirSync('public/audio/tracks').find((f) => f.startsWith(id))!;
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `public/audio/tracks/${file}`, '-ac', '1', '-ar', '11025', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
    const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    const free = await readSong(samples, 11025);
    // Charts are compared on the known tempo and grid, so that only the note choice differs.
    const read = await readSong(samples, 11025, { bpm: songs[id].bpm, offset: songs[id].off });
    const d: Record<string, number[][]> = {};
    for (const level of ['chill', 'normal', 'hard', 'expert'] as const) d[level] = chartFromAccents(read.accents, level, `own:${id}`, songs[id].bpm, barStart(songs[id].bpm, songs[id].off, BAR_BEATS[id as never])).map((n) => [n.time, n.lane]);
    out[id] = { ...songs[id], d, free: { bpm: free.bpm, off: free.offset } };
  }
  writeFileSync(process.env.OWN_OUT!, JSON.stringify(out));
}, 120000);
