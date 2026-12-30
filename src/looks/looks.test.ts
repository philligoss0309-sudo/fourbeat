import { describe, expect, it } from 'vitest';
import { LANE_PALETTES, laneColors, normalizeVisualSettings } from '../settings';
import { LOOKS, createLook, normalizeLook, type LookId } from './index';
import { Mesh } from './mesh';
import { windows } from './shiny';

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

  it('frames the gutters only when they have room', () => {
    const stage = { left: 380, top: 80, right: 1060, bottom: 780 };
    expect(windows({ w: 1440, h: 900 }, stage, 16)).toEqual([[16, 16, 348, 868], [1076, 16, 348, 868]]);
    expect(windows({ w: 760, h: 900 }, { ...stage, left: 40, right: 720 }, 16)).toEqual([]);
  });
});
