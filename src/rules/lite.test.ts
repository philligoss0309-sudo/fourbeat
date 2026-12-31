import { describe, expect, it } from 'vitest';
import { DEFAULT_VISUAL_SETTINGS, drawnVisuals, normalizeVisualSettings } from './settings';

describe('Lite mode', () => {
  it('is off unless the player turned it on', () => {
    expect(DEFAULT_VISUAL_SETTINGS.lite).toBe(false);
    expect(normalizeVisualSettings({}).lite).toBe(false);
    expect(normalizeVisualSettings({ lite: 1 }).lite).toBe(false);
    expect(normalizeVisualSettings({ lite: true }).lite).toBe(true);
  });

  it('changes nothing while it is off', () => {
    const own = normalizeVisualSettings({ neonCrew: true });
    expect(drawnVisuals(own)).toBe(own);
  });

  it('leaves out the background and the crew, keeps the dancer, and never rewrites the saved choices', () => {
    const own = normalizeVisualSettings({ lite: true, calmBackground: false, neonCrew: true });
    const { calmBackground, neonCrew, ...rest } = drawnVisuals(own);
    expect([calmBackground, neonCrew]).toEqual([true, false]);
    expect(rest.dancerOpacity).toBe(1);
    expect(own).toMatchObject({ calmBackground: false, neonCrew: true });
  });
});
