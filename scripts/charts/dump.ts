import { it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { TRACK_LIST, buildTrack } from '../../src/songs/tracks';
import { chartFromAccents } from '../../src/songs/chart';
import { builtInNotes } from '../../src/songs/charts';
import { parseVocalChartNotes } from '../../src/versions/v15';

/** Writes every built-in chart, as the game plays it, to $CHARTS_OUT. */
it('dumps the charts', () => {
  const out: Record<string, unknown> = {};
  for (const id of TRACK_LIST) {
    const t = buildTrack(id);
    const d: Record<string, number[][]> = {};
    for (const level of ['chill', 'normal', 'hard', 'expert'] as const) {
      const notes = t.chartSrc
        ? parseVocalChartNotes(JSON.parse(readFileSync('public/' + t.chartSrc.slice(2).split('?')[0], 'utf8')), level)
        : builtInNotes(t, level) ?? chartFromAccents(t.accents, level, `synth:${id}`, t.bpm);
      d[level] = notes.map((n) => (n.hold ? [n.time, n.lane, n.hold] : [n.time, n.lane]));
    }
    out[id] = { bpm: t.bpm, off: t.firstBeatOffset, dur: t.duration, src: t.chartSrc ? 'json' : 'gen', d };
  }
  writeFileSync(process.env.CHARTS_OUT ?? '/tmp/fourbeat-charts/dump.json', JSON.stringify(out));
});
