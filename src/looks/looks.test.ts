import { describe, expect, it } from 'vitest';
import { LANE_PALETTES, laneColors, normalizeVisualSettings } from '../rules/settings';
import { LOOKS, createLook, normalizeLook, type LookId } from './index';
import { Mesh } from './mesh';
import { bandsOf, song, streakStep } from './song';
import { tonesOf } from './worlds';


describe('looks', () => {
  it('keeps the usual look for new players and for saves that name an unknown one', () => {
    expect(normalizeVisualSettings({}).look).toBe('stage');
    expect(normalizeLook('neon-goo')).toBe('stage');
    expect(createLook('stage')).toBeNull();
    for (const id of Object.keys(LOOKS) as LookId[]) expect(normalizeVisualSettings({ look: id }).look).toBe(id);
  });

  it('brings its own lane colors, but never over a palette the player picked', () => {
    expect(laneColors({ look: 'stage', lanePalette: 'deconflicted' })).toEqual(LANE_PALETTES.deconflicted);
    expect(laneColors({ look: 'grid', lanePalette: 'deconflicted' })).toEqual(LOOKS.grid.lanes);
    expect(laneColors({ look: 'grid', lanePalette: 'high-contrast' })).toEqual(LANE_PALETTES['high-contrast']);
  });

  it('bends the grid on a push and lets it settle', () => {
    const mesh = new Mesh();
    mesh.cover(0, 0, 360, 600, 24);
    mesh.push(180, 480, 25, 200);
    mesh.run(1 / 60);
    expect(mesh.bent).toBeGreaterThan(5);
    let most = 0;
    for (let i = 0; i < 600; i++) {
      if (i < 200) mesh.push(180, 480, 25, 200);
      mesh.run(1 / 60);
      most = Math.max(most, mesh.bent);
    }
    expect(Number.isFinite(most)).toBe(true);
    expect(mesh.bent).toBeLessThan(0.5);
  });

  it('counts the streak in the same steps for every look, and reads any number of levels as twelve', () => {
    expect([0, 24, 25, 50, 99, 100, 400].map(streakStep)).toEqual([0, 0, 1, 2, 2, 3, 3]);
    song.source = () => Array.from({ length: 24 }, (_, i) => (i < 8 ? 1 : 0));
    for (let i = 1; i < 60; i++) song.tick(i * 16, i / 30, false);
    song.source = () => null;
    expect(song.bass).toBeGreaterThan(0.95);
    expect(song.high).toBeLessThan(0.05);
    const freq = new Uint8Array(512);
    freq.fill(255, 1, 3);
    const bands = bandsOf(freq, 47);
    expect(bands).toHaveLength(12);
    expect(bands[0]).toBe(1);
    expect(bands[11]).toBe(0);
  });

  it('keeps the game’s own lanes and notes in the looks that only change the surroundings', () => {
    const own = (Object.keys(LOOKS) as LookId[]).filter((id) => createLook(id)?.board);
    expect(own).toEqual(['grid', 'flip', 'chrome']);
  });

  it('knows a dancer’s dark from either order of her two colors', () => {
    expect(tonesOf('#2ee9ff', '#e040fb')).toEqual(['#2ee9ff', '#e040fb', '#4b22c9']);
    expect(tonesOf('#e040fb', '#2ee9ff')).toEqual(['#2ee9ff', '#e040fb', '#4b22c9']);
  });
});
