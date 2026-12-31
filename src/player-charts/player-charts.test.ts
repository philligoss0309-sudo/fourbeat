import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeChart, encodeChart, type DrawnNote, type SharedChart } from '../own/chart';
import { TRACK_LIST } from '../songs/tracks';
import { carryPlayer, Scores } from '../scores/client';
import { cleanChart, isSong, MIN_NOTES, readPosted } from './board';
import { PlayerCharts } from './client';
import { ago } from './view';

const taps = (n: number): DrawnNote[] => Array.from({ length: n }, (_, i): DrawnNote => [i * 24, i % 4]);
const chart = (more: Partial<SharedChart> = {}): SharedChart => ({ title: 'rude words', artist: 'me', bpm: 120, offset: 0.5, duration: 100, base: 'neon-01', charts: { hard: taps(40) }, ...more });
const store = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
afterEach(() => vi.unstubAllGlobals());

describe('a chart ready to post', () => {
  it('takes every typed word out, and keeps the notes', () => {
    const charts = { hard: [...taps(30), [800, 0, 48], [900, 1, 'up'], [1000, 0, { to: 3, step: 6 }]] as DrawnNote[] };
    const clean = readPosted(encodeChart(chart({ charts })))!;
    const back = decodeChart(clean.code)!;
    expect([back.title, back.artist]).toEqual(['', '']);
    expect(back.charts).toEqual(charts);
    expect(clean).toMatchObject({ track: 'neon-01', notes: [0, 0, 36, 0] });
  });

  it('is only for songs of the game, with enough notes on every level, inside the song', () => {
    for (const id of TRACK_LIST) expect(isSong(id)).toBe(true);
    expect(cleanChart(chart({ base: undefined }))).toBeNull();
    expect(cleanChart(chart({ base: 'constructor' }))).toBeNull();
    expect(cleanChart(chart({ charts: {} }))).toBeNull();
    expect(cleanChart(chart({ charts: { hard: taps(40), chill: taps(MIN_NOTES - 1) } }))).toBeNull();
    expect(cleanChart(chart({ charts: { hard: [...taps(40), [24 * 5000, 0]] } }))).toBeNull();
    expect(readPosted('nonsense')).toBeNull();
    expect(readPosted({ length: 3 })).toBeNull();
  });
});

describe('posting', () => {
  it('uses the player from the leaderboards without joining them, and a backup carries the author', async () => {
    const saves = store();
    const net = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ player: 'a'.repeat(32), replaced: false }));
    vi.stubGlobal('fetch', net);
    const player = new Scores('wss://x.dev', saves);
    await new PlayerCharts('wss://x.dev/', player).post(chart());
    expect(net.mock.calls[0]![0]).toBe('https://x.dev/charts');
    const sent = JSON.parse(String(net.mock.calls[0]![1]!.body)) as { name: string; key: string; code: string };
    expect(sent).toMatchObject({ name: player.name, key: player.key });
    expect(atob(sent.code.slice(1).replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('rude');
    expect(player.joined).toBe(false);
    expect(new Scores('ws://x', saves).id).toBe('a'.repeat(32));
    expect(carryPlayer(store(), saves)).toMatchObject({ name: player.name, author: true, joined: false });
  });

  it('says so when this version can’t read a chart', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: '9abc', at: 1 })));
    await expect(new PlayerCharts('ws://x', new Scores('ws://x', store())).notes('abc')).rejects.toMatchObject({ why: 'old-game' });
  });
});

it('leaves out rows whose ids or numbers are something else', async () => {
  const good = { id: 'abc123def456', track: 'neon-01', name: 'TURBO MANGO 42', notes: [0, 0, 40, 0], likes: 1, at: 1, liked: false, mine: false, hidden: false };
  const charts = [good, { ...good, id: '"><img src=x>' }, { ...good, likes: '<b>' }, { ...good, notes: ['<b>'] }];
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ charts, more: false })));
  expect((await new PlayerCharts('ws://x', new Scores('ws://x', store())).list('', 'new', 0)).charts).toEqual([good]);
});

it('says how long ago a chart was posted', () => {
  const now = Date.UTC(2026, 11, 31);
  expect([0, 1, 3].map((d) => ago(now - d * 86_400_000, now))).toEqual(['today', 'yesterday', '3 days ago']);
});
