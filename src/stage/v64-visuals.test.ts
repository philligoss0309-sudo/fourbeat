import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { menuTickerCopy } from '../menu/menu-equalizers';
import {
  CLOUDY_ADDED,
  CLOUDY_SPOTS,
  CLOUDY_STYLE,
  CLOUDY_TIER,
  cloudyClock,
  cloudyFlash,
  cloudyFlashAdded,
  emblemTierAlpha,
} from './cloudy-sidebars';

describe('v64 menu tickers and GW2 side equalizers', () => {
  it('uses THIS SONG IS PLAYING + selected song on song menu and YOU ARE LISTENING TO THIS PLAYLIST on YouTube menu', () => {
    const song = menuTickerCopy({
      mode: 'synth',
      trackTitle: 'Hyperdrive Neon',
      trackSubtitle: 'Arcade electro rush',
      characterName: 'Neon',
      difficulty: 'normal',
    });
    expect(song.top).toContain('THIS SONG IS PLAYING');
    expect(song.top).toContain('HYPERDRIVE NEON');
    expect(song.bottom).toContain('SELECTED: HYPERDRIVE NEON');

    const yt = menuTickerCopy({
      mode: 'youtube',
      trackTitle: 'Hyperdrive Neon',
      trackSubtitle: 'Arcade electro rush',
      characterName: 'Neon',
      difficulty: 'normal',
      youtubeLabel: 'ROAD TRIP',
    });
    expect(yt.top).toContain('YOU ARE LISTENING TO THIS PLAYLIST');
    expect(yt.top).toContain('ROAD TRIP');
    expect(yt.bottom).toContain('PLAYLIST LINKS PLAY THE WHOLE LIST');
  });

  it('keeps #local-btn, gamepad focus ring, Drífa chamfered combo plate, and six-dancer menu width in src/style.css', () => {
    const css = readFileSync('src/style.css', 'utf8');
    expect(css).toContain('#local-btn');
    expect(css).toContain('.gp-focus');
    expect(css).toContain('#app[data-character="drifa"] #float-combo.show');
    expect(css).toContain('clip-path: polygon(');
    expect(css).toContain('.char-grid.char-grid-six');
    expect(css).toContain('#app[data-screen="menu"].roster-six .shell');
  });
});

describe('v64 cloudy gameplay sidebars (UV-27c)', () => {
  it('defines styles and motifs for all six characters', () => {
    expect(Object.keys(CLOUDY_STYLE).sort()).toEqual(['cadence', 'cherry', 'drifa', 'ginger', 'neon', 'sage']);
    expect(CLOUDY_STYLE.sage.motif).toBe('curl');
    expect(CLOUDY_STYLE.neon.motif).toBe('hex');
    expect(CLOUDY_STYLE.ginger.motif).toBe('wave');
    expect(CLOUDY_STYLE.cherry.motif).toBe('heart');
    expect(CLOUDY_STYLE.cadence.motif).toBe('impact');
    expect(CLOUDY_STYLE.drifa.motif).toBe('snow');
  });

  it('places two smaller added splashes per side in the vertical gaps alternating outer/inner', () => {
    expect(CLOUDY_SPOTS[0]).toHaveLength(3);
    expect(CLOUDY_SPOTS[1]).toHaveLength(3);
    expect(CLOUDY_ADDED[0]).toEqual([[0.20, 0.385, 0.50], [0.80, 0.705, 0.50]]);
    expect(CLOUDY_ADDED[1]).toEqual([[0.80, 0.345, 0.50], [0.20, 0.665, 0.50]]);
  });

  it('lights added splashes on the opposite part of the beat (after .48) while dark before .42', () => {
    const T = CLOUDY_TIER.peak;
    const onClock = { ...cloudyClock(0.1, 120), n: 0, ph: 0.16 };
    const offClock = { ...cloudyClock(0.35, 120), n: 0, ph: 0.70 };
    expect(cloudyFlash(0, T, onClock, false)).toBeGreaterThan(0.5);
    expect(cloudyFlashAdded(0, T, onClock, false)).toBe(0);
    expect(cloudyFlash(0, T, offClock, false)).toBe(0);
    expect(cloudyFlashAdded(0, T, offClock, false)).toBeGreaterThan(0.5);
  });

  it('scales emblem tier alpha across dismal, neutral, high, peak', () => {
    expect(emblemTierAlpha('dismal')).toBe(0.45);
    expect(emblemTierAlpha('neutral')).toBe(0.7);
    expect(emblemTierAlpha('high')).toBe(1);
    expect(emblemTierAlpha('peak')).toBe(1);
  });
});
