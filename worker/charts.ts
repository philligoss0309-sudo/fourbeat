/**
 * Charts made by players, kept in D1 beside the leaderboards. The server reads every note and writes the chart out again
 * itself, without its title, so all a stranger can put here is notes for one of the game's songs.
 */
import { CODE_MAX, isSong, PAGE, readPosted, REPORTS_TO_HIDE, type ChartList, type ChartNotes, type ChartPosted, type ChartRow } from '../src/player-charts/board.ts';
import { isName } from '../src/scores/names.ts';
import { fail, ID, type Call } from './shared.ts';

/** A key costs nothing to make, so only reports from players with a run on a leaderboard help to hide a chart for everyone. */
const REPORTS = "SELECT COUNT(*) FROM chart_votes v WHERE v.chart = ?1 AND v.kind = 'report' AND EXISTS (SELECT 1 FROM scores s WHERE s.player = v.player)";
const CHART_ID = /^[0-9a-z]{12}$/;
const newId = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => (b % 36).toString(36)).join('');

/** What everyone may see. */
const SHOWN = "c.state IN ('new', 'ok') AND p.hidden = 0";

async function list(db: D1Database, query: URLSearchParams): Promise<Response> {
  const track = query.get('track') ?? '';
  const from = Number(query.get('from') ?? 0);
  if ((track && !isSong(track)) || !Number.isInteger(from) || from < 0 || from > 5000) return fail('bad-request');
  const me = ID.test(query.get('me') ?? '') ? query.get('me') : '';
  const order = query.get('sort') === 'top' ? 'c.likes DESC, c.at DESC' : 'c.at DESC';
  const { results } = await db.prepare(
    `SELECT c.id, c.track, p.name, c.notes, c.likes, c.at, c.state, c.player = ?1 AS mine,
      EXISTS (SELECT 1 FROM chart_votes v WHERE v.chart = c.id AND v.player = ?1 AND v.kind = 'like') AS liked
     FROM charts c JOIN players p ON p.id = c.player
     WHERE (?2 = '' OR c.track = ?2) AND ((${SHOWN}) OR (c.player = ?1 AND c.state = 'hidden'))
       AND NOT EXISTS (SELECT 1 FROM chart_votes v WHERE v.chart = c.id AND v.player = ?1 AND v.kind = 'report')
     ORDER BY ${order}, c.id LIMIT ${PAGE + 1} OFFSET ?3`,
  ).bind(me, track, from).all<Omit<ChartRow, 'notes' | 'mine' | 'liked' | 'hidden'> & { notes: string; mine: number; liked: number; state: string }>();
  const charts = results.slice(0, PAGE).map(({ state, notes, mine, liked, ...row }): ChartRow =>
    ({ ...row, notes: JSON.parse(notes) as number[], mine: mine === 1, liked: liked === 1, hidden: state === 'hidden' }));
  return Response.json({ charts, more: results.length > PAGE } satisfies ChartList);
}

async function notes(db: D1Database, id: string): Promise<Response> {
  const row = await db.prepare(`SELECT c.code, c.at FROM charts c JOIN players p ON p.id = c.player WHERE c.id = ?1 AND ${SHOWN}`).bind(id).first<ChartNotes>();
  return row ? Response.json(row) : fail('gone');
}

async function post(db: D1Database, player: string, body: Record<string, unknown>): Promise<Response> {
  if (!isName(body.name)) return fail('bad-request');
  const chart = readPosted(body.code);
  if (!chart) return fail('bad-chart');
  const twin = await db.prepare('SELECT player FROM charts WHERE code = ?1').bind(chart.code).first<{ player: string }>();
  if (twin && twin.player !== player) return fail('copy');
  const before = await db.prepare('SELECT id, code, state FROM charts WHERE track = ?1 AND player = ?2').bind(chart.track, player).first<{ id: string; code: string; state: string }>();
  const answer = Response.json({ player, replaced: before !== null && before.state !== 'pulled' } satisfies ChartPosted);
  if (before?.code === chart.code && before.state !== 'pulled') return answer;
  const id = before?.id ?? newId();
  await db.batch([
    db.prepare('INSERT INTO players (id, name, created) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET name = excluded.name').bind(player, body.name, Date.now()),
    // Reports the owner has dealt with don't count against the new notes. All others do.
    db.prepare("DELETE FROM chart_votes WHERE chart = ?1 AND kind = 'report' AND (SELECT state FROM charts WHERE id = ?1) = 'ok'").bind(id),
    db.prepare(
      `INSERT INTO charts (id, track, player, code, notes, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (track, player) DO UPDATE SET code = excluded.code, notes = excluded.notes, at = excluded.at,
         state = CASE charts.state WHEN 'ok' THEN 'new' WHEN 'pulled' THEN 'hidden' ELSE charts.state END`,
    ).bind(id, chart.track, player, chart.code, JSON.stringify(chart.notes), Date.now()),
  ]);
  return answer;
}

async function vote(db: D1Database, player: string, id: string, kind: 'like' | 'report', on: boolean): Promise<Response> {
  const row = await db.prepare(`SELECT c.player FROM charts c JOIN players p ON p.id = c.player WHERE c.id = ?1 AND ${SHOWN}`).bind(id).first<{ player: string }>();
  if (!row) return fail('gone');
  if (row.player === player) return fail('bad-request');
  const [, , after] = await db.batch([
    on
      ? db.prepare('INSERT OR IGNORE INTO chart_votes (chart, player, kind) VALUES (?1, ?2, ?3)').bind(id, player, kind)
      : db.prepare('DELETE FROM chart_votes WHERE chart = ?1 AND player = ?2 AND kind = ?3').bind(id, player, kind),
    db.prepare(
      `UPDATE charts SET likes = (SELECT COUNT(*) FROM chart_votes WHERE chart = ?1 AND kind = 'like'),
         state = CASE WHEN state = 'new' AND (${REPORTS}) >= ${REPORTS_TO_HIDE} THEN 'hidden' ELSE state END
       WHERE id = ?1`,
    ).bind(id),
    db.prepare('SELECT likes FROM charts WHERE id = ?1').bind(id),
  ]);
  return Response.json({ player, likes: (after!.results[0] as { likes: number } | undefined)?.likes ?? 0 });
}

/** Everything under /charts. */
export async function answerCharts({ db, path, query, body, player }: Call): Promise<Response> {
  if (!body) {
    if (path === '/charts') return list(db, query);
    const id = query.get('id') ?? '';
    return path === '/charts/notes' && CHART_ID.test(id) ? notes(db, id) : fail('bad-request');
  }
  if (path === '/charts') return post(db, player, body);
  const { id } = body;
  if (typeof id !== 'string' || !CHART_ID.test(id)) return fail('bad-request');
  switch (path) {
    case '/charts/like':
      return vote(db, player, id, 'like', body.on === true);
    case '/charts/report':
      return vote(db, player, id, 'report', true);
    case '/charts/remove':
      await db.batch([
        db.prepare("UPDATE charts SET state = 'pulled' WHERE id = ?1 AND player = ?2 AND state = 'hidden'").bind(id, player),
        db.prepare("DELETE FROM charts WHERE id = ?1 AND player = ?2 AND state IN ('new', 'ok')").bind(id, player),
      ]);
      return Response.json({});
    default:
      return fail('bad-request');
  }
}
export const CHART_BODY = CODE_MAX + 2000;
