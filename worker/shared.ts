/** What the leaderboards and the players' charts have in common: who is asking, how often, and how to answer. */
import type { ScoreError } from '../src/scores/board.ts';

export interface ScoresEnv {
  SCORES?: D1Database;
  SCORES_LIMIT?: RateLimit;
}
export interface Call {
  db: D1Database;
  path: string;
  query: URLSearchParams;
  /** Null when only reading. */
  body: Record<string, unknown> | null;
  /** Public id of who is writing. Empty when only reading. */
  player: string;
}

const KEY = /^[0-9a-f]{32}$/;
export const ID = /^[0-9a-f]{32}$/;
/** Reading counts 1 and writing counts 6, against 60 a minute for one address. */
const WRITE_COST = 6;
/** Bytes. Past this nothing new is taken, so nobody can fill the database (D1's free plan stops at 500 MB). Taking things off still works. */
const FULL = 400_000_000;
const NEVER_ADDS = ['/scores/name', '/scores/leave', '/charts/remove'];

const STATUS: Record<ScoreError, number> = { off: 503, 'bad-request': 400, 'old-game': 409, 'bad-run': 422, 'slow-down': 429, 'bad-chart': 422, copy: 409, gone: 404 };
export const fail = (error: ScoreError): Response => Response.json({ error }, { status: STATUS[error] });

async function publicId(key: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function answer(request: Request, url: URL, env: ScoresEnv, most: number, handle: (call: Call) => Promise<Response>): Promise<Response> {
  const db = env.SCORES;
  if (!db) return fail('off');
  const writes = request.method === 'POST';
  if (!writes && request.method !== 'GET') return fail('bad-request');
  const address = request.headers.get('CF-Connecting-IP') ?? 'local';
  if (env.SCORES_LIMIT && !(await env.SCORES_LIMIT.limit({ key: address, delta: writes ? WRITE_COST : 1 })).success) return fail('slow-down');
  const call = { db, path: url.pathname, query: url.searchParams };
  if (!writes) return handle({ ...call, body: null, player: '' });

  if (Number(request.headers.get('Content-Length') ?? Infinity) > most) return fail('bad-request');
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail('bad-request');
  }
  if (typeof body?.key !== 'string' || !KEY.test(body.key)) return fail('bad-request');
  if (!NEVER_ADDS.includes(url.pathname) && ((await db.prepare('SELECT 1').run()).meta.size_after ?? 0) > FULL) {
    console.error('database full');
    return fail('off');
  }
  return handle({ ...call, body, player: await publicId(body.key) });
}

/** The caller has checked the origin. `most` is the longest body taken, in bytes. */
export async function serve(request: Request, url: URL, env: ScoresEnv, most: number, handle: (call: Call) => Promise<Response>): Promise<Response> {
  const origin = request.headers.get('Origin');
  let response: Response;
  if (request.method === 'OPTIONS') response = new Response(null, { status: 204, headers: { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
  else {
    try {
      response = await answer(request, url, env, most, handle);
    } catch (error) {
      console.error(url.pathname, (error as Error).message);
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
