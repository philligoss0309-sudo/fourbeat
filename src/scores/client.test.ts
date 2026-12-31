import { afterEach, describe, expect, it, vi } from 'vitest';
import { boardKey, type Posted } from './board';
import { carryPlayer, Scores, type FinishedRun } from './client';

const store = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
const run = (score: number, board = boardKey('neon-01', 'hard')): FinishedRun => ({ board, dancer: 'neon', score, log: `log${score}` });
const posted: Posted = { id: 'a'.repeat(32), better: true, total: 1, you: null };
const sent = (mock: ReturnType<typeof vi.fn>): string[] => mock.mock.calls.filter(([, init]) => init?.body).map(([, init]) => JSON.parse(init.body).log as string);

afterEach(() => vi.unstubAllGlobals());

describe('posting scores', () => {
  it('sends nothing until the player joins', async () => {
    const net = vi.fn(async () => Response.json({ top: [], total: 0, you: null }));
    vi.stubGlobal('fetch', net);
    const scores = new Scores('wss://x.dev', store());
    await scores.board(boardKey('neon-01', 'hard'));
    expect(scores.joined).toBe(false);
    expect(net.mock.calls).toHaveLength(1);
    expect(String((net.mock.calls[0] as unknown[])[0])).toMatch(/^https:\/\/x\.dev\/scores\?board=/);
  });

  it('keeps the best run without a connection, across a reload, and sends it later', async () => {
    const saves = store();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const first = new Scores('ws://x', saves);
    await expect(first.post(run(500))).rejects.toMatchObject({ why: 'offline' });
    await expect(first.post(run(300))).rejects.toMatchObject({ why: 'offline' });
    const net = vi.fn(async (_url: string, init?: RequestInit) => Response.json(init?.body ? posted : { top: [], total: 0, you: null }));
    vi.stubGlobal('fetch', net);
    const second = new Scores('ws://x', saves);
    expect(second.name).toBe(first.name);
    await second.board(boardKey('neon-01', 'hard'));
    await second.board(boardKey('neon-01', 'hard'));
    expect(sent(net)).toEqual(['log500']);
  });

  it('moves to another device in a backup, without replacing a player there', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(posted)));
    const [old, fresh, used] = [store(), store(), store()];
    const player = new Scores('ws://x', old);
    expect(carryPlayer(fresh, old)).toBeNull(); // never posted, so there is nobody to move
    await player.post(run(1));
    await new Scores('ws://x', used).post(run(2));
    expect(carryPlayer(fresh, old)).toMatchObject({ name: player.name, joined: true });
    expect(carryPlayer(used, old)).toBeNull();
  });

  it('drops a run the server refuses, and treats an older server as switched off', async () => {
    const net = vi.fn(async () => Response.json({ error: 'bad-run' }, { status: 422 }));
    vi.stubGlobal('fetch', net);
    const scores = new Scores('ws://x', store());
    await expect(scores.post(run(1))).rejects.toMatchObject({ why: 'bad-run' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not found', { status: 404 })));
    await expect(scores.board(boardKey('neon-01', 'hard'))).rejects.toMatchObject({ why: 'off' });
    expect(sent(net)).toEqual(['log1']);
  });
});
