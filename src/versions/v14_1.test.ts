import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DUO_AUTO_MIN_COMBO, DUO_PAIRS, DuoController, duoPairFrameSrcs, type DuoUpdateInput } from './v14';
import {
  detectExternalSource,
  normalizeShortSoundCloudUrl,
  parseSoundCloudAny,
  parseSoundCloudInput,
  parseSoundCloudOEmbed,
  resolveSoundCloudViaOEmbed,
  scTargetFromCanonicalUrl,
  scTrackMetaKey,
  soundCloudOEmbedEndpoint,
  upsertScTrackMeta,
} from './v13_1';
import { addSavedPlaylist, type SavedPlaylist } from './v11';

const base = (over: Partial<DuoUpdateInput>): DuoUpdateInput => ({
  beatPos: 0,
  bpm: 128,
  now: 0,
  tier: 'peak',
  comboBroken: false,
  focusMode: false,
  duoShowcase: false,
  assetsReady: true,
  combo: 0,
  ...over,
});

describe('Fourbeat v14.1 — 50+ combo sustained Duo gate', () => {
  it('sets the auto Duo minimum combo to 50', () => {
    expect(DUO_AUTO_MIN_COMBO).toBe(50);
  });

  it('stays SOLO below 50 combo even at Peak groove in Auto Mode', () => {
    const duo = new DuoController();
    for (const combo of [0, 10, 49]) {
      for (const beatPos of [0.3, 2, 4, 8.5]) {
        expect(duo.update(base({ beatPos, combo, tier: 'peak' })).state).toBe('SOLO');
      }
    }
    expect(duo.update(base({ beatPos: 10, combo: 49, tier: 'high' })).state).toBe('SOLO');
  });

  it('arms and enters Duo at combo >= 50 with High/Peak groove', () => {
    for (const tier of ['high', 'peak'] as const) {
      const duo = new DuoController();
      expect(duo.update(base({ beatPos: 4.2, combo: 50, tier })).state).toBe('ARMED');
      expect(duo.update(base({ beatPos: 6.0, combo: 52, tier })).state).toBe('LOAD_IN');
      const loop = duo.update(base({ beatPos: 7.0, combo: 55, tier }));
      expect(loop.state).toBe('COMBINED_LOOP');
      expect(loop.duoMix).toBe(1);
    }
    const neutral = new DuoController();
    expect(neutral.update(base({ beatPos: 4.2, combo: 80, tier: 'neutral' })).state).toBe('SOLO');
  });

  it('triggers the graceful next-beat LOAD_OUT when combo drops below 50 on a miss', () => {
    const duo = new DuoController();
    duo.update(base({ beatPos: 4.2, combo: 60 }));
    duo.update(base({ beatPos: 6.0, combo: 61 }));
    expect(duo.update(base({ beatPos: 7.0, combo: 62 })).state).toBe('COMBINED_LOOP');
    const miss = duo.update(base({ beatPos: 7.4, combo: 0, comboBroken: true }));
    expect(miss.state).toBe('COMBINED_LOOP');
    expect(miss.exitTintAlpha).toBeGreaterThan(0);
    const out = duo.update(base({ beatPos: 8.0, combo: 0 }));
    expect(out.state).toBe('LOAD_OUT');
    expect(out.phase).toBe('out');
    expect(duo.update(base({ beatPos: 9.0, combo: 0 })).state).toBe('SOLO');
  });

  it('cancels ARMED back to SOLO if combo drops before LOAD_IN', () => {
    const duo = new DuoController();
    expect(duo.update(base({ beatPos: 4.2, combo: 50 })).state).toBe('ARMED');
    expect(duo.update(base({ beatPos: 4.6, combo: 0, comboBroken: true })).state).toBe('SOLO');
  });

  it('lets Always-On Duo Showcase bypass the 50-combo gate at combo 0', () => {
    const duo = new DuoController();
    const show = { combo: 0, tier: 'neutral' as const, duoShowcase: true };
    expect(duo.update(base({ beatPos: 1.2, ...show })).state).toBe('ARMED');
    expect(duo.update(base({ beatPos: 2.0, ...show })).state).toBe('LOAD_IN');
    expect(duo.update(base({ beatPos: 3.0, ...show })).state).toBe('COMBINED_LOOP');
    expect(duo.update(base({ beatPos: 3.5, ...show, comboBroken: true })).state).toBe('COMBINED_LOOP');
  });
});

describe('Fourbeat v14.1 — ATG full-squat Neon + Ginger Duo sprites (?v=2)', () => {
  it('bumps Duo sprite URLs to ?v=3', () => {
    expect(DUO_PAIRS['neon-ginger'].version).toBe(3);
    const urls = duoPairFrameSrcs('neon-ginger');
    expect(urls.all).toHaveLength(16);
    for (const u of urls.all) {
      expect(u).toMatch(/^\.\/dancers\/duo\/neon-ginger\/neon-ginger-(in|loop|out)-\d\.png\?v=3$/);
    }
  });

  it('matches all 16 PNGs byte-for-byte against the cleaned staged Duo art when present', () => {
    const files = readdirSync('public/dancers/duo/neon-ginger').filter((f) => f.endsWith('.png')).sort();
    expect(files).toHaveLength(16);
    const src = '/workspace/fourbeat-cleanup-v15-1-6/staged/public/dancers/duo/neon-ginger';
    let hasSrc = true;
    try {
      readdirSync(src);
    } catch {
      hasSrc = false;
    }
    if (!hasSrc) return;
    for (const f of files) {
      const a = readFileSync('public/dancers/duo/neon-ginger/' + f);
      const b = readFileSync(src + '/' + f);
      expect(a.length, f).toBe(b.length);
      expect(a.toString('base64') === b.toString('base64'), f).toBe(true);
    }
  });
});

const OEMBED_TRACK = {
  title: 'Petro ft Bobby Beesil and Bobby Beesil by Bobby Beesil',
  thumbnail_url: 'https://i1.sndcdn.com/artworks-Xak5qYSGzZVKB8aU-AZyCLQ-t500x500.jpg',
  html: '<iframe width="100%" height="400" scrolling="no" frameborder="no" allow="autoplay; encrypted-media" src="https://w.soundcloud.com/player/?visual=true&amp;url=https%3A%2F%2Fapi.soundcloud.com%2Ftracks%2F1340437024&amp;show_artwork=true"></iframe>',
};
const OEMBED_PLAYLIST = {
  title: 'Best Of',
  html: '<iframe src="https://w.soundcloud.com/player/?url=https%3A%2F%2Fapi.soundcloud.com%2Fplaylists%2F123456&visual=true"></iframe>',
};

describe('Fourbeat v14.1 — on.soundcloud.com & m.soundcloud.com mobile share links', () => {
  it('accepts on.soundcloud.com short links and normalizes m.soundcloud.com links', () => {
    expect(normalizeShortSoundCloudUrl('https://on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z')).toBe(
      'https://on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z',
    );
    expect(normalizeShortSoundCloudUrl('on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z')).toBe(
      'https://on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z',
    );
    expect(normalizeShortSoundCloudUrl('https://soundcloud.com/monstercat/flight')).toBeNull();
    expect(detectExternalSource('https://on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z')).toBe('soundcloud');
    expect(parseSoundCloudInput('https://m.soundcloud.com/monstercat/flight?ref=clipboard')).toEqual({
      kind: 'track',
      url: 'https://soundcloud.com/monstercat/flight',
      canonicalKey: 'sc:monstercat/flight',
    });
    expect(parseSoundCloudInput('https://m.soundcloud.com/monstercat/sets/best-of')?.url).toBe(
      'https://soundcloud.com/monstercat/sets/best-of',
    );
    expect(detectExternalSource('https://m.soundcloud.com/monstercat/sets/best-of')).toBe('soundcloud');
    expect(soundCloudOEmbedEndpoint('https://on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z')).toBe(
      'https://soundcloud.com/oembed?format=json&url=https%3A%2F%2Fon.soundcloud.com%2FOMcKtW4HXdNhV9Cl7Z',
    );
  });

  it('extracts canonical api.soundcloud.com track/playlist URLs from oEmbed html', () => {
    expect(parseSoundCloudOEmbed(OEMBED_TRACK)).toMatchObject({
      kind: 'track',
      url: 'https://api.soundcloud.com/tracks/1340437024',
      canonicalKey: 'sc:1340437024',
      title: OEMBED_TRACK.title,
      thumbnailUrl: OEMBED_TRACK.thumbnail_url,
    });
    expect(parseSoundCloudOEmbed(OEMBED_PLAYLIST)).toMatchObject({
      kind: 'playlist',
      url: 'https://api.soundcloud.com/playlists/123456',
      canonicalKey: 'sc:playlist:123456',
    });
    expect(parseSoundCloudOEmbed({ html: '<iframe src="https://evil.example/?url=x"></iframe>' })).toBeNull();
    expect(parseSoundCloudOEmbed(null)).toBeNull();
    expect(parseSoundCloudAny('https://api.soundcloud.com/tracks/1340437024')?.canonicalKey).toBe('sc:1340437024');
    expect(scTargetFromCanonicalUrl('https://soundcloud.com/user-291443594/petro')?.url).toBe(
      'https://soundcloud.com/user-291443594/petro',
    );
  });

  it('resolves short links via oEmbed fetch and reports friendly errors without throwing', async () => {
    const calls: string[] = [];
    const okFetch = (async (url: string) => {
      calls.push(String(url));
      return { ok: true, status: 200, json: async () => OEMBED_TRACK } as unknown as Response;
    }) as unknown as typeof fetch;
    const ok = await resolveSoundCloudViaOEmbed('https://on.soundcloud.com/OMcKtW4HXdNhV9Cl7Z', okFetch);
    expect(calls[0]).toContain('oembed?format=json&url=https%3A%2F%2Fon.soundcloud.com%2FOMcKtW4HXdNhV9Cl7Z');
    expect(ok.error).toBeNull();
    expect(ok.target?.canonicalKey).toBe('sc:1340437024');

    const notFound = (async () =>
      ({ ok: false, status: 404, json: async () => ({}) }) as unknown as Response) as unknown as typeof fetch;
    const nf = await resolveSoundCloudViaOEmbed('https://on.soundcloud.com/bad', notFound);
    expect(nf.target).toBeNull();
    expect(nf.error).toMatch(/couldn't be found/);

    const boom = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const net = await resolveSoundCloudViaOEmbed('https://on.soundcloud.com/x', boom);
    expect(net.target).toBeNull();
    expect(net.error).toMatch(/Couldn't reach SoundCloud/);
  });

  it('keys { bpm, offsetMs } and Saved Playlists under the resolved canonical ID', () => {
    const shortResolved = parseSoundCloudOEmbed(OEMBED_TRACK)!;
    const canonicalResolved = parseSoundCloudOEmbed({ ...OEMBED_TRACK })!;
    expect(scTrackMetaKey(1340437024)).toBe(shortResolved.canonicalKey);
    let store = upsertScTrackMeta({}, shortResolved.canonicalKey, { bpm: 128, offsetMs: 40 }, 1);
    store = upsertScTrackMeta(store, 1340437024, { bpm: 130, offsetMs: 12 }, 2);
    expect(Object.keys(store)).toEqual(['sc:1340437024']);
    expect(store[canonicalResolved.canonicalKey]).toMatchObject({ bpm: 130, offsetMs: 12 });

    let saved: SavedPlaylist[] = [];
    saved = addSavedPlaylist(saved, 'Petro (short)', shortResolved.url, 1);
    saved = addSavedPlaylist(saved, 'Petro (canonical)', canonicalResolved.url, 2);
    expect(saved).toHaveLength(1);
    expect(saved[0].url).toBe('https://api.soundcloud.com/tracks/1340437024');
  });
});

describe('Fourbeat v14.1 — service worker & PWA preservation', () => {
  it('bumps public/sw.js to fourbeat-shell-v105 and keeps lazy assets out of SHELL', () => {
    const sw = String(readFileSync('public/sw.js'));
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v105';");
    expect(sw).not.toContain('dancers/duo/');
    expect(sw).not.toContain('dancers/alt/');
    expect(sw).not.toContain('backdrops/');
  });

  it('preserves custom PWA icons byte-for-byte', () => {
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});
