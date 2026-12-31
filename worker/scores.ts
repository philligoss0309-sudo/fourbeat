/**
 * Leaderboards, kept in D1. A game sends the log of a run, never a score: the server works the score out itself and
 * checks that the log is a whole run of that chart. That stops made-up numbers. It can't stop a program that plays the
 * song, so an owner can also hide a player (`players.hidden`).
 */
import { accuracyOf, liveClearStatus } from '../src/rules/grade.ts';
import { LOG_MAX, TOP, shapesOf, type Board, type BoardRow, type Placed, type Posted, type ScoreError } from '../src/scores/board.ts';
import { scoreOf } from '../src/scores/log.ts';
import { isName } from '../src/scores/names.ts';

export interface ScoresEnv {
  SCORES?: D1Database;
  SCORES_LIMIT?: RateLimit;
}

const KEY = /^[0-9a-f]{32}$/;
/** Any plain word, so a new dancer needs no server update. Games draw the ones they know. */
const DANCER = /^[a-z]{2,12}$/;
const ID = /^[0-9a-f]{32}$/;
/** Reading a board counts 1 and writing counts 6, against 60 a minute for one address. */
const WRITE_COST = 6;

const STATUS: Record<ScoreError, number> = { off: 503, 'bad-request': 400, 'old-game': 409, 'bad-run': 422, 'slow-down': 429 };
const fail = (error: ScoreError): Response => Response.json({ error }, { status: STATUS[error] });

/** Better first: score, then accuracy, then combo, then whoever got there first. */
const ORDER = 's.score DESC, s.accuracy DESC, s.combo DESC, s.at';
const ON_BOARD = 'FROM scores s JOIN players p ON p.id = s.player WHERE s.board = ?1 AND p.hidden = 0';

async function publicId(key: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function place(db: D1Database, board: string, id: string): Promise<{ you: Placed | null; total: number }> {
  const [mine, total] = await db.batch([
    db.prepare(
      `SELECT p.name, m.dancer, m.score, m.accuracy, m.combo, m.clear,
        (SELECT COUNT(*) + 1 ${ON_BOARD} AND (s.score, s.accuracy, s.combo, -s.at) > (m.score, m.accuracy, m.combo, -m.at)) AS rank
       FROM scores m JOIN players p ON p.id = m.player
       WHERE m.board = ?1 AND m.player = ?2 AND p.hidden = 0`,
    ).bind(board, id),
    db.prepare(`SELECT COUNT(*) AS n ${ON_BOARD}`).bind(board),
  ]);
  return { you: (mine!.results[0] as Placed | undefined) ?? null, total: (total!.results[0] as { n: number }).n };
}

async function read(db: D1Database, board: string, me: string): Promise<Board> {
  const [top, placed] = await Promise.all([
    db.prepare(`SELECT p.name, s.dancer, s.score, s.accuracy, s.combo, s.clear ${ON_BOARD} ORDER BY ${ORDER} LIMIT ${TOP}`).bind(board).all<BoardRow>(),
    place(db, board, me),
  ]);
  return { top: top.results, ...placed };
}

async function post(db: D1Database, id: string, body: Record<string, unknown>): Promise<Response> {
  const { name, board, dancer, log } = body;
  if (!isName(name) || typeof board !== 'string' || typeof log !== 'string' || typeof dancer !== 'string' || !DANCER.test(dancer)) return fail('bad-request');
  const shapes = shapesOf(board);
  if (!shapes) return fail('old-game');
  const run = scoreOf(log, shapes);
  if (!run || run.score <= 0) return fail('bad-run');
  const now = Date.now();
  const [, saved] = await db.batch([
    db.prepare('INSERT INTO players (id, name, created) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET name = excluded.name').bind(id, name, now),
    db.prepare(
      `INSERT INTO scores (board, player, score, accuracy, combo, clear, dancer, at, log) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (board, player) DO UPDATE SET score = excluded.score, accuracy = excluded.accuracy, combo = excluded.combo,
         clear = excluded.clear, dancer = excluded.dancer, at = excluded.at, log = excluded.log
       WHERE (excluded.score, excluded.accuracy, excluded.combo) > (scores.score, scores.accuracy, scores.combo)`,
    ).bind(board, id, run.score, Math.round(accuracyOf(run) * 10) / 10, run.maxCombo, liveClearStatus(run), dancer, now, log),
  ]);
  return Response.json({ id, better: saved!.meta.changes > 0, ...(await place(db, board, id)) } satisfies Posted);
}

async function answer(request: Request, url: URL, env: ScoresEnv): Promise<Response> {
  const db = env.SCORES;
  if (!db) return fail('off');
  const writes = request.method === 'POST';
  if (!writes && request.method !== 'GET') return fail('bad-request');
  const address = request.headers.get('CF-Connecting-IP') ?? 'local';
  if (env.SCORES_LIMIT && !(await env.SCORES_LIMIT.limit({ key: address, delta: writes ? WRITE_COST : 1 })).success) return fail('slow-down');

  if (!writes) {
    if (url.pathname !== '/scores') return fail('bad-request');
    const board = url.searchParams.get('board') ?? '';
    const me = url.searchParams.get('me') ?? '';
    if (!shapesOf(board)) return fail('old-game');
    return Response.json(await read(db, board, ID.test(me) ? me : ''));
  }

  if (Number(request.headers.get('Content-Length') ?? Infinity) > LOG_MAX + 1000) return fail('bad-request');
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail('bad-request');
  }
  if (typeof body?.key !== 'string' || !KEY.test(body.key)) return fail('bad-request');
  const id = await publicId(body.key);
  switch (url.pathname) {
    case '/scores':
      return post(db, id, body);
    case '/scores/name':
      if (!isName(body.name)) return fail('bad-request');
      await db.prepare('UPDATE players SET name = ?2 WHERE id = ?1').bind(id, body.name).run();
      return Response.json({});
    case '/scores/leave':
      // A hidden player keeps their row, so leaving is not a way back on.
      await db.batch([
        db.prepare('DELETE FROM scores WHERE player = ?1').bind(id),
        db.prepare('DELETE FROM players WHERE id = ?1 AND hidden = 0').bind(id),
      ]);
      return Response.json({});
    default:
      return fail('bad-request');
  }
}

/** Everything under /scores. The caller has checked the origin. */
export async function handleScores(request: Request, url: URL, env: ScoresEnv): Promise<Response> {
  const origin = request.headers.get('Origin');
  let response: Response;
  if (request.method === 'OPTIONS') response = new Response(null, { status: 204, headers: { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
  else {
    try {
      response = await answer(request, url, env);
    } catch (error) {
      console.error('scores', (error as Error).message);
      response = fail('off');
    }
  }
  response.headers.set('Cache-Control', 'no-store');
  if (origin) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Vary', 'Origin');
  }
  return response;
}
