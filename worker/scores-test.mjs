// Posts to a running server's leaderboards as several players. Needs `npm run dev` in another terminal, with a fresh database.
// SCORES=http://localhost:8787 (default). It takes its test players off again at the end.
const BASE = process.env.SCORES || 'http://localhost:8787';
const HOME = 'https://philligoss0309-sudo.github.io';
let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  ok ? passed++ : failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(detail));
};
const key = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Off by a different few ms on each note, as a hand is. */
const hits = (log) => (log.match(/[pgom]/g) ?? []).map((_, i) => (i % 9) * 4 - 16).join(',');
const board = process.env.BOARD || 'neon-02:chill:6';
/** 103 notes and 10 holds. These players hold nothing: the holds are taps, as on a phone. */
const TAILS = 10;
const NOTES = 103;
const run = (misses, greats = 0) => {
  const hits = NOTES - misses;
  return Array.from({ length: NOTES }, (_, i) => (i >= hits ? 'm' : i < greats ? 'g' : 'p') + (i < TAILS ? 't' : '')).join('');
};

// Each test player gets an address of its own where the server allows it, so the limit is only met on purpose.
let address = 0;
async function call(path, body, { origin = HOME, from } = {}) {
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: origin, 'CF-Connecting-IP': from ?? `10.9.${address >> 8}.${address++ & 255}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* plain text */
  }
  return { status: response.status, json, headers: response.headers };
}
const read = (me = '') => call(`/scores?board=${board}&me=${me}`);
const post = (k, name, log, more = {}) => call('/scores', { key: k, name, board, dancer: 'neon', log, times: hits(log), ...more });

const before = (await read()).json;
check('a board can be read', Array.isArray(before?.top) && before.you === null, before);

const [ann, ben, cat] = [key(), key(), key()];
const a = await post(ann, 'TURBO MANGO 42', run(5));
check('a run is taken, scored and placed', a.status === 200 && a.json.better && a.json.you.score > 100000 && a.json.you.accuracy === 95.1 && a.json.you.combo === 98, a);
check('the player key is not in the answer', !JSON.stringify(a.json).includes(ann));
check('pages on the game’s site may read the answer', a.headers.get('access-control-allow-origin') === HOME);
const b = await post(ben, 'FUZZY DUCK 07', run(0));
check('a better run goes above', b.json.you.rank === 1 && b.json.you.clear === 'ap' && b.json.total === before.total + 2, b);
const c = await post(cat, 'LUCKY FOX 11', run(0));
check('an equal run goes below the first to get there', c.json.you.rank === 2, c);

let seen = (await read(a.json.id)).json;
check('the board is in order', seen.top.every((r, i) => !i || r.score <= seen.top[i - 1].score) && seen.top[0].name === 'FUZZY DUCK 07', seen.top);
check('a player finds their own place', seen.you?.rank === 3 && seen.you.name === 'TURBO MANGO 42', seen.you);
check('the board gives away no ids', !/[0-9a-f]{32}/.test(JSON.stringify(seen)));

const worse = await post(ann, 'TURBO MANGO 42', run(20));
check('a worse run changes nothing', worse.json.better === false && worse.json.you.score === a.json.you.score, worse);
const improved = await post(ann, 'TURBO MANGO 42', run(1, 3));
check('a better run replaces the old one', improved.json.better && improved.json.you.score > a.json.you.score && improved.json.total === b.json.total + 1, improved);

for (const [name, body, status] of [
  ['a score instead of a log', { log: 'score=9999999', score: 9999999 }, 422],
  ['a log with a note too many', { log: `${run(0)}p` }, 422],
  ['half a song', { log: run(0).slice(0, 80) }, 422],
  ['notes that pay more than they should', { log: run(0).replaceAll('p', 'p5') }, 422],
  ['a perfect log with no times', { times: undefined }, 409],
  ['a perfect log with every hit dead on', { times: Array(NOTES).fill(0).join(',') }, 422],
  ['a run of nothing but misses', { log: run(NOTES) }, 422],
  ['a typed name', { name: 'I AM RUDE' }, 400],
  ['a dancer who does not exist', { dancer: '<b>' }, 400],
  ['a key of the wrong shape', { key: 'x' }, 400],
  ['a log too long to be real', { log: 'S'.repeat(20000) }, 400],
  ['a board of an older chart', { board: 'neon-02:chill:5' }, 409],
  ['a board that does not exist', { board: 'neon-99:chill:6' }, 409],
]) {
  const r = await post(cat, 'LUCKY FOX 11', run(0), body);
  check(`refused: ${name}`, r.status === status, r);
}
check('refused: another site', (await call(`/scores?board=${board}`, null, { origin: 'https://example.com' })).status === 403);
const preflight = await fetch(`${BASE}/scores`, { method: 'OPTIONS', headers: { Origin: HOME, 'Access-Control-Request-Method': 'POST' } });
check('the browser’s question before posting is answered', preflight.status === 204 && preflight.headers.get('access-control-allow-methods')?.includes('POST'));

await call('/scores/name', { key: ann, name: 'SOLAR OTTER 99' });
seen = (await read(a.json.id)).json;
check('a new name shows on the board', seen.you?.name === 'SOLAR OTTER 99', seen.you);

if (!process.env.LIVE) {
  let slowed = 0;
  for (let i = 0; i < 14; i++) if ((await post(key(), 'I AM RUDE', '', {}, {})).status === 429) slowed++;
  let limited = 0;
  for (let i = 0; i < 14; i++) if ((await call('/scores/name', { key: ann, name: 'SOLAR OTTER 99' }, { from: '10.1.1.1' })).status === 429) limited++;
  check('one address can only write so often', limited > 0 && limited < 14 && slowed === 0, { limited, slowed });
}

for (const k of [ann, ben, cat]) await call('/scores/leave', { key: k });
seen = (await read(a.json.id)).json;
check('leaving takes every score off', seen.total === before.total && seen.you === null, seen);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
