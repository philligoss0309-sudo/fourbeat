/**
 * Leaderboards, kept in D1. A game sends the log of a run, never a score: the server works the score out itself and
 * checks that the log is a whole run of that chart, with hit times a hand could make. That stops made-up numbers and lazy
 * fakes. It can't stop a program that makes up good times or plays the song, so an owner can also hide a player (`players.hidden`).
 */
import { accuracyOf, liveClearStatus } from '../src/rules/grade.ts';
import { LOG_MAX, TIMES_MAX, TOP, shapesOf, type Board, type BoardRow, type Placed, type Posted } from '../src/scores/board.ts';
import { playedByHand, scoreOf } from '../src/scores/log.ts';
import { isName } from '../src/scores/names.ts';
import { fail, ID, type Call } from './shared.ts';

/** Any plain word, so a new dancer needs no server update. Games draw the ones they know. */
const DANCER = /^[a-z]{2,12}$/;
/** Better first: score, then accuracy, then combo, then whoever got there first. */
const ORDER = 's.score DESC, s.accuracy DESC, s.combo DESC, s.at';
const ON_BOARD = 'FROM scores s JOIN players p ON p.id = s.player WHERE s.board = ?1 AND p.hidden = 0';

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
  const { name, board, dancer, log, times } = body;
  if (!isName(name) || typeof board !== 'string' || typeof log !== 'string' || typeof dancer !== 'string' || !DANCER.test(dancer)) return fail('bad-request');
  const shapes = shapesOf(board);
  if (!shapes) return fail('old-game');
  if (times === undefined) return fail('old-game');
  const run = scoreOf(log, shapes);
  if (!run || run.score <= 0 || typeof times !== 'string' || times.length > TIMES_MAX || !playedByHand(log, times)) return fail('bad-run');
  const now = Date.now();
  const [, saved] = await db.batch([
    db.prepare('INSERT INTO players (id, name, created) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET name = excluded.name').bind(id, name, now),
    db.prepare(
      `INSERT INTO scores (board, player, score, accuracy, combo, clear, dancer, at, log) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (board, player) DO UPDATE SET score = excluded.score, accuracy = excluded.accuracy, combo = excluded.combo,
         clear = excluded.clear, dancer = excluded.dancer, at = excluded.at, log = excluded.log
       WHERE (excluded.score, excluded.accuracy, excluded.combo) > (scores.score, scores.accuracy, scores.combo)`,
    ).bind(board, id, run.score, Math.round(accuracyOf(run) * 10) / 10, run.maxCombo, liveClearStatus(run), dancer, now, `${log} ${times}`),
  ]);
  return Response.json({ id, better: saved!.meta.changes > 0, ...(await place(db, board, id)) } satisfies Posted);
}

/** Everything under /scores. */
export async function answerScores({ db, path, query, body, player: id }: Call): Promise<Response> {
  if (!body) {
    if (path !== '/scores') return fail('bad-request');
    const board = query.get('board') ?? '';
    const me = query.get('me') ?? '';
    if (!shapesOf(board)) return fail('old-game');
    return Response.json(await read(db, board, ID.test(me) ? me : ''));
  }
  switch (path) {
    case '/scores':
      return post(db, id, body);
    case '/scores/name':
      if (!isName(body.name)) return fail('bad-request');
      await db.prepare('UPDATE players SET name = ?2 WHERE id = ?1').bind(id, body.name).run();
      return Response.json({});
    case '/scores/leave':
      // A hidden player keeps their row, so leaving is not a way back on. So does one with charts up, which need their name.
      await db.batch([
        db.prepare('DELETE FROM scores WHERE player = ?1').bind(id),
        db.prepare('DELETE FROM players WHERE id = ?1 AND hidden = 0 AND NOT EXISTS (SELECT 1 FROM charts WHERE player = ?1)').bind(id),
      ]);
      return Response.json({});
    default:
      return fail('bad-request');
  }
}
export const SCORE_BODY = LOG_MAX + TIMES_MAX + 1000;
