import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BAR_BEATS, TRACK_LIST, barStart, buildTrack, trackMeta } from './tracks';

describe('where the bars start', () => {
  it('is known for every song, and agrees with the chart tools', () => {
    const tools = JSON.parse(readFileSync('scripts/charts/bars.json', 'utf8')) as Record<string, number>;
    for (const id of TRACK_LIST) expect(BAR_BEATS[id]! * 4, id).toBe(tools[id]);
  });

  it('sits a whole number of bars from the marked beat, near the start of the file', () => {
    for (const id of TRACK_LIST) {
      const { bpm, firstBeatOffset, barOffset } = trackMeta(id);
      const beat = 60 / bpm;
      const bars = (firstBeatOffset + BAR_BEATS[id]! * beat - barOffset) / (4 * beat);
      expect(Math.abs(bars - Math.round(bars)), id).toBeLessThan(1e-6);
      expect(barOffset).toBeLessThanOrEqual(beat / 2);
      expect(barOffset).toBeGreaterThan(-3.6 * beat);
      expect(buildTrack(id).barOffset).toBe(barOffset);
    }
    // These files open on beat 1.
    for (const id of ['neon-01', 'ginger-01', 'cherry-02', 'sage-02'] as const) expect(Math.abs(trackMeta(id).barOffset), id).toBeLessThan(0.01);
    expect(barStart(120, 0.2, 0)).toBe(0.2);
  });
});
