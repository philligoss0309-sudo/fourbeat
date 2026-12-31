// Posts, likes and reports charts on a running server as several players. Needs `npm run dev` in another terminal.
// SCORES=http://localhost:8787 (default). It takes its own charts off again, but one stays hidden: use a fresh local database.
const BASE = process.env.SCORES || 'http://localhost:8787';
const HOME = 'https://philligoss0309-sudo.github.io';
let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  ok ? passed++ : failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(detail));
};
const key = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** The plain link format: a length and a JSON head, then for each level a count and (gap * 4 + lane) for each note. */
let nudge = 0;
function code({ base = 'neon-01', title = '', levels = [0, 0, 40], gap = 24 } = {}) {
  const bytes = [];
  const num = (v) => { for (; v > 127; v = Math.floor(v / 128)) bytes.push((v & 127) | 128); bytes.push(v); };
  const head = new TextEncoder().encode(JSON.stringify([title, title, 120, 0.5, 100, base]));
  num(head.length);
  bytes.push(...head);
  nudge += 1; // no two charts of a test run have the same notes
  for (const n of levels) {
    num(n);
    for (let i = 0; i < n; i++) num((i ? gap : nudge) * 4 + (i % 4));
  }
  return `1${Buffer.from(bytes).toString('base64url')}`;
}

let address = 0;
async function call(path, body, { origin = HOME } = {}) {
  const response = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: origin, 'CF-Connecting-IP': `10.8.${address >> 8}.${address++ & 255}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* plain text */ }
  return { status: response.status, json, headers: response.headers };
}
const list = (q = '') => call(`/charts?${q}`);
const post = (k, name, chart) => call('/charts', { key: k, name, code: chart });
const find = (answer, name) => answer.json.charts.find((c) => c.name === name);

const [ann, ben, cat, dan, eve] = [key(), key(), key(), key(), key()];
const first = code({ title: 'RUDE WORDS' });
const a = await post(ann, 'TURBO MANGO 42', first);
check('a chart is taken', a.status === 200 && a.json.replaced === false && /^[0-9a-f]{32}$/.test(a.json.player), a);
await post(ben, 'FUZZY DUCK 07', code({ levels: [30, 0, 50] }));
await post(ben, 'FUZZY DUCK 07', code({ base: 'neon-02' }));
let seen = await list(`me=${a.json.player}`);
const mine = find(seen, 'TURBO MANGO 42');
const his = find(await list('track=neon-01'), 'FUZZY DUCK 07');
check('it is on the list, marked as mine', mine?.mine && !mine.hidden && mine.likes === 0 && JSON.stringify(mine.notes) === '[0,0,40,0]', mine);
check('newest first', seen.json.charts[0].name === 'FUZZY DUCK 07' && seen.json.charts[0].track === 'neon-02', seen.json);
check('levels are counted', JSON.stringify(his.notes) === '[30,0,50,0]' && !his.mine, his);
check('one song only', (await list('track=neon-02')).json.charts.every((c) => c.track === 'neon-02'));
check('the list gives away no player ids', !/[0-9a-f]{32}/.test(JSON.stringify(seen.json)));
check('pages on the game’s site may read it', seen.headers.get('access-control-allow-origin') === HOME);
const got = await call(`/charts/notes?id=${mine.id}`);
check('its notes come back without the typed title', got.status === 200 && !Buffer.from(got.json.code.slice(1), 'base64url').toString('latin1').includes('RUDE'), got);
check('no other chart text gets in', Buffer.from(got.json.code.slice(1), 'base64url').toString('latin1').includes('["","",120,0.5,100,"neon-01"]'));

check('refused: the same notes from someone else', (await post(cat, 'LUCKY FOX 11', first)).json.error === 'copy');
for (const [name, body, status] of [
  ['a level with too few notes', { code: code({ levels: [0, 0, 5] }) }, 422],
  ['no levels at all', { code: code({ levels: [0, 0, 0] }) }, 422],
  ['a song that is not in the game', { code: code({ base: 'neon-99' }) }, 422],
  ['a player’s own song', { code: code({ base: '' }) }, 422],
  ['notes far past the end', { code: code({ gap: 9000 }) }, 422],
  ['nonsense', { code: '2???' }, 422],
  ['no notes', {}, 422],
  ['a typed name', { code: code(), name: 'I AM RUDE' }, 400],
  ['a key of the wrong shape', { code: code(), key: 'x' }, 400],
  ['far too much', { code: 'A'.repeat(90000) }, 400],
]) {
  const r = await call('/charts', { key: cat, name: 'LUCKY FOX 11', ...body });
  check(`refused: ${name}`, r.status === status, r);
}
check('refused: another site', (await call('/charts', null, { origin: 'https://example.com' })).status === 403);
check('refused: an odd page', (await list('from=-1')).status === 400);

const like = (k, id, on = true) => call('/charts/like', { key: k, id, on });
await like(cat, mine.id);
const twice = await like(cat, mine.id);
check('a like counts once', twice.json.likes === 1, twice);
await like(dan, mine.id);
check('most liked first', (await list('sort=top')).json.charts[0].id === mine.id);
check('a like shows to who gave it', find(await list(`me=${twice.json.player}`), 'TURBO MANGO 42').liked === true);
check('a like can be taken back', (await like(dan, mine.id, false)).json.likes === 1);
check('nobody likes their own', (await like(ann, mine.id)).status === 400);

const next = await post(ann, 'SOLAR OTTER 99', code({ levels: [0, 25, 40] }));
const again = find(await list(), 'SOLAR OTTER 99');
check('posting again replaces the notes and keeps the likes', next.json.replaced && again.id === mine.id && again.likes === 1 && again.at > mine.at && again.notes[1] === 25, again);

// Reports count once their player has a run on a leaderboard: all perfect on 103 notes, with the times of a hand.
const play = (k, name) => call('/scores', { key: k, name, board: 'neon-02:chill:6', dancer: 'neon', log: Array.from({ length: 103 }, (_, i) => (i < 10 ? 'pt' : 'p')).join(''), times: Array.from({ length: 103 }, (_, i) => (i % 9) * 4 - 16).join(',') });
const report = (k) => call('/charts/report', { key: k, id: mine.id });
for (const k of [key(), key(), key()]) await report(k);
check('reports from players with no run hide nothing', Boolean(find(await list(), 'SOLAR OTTER 99')));
for (const [k, name] of [[ben, 'FUZZY DUCK 07'], [cat, 'LUCKY FOX 11'], [dan, 'COSMIC OTTER 12']]) check('a reporter posts a run', (await play(k, name)).status === 200);
const r1 = await report(ben);
check('a reported chart is gone for who reported it', !find(await list(`me=${r1.json.player}`), 'SOLAR OTTER 99'));
await report(ben);
await report(cat);
check('reports count once for each player, and two are not enough', Boolean(find(await list(), 'SOLAR OTTER 99')));
await report(dan);
check('three hide it', !find(await list(), 'SOLAR OTTER 99') && (await call(`/charts/notes?id=${mine.id}`)).status === 404);
check('its maker still sees it, marked', find(await list(`me=${a.json.player}`), 'SOLAR OTTER 99')?.hidden === true);
await post(ann, 'SOLAR OTTER 99', code());
check('posting again does not bring it back', !find(await list(), 'SOLAR OTTER 99'));
await call('/charts/remove', { key: ann, id: mine.id });
check('its maker can take it off', !find(await list(`me=${a.json.player}`), 'SOLAR OTTER 99'));
await post(ann, 'SOLAR OTTER 99', code());
check('and that is not a way back either', !find(await list(), 'SOLAR OTTER 99') && find(await list(`me=${a.json.player}`), 'SOLAR OTTER 99')?.hidden === true);

await call('/charts/remove', { key: eve, id: his.id });
check('nobody removes another’s chart', Boolean(find(await list('track=neon-01'), 'FUZZY DUCK 07')));
check('leaving the leaderboards works with charts up', (await call('/scores/leave', { key: ben })).status === 200 && Boolean(find(await list(), 'FUZZY DUCK 07')));
for (const c of (await list()).json.charts.filter((x) => x.name === 'FUZZY DUCK 07')) await call('/charts/remove', { key: ben, id: c.id });
check('removing takes them off', !find(await list(), 'FUZZY DUCK 07'));

for (const k of [cat, dan]) await call('/scores/leave', { key: k });
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
