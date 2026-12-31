import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ReccoBeatsProvider,
  bpmSearchUrl,
  cleanSongTitle,
  durationOk,
  parseImportedSong,
  tempoChoices,
  type BpmLookupProvider,
  type LookupQuery,
  type LookupResult,
} from './bpm-lookup';
import { BpmSuggestionPanel, PRIVACY_LINE, type ImportedSong } from './bpm-panel';

class FakeRoot {
  hidden = true;
  innerHTML = '';
  click: ((ev: unknown) => void) | null = null;
  addEventListener(type: string, fn: (ev: unknown) => void) {
    if (type === 'click') this.click = fn;
  }
  contains() {
    return true;
  }
  querySelector() {
    return this.manual;
  }
  manual: { value: string } | null = null;
  tap(action: string, bpm?: number) {
    const el = { dataset: { bpmAction: action, bpm: bpm === undefined ? undefined : String(bpm) } };
    this.click?.({ target: { closest: () => el } });
  }
}

function setup(song: ImportedSong | null, result: LookupResult) {
  const root = new FakeRoot();
  let current = 120;
  const applied: number[] = [];
  const queries: LookupQuery[] = [];
  const provider: BpmLookupProvider = {
    name: 'Fake',
    async lookup(q) {
      queries.push(q);
      if (typeof q.savedBpm === 'number') {
        return { status: 'found', query: q.title, candidate: { title: q.title, artist: q.artist, bpm: q.savedBpm }, alternates: [], source: 'Saved for this song', route: 'saved' };
      }
      return result;
    },
  };
  const panel = new BpmSuggestionPanel(root as unknown as HTMLElement, {
    provider,
    getSong: () => song,
    getCurrentBpm: () => current,
    applyBpm: (b) => {
      applied.push(b);
      current = b;
    },
  });
  return { root, panel, applied, queries };
}

const scSong: ImportedSong = { source: 'soundcloud', key: 'sc:293', title: 'Flickermood', artistHint: 'Forss', durationSec: 214 };
const found = (bpm: number, route: 'isrc' | 'title-search' | 'artist-route' = 'title-search'): LookupResult => ({
  status: 'found',
  query: 'Forss - Flickermood',
  candidate: { title: 'Flickermood', artist: 'Forss', bpm },
  alternates: [],
  source: 'ReccoBeats',
  route,
});

describe('confirm before apply', () => {
  it('does not change BPM when a suggestion arrives', async () => {
    const t = setup(scSong, found(148));
    t.panel.open();
    await t.panel.suggest();
    expect(t.panel.state.phase).toBe('found');
    expect(t.root.innerHTML).toContain('data-bpm-suggestion="148"');
    expect(t.applied).toEqual([]);
  });

  it('applies only after a tap on a Use choice', async () => {
    const t = setup(scSong, found(148));
    t.panel.open();
    await t.panel.suggest();
    t.root.tap('search-again');
    await Promise.resolve();
    expect(t.applied).toEqual([]);
    t.root.tap('use', 148);
    expect(t.applied).toEqual([148]);
  });

  it('half/double chips also need a tap', async () => {
    const t = setup(scSong, found(150));
    t.panel.open();
    await t.panel.suggest();
    expect(t.applied).toEqual([]);
    t.root.tap('use', 75);
    expect(t.applied).toEqual([75]);
  });

  it('manual entry applies only through its own button and clamps to 60-220', () => {
    const t = setup(scSong, found(100));
    t.panel.open();
    t.root.manual = { value: '999' };
    t.root.tap('manual');
    expect(t.applied).toEqual([220]);
    const u = setup(scSong, found(100));
    u.panel.open();
    u.root.manual = { value: '' };
    u.root.tap('manual');
    expect(u.applied).toEqual([]);
  });
});

describe('saved player value wins', () => {
  it('shows the saved BPM without calling the network, and applies nothing until tapped', async () => {
    const t = setup({ ...scSong, savedBpm: 132 }, found(148));
    t.panel.open();
    expect(t.root.innerHTML).toContain('saved for this song: 132');
    await t.panel.suggest();
    expect(t.queries[0].savedBpm).toBe(132);
    expect(t.panel.state.result).toMatchObject({ route: 'saved' });
    expect(t.root.innerHTML).toContain('Saved BPM');
    expect(t.applied).toEqual([]);
  });

  it('Search again asks the source even when a value is saved, still without applying', async () => {
    const t = setup({ ...scSong, savedBpm: 132 }, found(148));
    t.panel.open();
    await t.panel.suggest(true);
    expect(t.queries[0].savedBpm).toBeNull();
    expect(t.panel.state.result).toMatchObject({ route: 'title-search' });
    expect(t.applied).toEqual([]);
  });

  it('provider returns the saved value before any request', async () => {
    let calls = 0;
    const p = new ReccoBeatsProvider({ fetchJson: async () => { calls++; return {}; } });
    const r = await p.lookup({ source: 'youtube', rawTitle: 'x', artist: '', title: 'x', savedBpm: 101 });
    expect(r).toMatchObject({ status: 'found', route: 'saved' });
    expect(calls).toBe(0);
  });
});

describe('no match', () => {
  it.each([
    ['no-results', 'No match found for this artist and title.'],
    ['no-bpm', 'Found the song, but no BPM is listed for it.'],
  ] as const)('shows %s with fallbacks and leaves BPM unchanged', async (reason, text) => {
    const t = setup(scSong, { status: 'no-match', query: 'x', reason, source: 'ReccoBeats' });
    t.panel.open();
    await t.panel.suggest();
    expect(t.panel.state.phase).toBe('no-match');
    expect(t.root.innerHTML).toContain(text);
    expect(t.root.innerHTML).toContain('data-bpm-search');
    expect(t.root.innerHTML).toContain('data-bpm-manual');
    expect(t.root.innerHTML).toContain('Search again');
    expect(t.applied).toEqual([]);
  });

  it('shows lookup errors with the fallback', async () => {
    const t = setup(scSong, { status: 'error', query: 'x', message: 'Lookup timed out', source: 'ReccoBeats' });
    t.panel.open();
    await t.panel.suggest();
    expect(t.root.innerHTML).toContain('Lookup unavailable');
    expect(t.applied).toEqual([]);
  });
});

describe('panel content', () => {
  it('has editable artist and title fields and the ReccoBeats privacy line', () => {
    const t = setup(scSong, found(148));
    t.panel.open();
    expect(t.panel.artistField).toBe('Forss');
    expect(t.panel.titleField).toBe('Flickermood');
    expect(t.root.innerHTML).toContain('data-bpm-artist');
    expect(t.root.innerHTML).toContain('data-bpm-title');
    expect(t.root.innerHTML).toContain(PRIVACY_LINE);
    expect(t.root.innerHTML).toContain('https://www.google.com/search?q=Forss%20Flickermood%20bpm');
  });

  it('passes edited fields, ISRC and duration to the provider', async () => {
    const t = setup({ ...scSong, isrc: 'DEP960300042' }, found(148));
    t.panel.open();
    await t.panel.suggest();
    expect(t.queries[0]).toMatchObject({ artist: 'Forss', title: 'Flickermood', isrc: 'DEP960300042', durationSec: 214 });
    t.panel.titleField = 'Flicker';
    await t.panel.suggest();
    expect(t.queries[1]).toMatchObject({ artist: 'Forss', title: 'Flicker', isrc: undefined });
  });
});

describe('half / double choices and default', () => {
  it('offers both chips only when each fits 60-220', () => {
    expect(tempoChoices(100)).toMatchObject({ half: null, double: 200 });
    expect(tempoChoices(128)).toMatchObject({ half: 64, double: null });
    expect(tempoChoices(105)).toMatchObject({ half: null, double: 210 });
  });
  it('doubles a result under 90 and halves one over 200, keeping the raw value', () => {
    expect(tempoChoices(87.5)).toMatchObject({ raw: 87.5, suggested: 175, defaultChanged: true });
    expect(tempoChoices(222)).toMatchObject({ raw: 222, suggested: 111, defaultChanged: true });
    expect(tempoChoices(148.013)).toMatchObject({ raw: 148, suggested: 148, defaultChanged: false });
  });
  it('shows the raw source value when the default differs', async () => {
    const t = setup(scSong, found(87.5));
    t.panel.open();
    await t.panel.suggest();
    expect(t.root.innerHTML).toContain('data-bpm-suggestion="175"');
    expect(t.root.innerHTML).toContain('Source says 87.5');
    expect(t.root.innerHTML).toContain('Use &frac12;&times; &middot; 88');
    expect(t.applied).toEqual([]);
  });
});

describe('title parsing', () => {
  it('keeps remix tags and drops video noise', () => {
    expect(cleanSongTitle('Toto - Africa (Official HD Video)')).toBe('Toto - Africa');
    expect(cleanSongTitle('Song Title (VIP Remix) [Official Audio]')).toBe('Song Title VIP Remix');
  });
  it('splits YouTube "Artist - Title" and SoundCloud uploader artist', () => {
    expect(parseImportedSong('Daft Punk - One More Time (Official Video)', 'youtube')).toEqual({ artist: 'Daft Punk', title: 'One More Time' });
    expect(parseImportedSong('Flickermood', 'soundcloud', { artist: 'Forss' })).toEqual({ artist: 'Forss', title: 'Flickermood' });
    expect(parseImportedSong('One More Time', 'youtube', { channel: 'Daft Punk - Topic' })).toEqual({ artist: 'Daft Punk', title: 'One More Time' });
  });
  it('builds a Google search link', () => {
    expect(bpmSearchUrl('Daft Punk', 'One More Time')).toBe('https://www.google.com/search?q=Daft%20Punk%20One%20More%20Time%20bpm');
  });
  it('duration check uses 7 percent', () => {
    expect(durationOk(200, 210)).toBe(true);
    expect(durationOk(200, 220)).toBe(false);
    expect(durationOk(undefined, 220)).toBe(true);
  });
});

describe('ReccoBeats provider (mocked transport)', () => {
  const track = (id: string, title: string, artist: string, durMs: number, isrc?: string) => ({ id, trackTitle: title, artists: [{ name: artist }], durationMs: durMs, isrc });

  it('uses ISRC first for SoundCloud', async () => {
    const urls: string[] = [];
    const p = new ReccoBeatsProvider({
      fetchJson: async (u) => {
        urls.push(u);
        return { content: [{ id: 'a', tempo: 148.0 }, { id: 'b', tempo: 148.1 }] };
      },
    });
    const r = await p.lookup({ source: 'soundcloud', rawTitle: 'Flickermood', artist: 'Forss', title: 'Flickermood', isrc: 'DEP960300042' });
    expect(r).toMatchObject({ status: 'found', route: 'isrc' });
    if (r.status === 'found') expect(r.candidate.bpm).toBe(148);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('audio-features?ids=DEP960300042');
  });

  it('does not use ISRC for YouTube', async () => {
    const urls: string[] = [];
    const p = new ReccoBeatsProvider({
      fetchJson: async (u) => {
        urls.push(u);
        if (u.includes('/track/search')) return { content: [track('1', 'Africa', 'Toto', 295000)], totalPages: 1 };
        return { content: [{ id: '1', tempo: 92.5 }] };
      },
    });
    const r = await p.lookup({ source: 'youtube', rawTitle: 'Toto - Africa', artist: 'Toto', title: 'Africa', isrc: 'USSM19801941' });
    expect(r).toMatchObject({ status: 'found', route: 'title-search' });
    expect(urls.some((u) => u.includes('USSM19801941'))).toBe(false);
  });

  it('ranks exact titles across all pages and filters by artist', async () => {
    const p = new ReccoBeatsProvider({
      fetchJson: async (u) => {
        if (u.includes('/track/search')) {
          if (u.includes('page=0')) return { content: [track('r', 'Golden - David Guetta REM/X', 'HUNTR/X', 194000), track('x', 'Golden', 'Someone Else', 194000)], totalPages: 2 };
          return { content: [track('g', 'Golden', 'HUNTR/X', 194000)], totalPages: 2 };
        }
        if (u.includes('ids=g')) return { content: [{ id: 'g', tempo: 120 }] };
        return { content: [{ id: 'other', tempo: 99 }] };
      },
    });
    const r = await p.lookup({ source: 'youtube', rawTitle: 'Golden', artist: 'HUNTR/X', title: 'Golden', durationSec: 194 });
    expect(r).toMatchObject({ status: 'found', route: 'title-search' });
    if (r.status === 'found') {
      expect(r.candidate.title).toBe('Golden');
      expect(r.candidate.bpm).toBe(120);
    }
  });

  it('rejects candidates whose duration differs by more than 7 percent', async () => {
    const p = new ReccoBeatsProvider({
      fetchJson: async (u) => {
        if (u.includes('/track/search')) return { content: [track('1', 'Africa', 'Toto', 120000)], totalPages: 1 };
        if (u.includes('/artist/search')) return { content: [] };
        return { content: [{ id: '1', tempo: 92 }] };
      },
    });
    const r = await p.lookup({ source: 'youtube', rawTitle: 'Africa', artist: 'Toto', title: 'Africa', durationSec: 295 });
    expect(r).toMatchObject({ status: 'no-match' });
  });

  it('falls back to the artist route when title search misses', async () => {
    const p = new ReccoBeatsProvider({
      fetchJson: async (u) => {
        if (u.includes('/track/search')) return { content: [track('c', 'One More Time', 'Caskets', 242000)], totalPages: 1 };
        if (u.includes('/artist/search')) return { content: [{ id: 'dp', name: 'Daft Punk' }] };
        if (u.includes('/artist/dp/track')) return { content: [track('o', 'Aerodynamic', 'Daft Punk', 212000), track('m', 'One More Time', 'Daft Punk', 320000)], totalPages: 1 };
        if (u.includes('ids=m')) return { content: [{ id: 'm', tempo: 122.7 }] };
        return { content: [] };
      },
    });
    const r = await p.lookup({ source: 'youtube', rawTitle: 'Daft Punk - One More Time', artist: 'Daft Punk', title: 'One More Time' });
    expect(r).toMatchObject({ status: 'found', route: 'artist-route' });
    if (r.status === 'found') expect(r.candidate.bpm).toBe(122.7);
  });

  it('reports no-results and transport errors', async () => {
    const none = new ReccoBeatsProvider({ fetchJson: async () => ({ content: [], totalPages: 0 }) });
    expect(await none.lookup({ source: 'youtube', rawTitle: 'zzq', artist: '', title: 'zzq' })).toMatchObject({ status: 'no-match', reason: 'no-results' });
    const bad = new ReccoBeatsProvider({ fetchJson: async () => { throw new Error('Lookup timed out'); } });
    expect(await bad.lookup({ source: 'youtube', rawTitle: 'Africa', artist: 'Toto', title: 'Africa' })).toMatchObject({ status: 'error' });
  });
});

describe('wiring safety', () => {
  it('routes confirmed values through the existing applyBpm', () => {
    expect(readFileSync('src/main.ts').toString('utf8')).toContain('applyBpm: (next) => {\n    applyBpm(next, true);');
  });
  it('uses ReccoBeats only, with no Deezer, GetSongBPM, or key', () => {
    const all = ['src/songs/bpm-lookup.ts', 'src/songs/bpm-panel.ts', 'src/main.ts'].map((f) => readFileSync(f).toString('utf8')).join('\n');
    expect(all).toContain('api.reccobeats.com');
    expect(all).not.toMatch(/deezer|getsongbpm|api[_-]?key\s*[:=]/i);
  });
  it('does not bump the service worker cache', () => {
    expect(readFileSync('public/sw.js').toString('utf8')).toContain('fourbeat-shell-v103');
  });
});
