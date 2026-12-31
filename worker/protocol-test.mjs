// Drives a running relay as several WebSocket clients. npm test (needs `npm run dev` in another terminal).
// RELAY=ws://localhost:8787 (default). NODE_RELAY=1 skips checks that only apply to the Durable Object.
import WebSocket from 'ws';

const RELAY = process.env.RELAY || 'ws://localhost:8787';
const NODE = !!process.env.NODE_RELAY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  ok ? passed++ : failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(detail));
};

const all = [];
function open(path, { silent = false, origin } = {}) {
  return new Promise((resolve) => {
    const ws = new WebSocket(RELAY + path, origin ? { origin } : {});
    const c = { ws, log: [], closed: null, silent, pings: 0 };
    c.send = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
    c.of = (type) => c.log.filter((m) => m.type === type);
    c.last = (type) => c.of(type).at(-1);
    c.wait = async (type, ok = () => true, ms = 5000, from = 0) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
        const hit = c.of(type).slice(from).find(ok);
        if (hit) return hit;
      }
      return null;
    };
    ws.on('open', () => resolve(c));
    ws.on('message', (data) => {
      const text = String(data);
      if (text === 'ping') {
        c.pings++;
        if (!c.silent) ws.send('pong');
        return;
      }
      c.log.push(JSON.parse(text));
    });
    ws.on('close', (code) => (c.closed = code));
    ws.on('unexpected-response', (_q, res) => resolve({ status: res.statusCode }));
    ws.on('error', () => {});
    all.push(c);
  });
}

const settings = { trackId: 'neon-03', difficulty: 'normal' };
const stats = (score, accuracy = 90, maxCombo = 10) => ({ score, accuracy, combo: 1, maxCombo, groove: 60 });
const NAMES = ['DUCK-11', 'MANGO-22', 'PIXEL-33', 'MOCHI-44', 'COMET-55'];

async function create(opts) {
  const h = await open('/create', opts);
  h.send({ type: 'create', name: NAMES[0], character: 'neon', settings, ...opts?.hello });
  const joined = await h.wait('joined');
  h.id = joined.you;
  h.code = joined.room.code;
  return h;
}
async function join(code, i, opts) {
  const c = await open('/room/' + code, opts);
  c.send({ type: 'join', code, name: NAMES[i], character: 'ginger', ...opts?.hello });
  const answer = await Promise.race([c.wait('joined'), c.wait('error')]);
  c.id = answer?.you;
  c.error = answer?.code;
  return c;
}
async function play(players, rematch = false) {
  const [h, ...guests] = players;
  const before = players.map((p) => p.of('go').length);
  const loads = h.of('load').length;
  if (!rematch) {
    for (const g of guests) g.send({ type: 'ready', ready: true });
    await h.wait('room', (m) => m.room.players.length === players.length && m.room.players.every((p) => p.ready));
  }
  h.send({ type: 'start', rematch });
  await h.wait('load', () => true, 5000, loads);
  for (const p of players) p.send({ type: 'loaded' });
  await Promise.all(players.map((p, i) => p.wait('go', () => true, 5000, before[i])));
}
async function results(players, finals) {
  const [h] = players;
  const n = h.of('results').length;
  players.forEach((p, i) => p.send({ type: 'finish', stats: finals[i] }));
  return (await h.wait('results', () => true, 5000, n))?.rows;
}
const bye = (...cs) => cs.forEach((c) => c.ws.close());

// --- rooms ---
const h = await create();
check('create: 4-char code without 0/O/1/I/L', /^[A-HJKMNP-Z2-9]{4}$/.test(h.code), h.code);
check('create: creator is host and ready, keeps guest name', h.last('joined').room.hostId === h.id && h.last('joined').room.players[0].ready && h.last('joined').room.players[0].name === NAMES[0]);
const codes = new Set([h.code]);
const extras = [];
for (let i = 0; i < 25; i++) {
  const x = await create();
  extras.push(x);
  codes.add(x.code);
}
check('26 live rooms get 26 different codes', codes.size === 26, codes.size);
bye(...extras);
const bad = await join(h.code === 'ZZZZ' ? 'YYYY' : 'ZZZZ', 1);
check('bad code rejected', bad.error === 'bad-code' && bad.last('error').message === 'No room with that code.', bad.log);
h.send({ type: 'start' });
check('host cannot start alone', (await h.wait('error'))?.code === 'not-ready');
const g1 = await join(h.code, 1);
check('join: 2 players, guest not ready', (await h.wait('room', (m) => m.room.players.length === 2))?.room.players[1].ready === false);
h.send({ type: 'start' });
check('start blocked until guest ready', (await h.wait('error', (m) => /not ready/.test(m.message))) != null);
g1.send({ type: 'settings', settings: { trackId: 'sage-01', difficulty: 'hard' } });
check('guest cannot change settings', (await g1.wait('error'))?.code === 'not-host');
g1.send({ type: 'start' });
check('guest cannot start', (await g1.wait('error', (m) => m.message === 'Only the host can start.')) != null);
g1.send({ type: 'ready', ready: true });
await h.wait('room', (m) => m.room.players[1]?.ready);
h.send({ type: 'settings', settings: { trackId: 'sage-01', difficulty: 'hard' } });
const changed = await g1.wait('room', (m) => m.room.settings.trackId === 'sage-01');
check('host changes track and difficulty; guest ready is cleared', changed?.room.settings.difficulty === 'hard' && changed.room.players[1].ready === false, changed);
const g2 = await join(h.code, 2);
const g3 = await join(h.code, 3);
const fifth = await join(h.code, 4);
check('4 players join, 5th refused', g2.id && g3.id && fifth.error === 'full', fifth.log);
const four = [h, g1, g2, g3];
await play(four);
check('same match info on all four', new Set(four.map((p) => JSON.stringify(p.last('load').match))).size === 1);
check('go sent to all four', four.every((p) => p.last('go')?.delayMs === 600));
g1.send({ type: 'progress', stats: stats(500) });
check('live score reaches the others, not the sender', (await h.wait('progress', (m) => m.id === g1.id))?.stats.score === 500 && !g1.last('progress'));
let rows = await results(four, [stats(100, 95, 9), stats(200, 50, 1), stats(100, 95, 12), stats(100, 96, 1)]);
check('ranking data: all four final, host flagged', rows?.length === 4 && rows.every((r) => r.dnf === null) && rows.filter((r) => r.host).length === 1, rows);
const rank = (r) => [...r].sort((a, b) => b.stats.score - a.stats.score || Math.round(b.stats.accuracy * 10) - Math.round(a.stats.accuracy * 10) || b.stats.maxCombo - a.stats.maxCombo).map((x) => x.id);
check('ranking order score > accuracy > max combo', rows && JSON.stringify(rank(rows)) === JSON.stringify([g1.id, g3.id, g2.id, h.id]));
g1.send({ type: 'start', rematch: true });
check('rematch is host-only', (await g1.wait('error', (m) => m.message === 'Only the host can start.', 5000, 2)) != null);
await play(four, true);
check('host rematch starts without ready', h.last('load').match.matchNo === 2);
rows = await results(four, [stats(7), stats(7), stats(7), stats(7)]);
check('full tie passes through with equal stats', rows && new Set(rows.map((r) => JSON.stringify(r.stats))).size === 1, rows);

// --- drops ---
const seen = g1.of('room').length;
h.ws.close();
const passedOn = await g1.wait('room', (m) => m.room.players.length === 3, 5000, seen);
check('lobby drop frees the slot and passes host', passedOn?.room.hostId === g1.id && passedOn.room.players[0].ready, passedOn);
const three = [g1, g2, g3];
await play(three);
const late = await join(h.code, 4);
check('join mid-match refused', late.error === 'in-progress', late.log);
g3.send({ type: 'progress', stats: stats(77, 80, 4) });
await g1.wait('progress', (m) => m.id === g3.id && m.stats.score === 77);
g3.ws.close();
check('mid-match drop announced', (await g1.wait('gone', (m) => m.id === g3.id)) != null);
rows = await results([g1, g2], [stats(1), stats(2)]);
const gone = rows?.find((r) => r.id === g3.id);
check('dropout ranked by last score, marked disconnected', gone?.dnf === 'disconnected' && gone.stats.score === 77, rows);
g2.send({ type: 'leave' });
check('leave message frees the slot', (await g1.wait('room', (m) => m.room.players.length === 1 && m.room.players[0].id === g1.id, 5000, seen)) != null);
bye(g1, g2);
await sleep(500);
const after = await join(h.code, 1);
check('empty room is forgotten', after.error === 'bad-code', after.log);
bye(bad, fifth, late, after);

// --- Battle, emotes and Expert, next to games that have never heard of them ---
{
  const full = { characters: ['neon', 'ginger'], tracks: ['neon-03', 'sage-02'], levels: ['chill', 'normal', 'hard', 'expert'], modes: ['battle'] };
  const older = { characters: full.characters, tracks: full.tracks };
  const battle = { trackId: 'sage-02', difficulty: 'normal', mode: 'battle' };
  const a = await create({ hello: { settings: battle, content: full } });
  check('relay says what it can do', ['expert', 'battle', 'emote', 'moves'].every((f) => a.last('joined').can?.includes(f)), a.last('joined').can);
  const old = await join(a.code, 1, { hello: { content: older } });
  check('older game is told it lacks Battle', old.error === 'content', old.log);
  const b = await join(a.code, 1, { hello: { content: full } });
  const third = await join(a.code, 2, { hello: { content: full } });
  check('a battle holds two', b.id && third.error === 'full', third.log);
  a.send({ type: 'emote', emote: 'hype' });
  a.send({ type: 'emote', emote: 'tease' });
  await b.wait('emote');
  await sleep(200);
  check('emote reaches the other player, and a second one straight after does not', b.of('emote').length === 1 && b.last('emote').emote === 'hype' && !a.last('emote'), b.of('emote'));
  await play([a, b]);
  const events = [{ k: 'note', t: 1200, l: 2, j: 'perfect' }];
  a.send({ type: 'battle', events });
  check('battle events reach the other player as sent', JSON.stringify((await b.wait('battle'))?.events) === JSON.stringify(events) && !a.last('battle'));
  check('battle ends in results', (await results([a, b], [stats(9), stats(8)]))?.length === 2);
  a.send({ type: 'settings', settings: { trackId: 'neon-03', difficulty: 'expert' } });
  check('Expert for two games that have it', (await b.wait('room', (m) => m.room.settings.difficulty === 'expert')) != null);
  bye(a, b, old, third);

  const c = await create({ hello: { content: full } });
  const d = await join(c.code, 1, { hello: { content: older } });
  check('older game gets the settings it always got', JSON.stringify(d.last('joined').room.settings) === JSON.stringify(settings), d.last('joined').room.settings);
  for (const [what, next] of [['Expert', { ...settings, difficulty: 'expert' }], ['Battle', battle]]) {
    const n = c.of('error').length;
    c.send({ type: 'settings', settings: next });
    check(`room with an older game stays off ${what}`, (await c.wait('error', () => true, 5000, n)) != null && c.last('room').room.settings.difficulty === 'normal');
  }
  await play([c, d]);
  check('older and newer game play a match', (await results([c, d], [stats(3), stats(4)]))?.length === 2);
  bye(c, d);
}

// --- time limits ---
{
  const a = await create();
  const b = await join(a.code, 1);
  b.send({ type: 'ready', ready: true });
  await a.wait('room', (m) => m.room.players[1]?.ready);
  a.send({ type: 'start' });
  const t = Date.now();
  a.send({ type: 'loaded' });
  const go = await a.wait('go', () => true, 24000);
  check('player who never loads: match starts after 20 s', go && Date.now() - t >= 19500 && Date.now() - t < 22500, Date.now() - t);
  const t2 = Date.now();
  a.send({ type: 'finish', stats: stats(5) });
  const res = await a.wait('results', () => true, 34000);
  check('player who never finishes: results after 30 s', res?.rows[1].dnf === 'timeout' && Date.now() - t2 >= 29500 && Date.now() - t2 < 32500, Date.now() - t2);
  bye(a, b);
}

// --- hibernation: a quiet lobby keeps working ---
{
  const a = await create();
  const b = await join(a.code, 1);
  await sleep(48000);
  b.send({ type: 'ready', ready: true });
  check('lobby idle 48 s: same room still works', (await a.wait('room', (m) => m.room.code === a.code && m.room.players[1]?.ready)) != null && !a.closed && !b.closed);
  await play([a, b]);
  const r = await results([a, b], [stats(9), stats(8)]);
  check('lobby idle 48 s: match then completes', r?.length === 2);
  if (!NODE) console.log('     heartbeats received while idle:', a.pings, b.pings);
  console.log('     hibernation code', a.code);
  bye(a, b);
}

if (!NODE) {
  // --- silent connections ---
  const a = await create();
  const b = await join(a.code, 1);
  let t = Date.now();
  b.silent = true;
  const freed = await a.wait('room', (m) => m.room.players.length === 1, 35000, a.of('room').length);
  check('silent lobby connection dropped within 30 s', freed, Date.now() - t);
  console.log('     lobby drop after ms', Date.now() - t);
  const c = await join(a.code, 2);
  await play([a, c]);
  t = Date.now();
  c.silent = true;
  const lost = await a.wait('gone', (m) => m.id === c.id, 15000);
  check('silent mid-match connection dropped within 10 s', lost && Date.now() - t <= 10500, Date.now() - t);
  console.log('     match drop after ms', Date.now() - t);
  bye(a, b, c);

  // --- edge checks ---
  const evil = await open('/create', { origin: 'https://example.com' });
  check('foreign web origin refused', evil.status === 403, evil.status);
  const pages = await open('/create', { origin: 'https://philligoss0309-sudo.github.io' });
  const local = await open('/create', { origin: 'http://192.168.1.20:4173' });
  check('GitHub Pages and LAN origins allowed', pages.ws && local.ws);
  check('unknown path is 404', (await open('/')).status === 404);
  check('look-alike code path is 404', (await open('/room/O0IL')).status === 404);
  const big = await create();
  big.send('x'.repeat(5000));
  await sleep(500);
  check('message over 4 KB closes the socket', big.closed === 1009, big.closed);
  const k = await create();
  const j = await join(k.code, 1);
  j.send({ type: 'create', name: NAMES[1], character: 'neon', settings });
  check('a join connection cannot create', (await j.wait('error'))?.code === 'bad-request');
  k.send('not json');
  k.send({ type: 'settings', settings });
  await sleep(300);
  check('bad frame is ignored, room survives', !k.closed && k.last('room').room.players.length === 2);
}

for (const c of all) c.ws?.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
