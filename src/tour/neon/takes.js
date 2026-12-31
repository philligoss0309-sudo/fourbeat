// Four line-only takes on the first neon cast. Every take starts from the same drawing in cast.js,
// flattens it to polylines, then redraws it. Nothing is filled: limbs cut away the lines behind them and stay see-through.
import {cast, live, pen, BD, Q, circ, tri} from './cast.js';
import {cr, poly} from './eng.js';
import {DANCERS} from './moves.js';
const TAU = Math.PI * 2, {cos, sin, abs, max, min, floor, PI} = Math;
export const TAKES = {
  first: ['Original', 'The first neon cast, for comparison.'],
  signs: ['Signs', 'Closest to the first cast. Each dancer is bent glass tubing with a sign of her own buzzing behind her. Best as backup dancers.'],
  marquee: ['Marquee', 'New colors for all six, with lights that chase along the lines on the beat. Best as alternate colors.'],
  over: ['Overdrive', 'Her outline throws off glowing copies on every beat, and she grows wings from her own shapes. Best for Fever or a tour power-up.'],
  static: ['Static', 'The furthest out. The same cast after a bad signal: jagged, torn and red, with four small enemies made from broken sound. Best as enemies and bosses.']};
const low = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));
const ALT = {
  neon: low({'#ff2f8e': '#ff3355', '#1fe3ff': '#ffd21f', '#9a5cff': '#ff8a1f', '#d9ff3a': '#4dffd2', '#8ff6ff': '#fff3b0'}),
  ginger: low({'#ff7a1a': '#8dff2e', '#ffc93d': '#2effc8', '#2a8bff': '#ff3bd4', '#9fd2ff': '#ffb0ef'}),
  cherry: low({'#ff2244': '#3d6bff', '#ffe6cf': '#d9f0ff', '#ff7fa6': '#a07bff', '#d1123a': '#2f55ff', '#5dff7a': '#ff6fb0'}),
  sage: low({'#2dffb0': '#b05cff', '#ff4fa8': '#ffb02e', '#ffd24a': '#ff8fd0', '#18b98a': '#7a45ff'}),
  cadence: low({'#ff2d7e': '#ffe23a', '#ff1f3a': '#18e0ff', '#8a5cff': '#1f8bff', '#c98a5e': '#ffb84a'}),
  drifa: low({'#56d4ff': '#ff5a2e', '#f2fbff': '#fff0d8', '#ffe08a': '#ff2d55', '#7a9cff': '#ffb02e'})};
const RED = '#ff1f3a', ACID = '#b6ff1a', BONE = '#f1ffe6';
const BAD = { // one of her own colours survives in each
  neon: low({'#ff2f8e': RED, '#1fe3ff': BONE, '#9a5cff': '#9a5cff', '#d9ff3a': ACID, '#8ff6ff': RED}),
  ginger: low({'#ff7a1a': RED, '#ffc93d': '#ff7a1a', '#2a8bff': ACID, '#9fd2ff': BONE}),
  cherry: low({'#ff2244': RED, '#ffe6cf': BONE, '#ff7fa6': '#ff4f7f', '#d1123a': RED, '#5dff7a': ACID}),
  sage: low({'#2dffb0': '#19e39a', '#ff4fa8': RED, '#ffd24a': BONE, '#18b98a': RED}),
  cadence: low({'#ff2d7e': RED, '#ff1f3a': ACID, '#f4f0ff': BONE, '#8a5cff': '#8a5cff', '#c98a5e': RED}),
  drifa: low({'#56d4ff': '#56d4ff', '#f2fbff': BONE, '#ffe08a': RED, '#7a9cff': RED})};
export const colors = (take, who) => take === 'marquee' ? {neon: ['#ffd21f', '#ff3355'], ginger: ['#8dff2e', '#ff3bd4'], cherry: ['#3d6bff', '#a07bff'], sage: ['#b05cff', '#ffb02e'], cadence: ['#ffe23a', '#1f8bff'], drifa: ['#ff5a2e', '#ff2d55']}[who] : take === 'static' ? [RED, RED] : DANCERS[who].c;

/* ---- path text to polylines ---- */
const num = /[MLHVCQAZ]|-?\d*\.?\d+(?:e-?\d+)?/gi;
export function flat(d) {
  const t = d.match(num), out = []; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, p = null; const n = () => +t[i++];
  while (i < t.length) {
    if (/[a-z]/i.test(t[i]) && t[i].length === 1) c = t[i++]; const r = c > 'Z', C = c.toUpperCase(), ox = r ? x : 0, oy = r ? y : 0;
    if (C === 'Z') { if (p) { p.push([sx, sy]); p.z = 1; } x = sx; y = sy; p = null; continue; }
    if (C === 'M') { x = ox + n(); y = oy + n(); sx = x; sy = y; p = [[x, y]]; out.push(p); c = r ? 'l' : 'L'; continue; }
    if (!p) { p = [[x, y]]; out.push(p); }
    if (C === 'L') { x = ox + n(); y = oy + n(); p.push([x, y]); } else if (C === 'H') { x = ox + n(); p.push([x, y]); } else if (C === 'V') { y = oy + n(); p.push([x, y]); }
    else if (C === 'C' || C === 'Q') { const a = ox + n(), b = oy + n(), e = C === 'C' ? ox + n() : a, f = C === 'C' ? oy + n() : b, u = ox + n(), v = oy + n(), N = max(2, min(30, Math.round((Math.hypot(a - x, b - y) + Math.hypot(u - a, v - b)) / 11)));
      for (let k = 1; k <= N; k++) { const s = k / N, q = 1 - s; p.push(C === 'C' ? [q * q * q * x + 3 * q * q * s * a + 3 * q * s * s * e + s * s * s * u, q * q * q * y + 3 * q * q * s * b + 3 * q * s * s * f + s * s * s * v] : [q * q * x + 2 * q * s * a + s * s * u, q * q * y + 2 * q * s * b + s * s * v]); } x = u; y = v; }
    else { let rx = n(); n(); n(); const la = n(), sw = n(), u = ox + n(), v = oy + n(), dx = u - x, dy = v - y, D = Math.hypot(dx, dy) || 1; rx = max(rx, D / 2); const h = Math.sqrt(max(0, rx * rx - D * D / 4)) * (la === sw ? -1 : 1), mx = (x + u) / 2 - dy / D * h, my = (y + v) / 2 + dx / D * h;
      let a0 = Math.atan2(y - my, x - mx), a1 = Math.atan2(v - my, u - mx); if (sw && a1 <= a0) a1 += TAU; if (!sw && a1 >= a0) a1 -= TAU; const N = max(4, min(18, Math.round(rx * abs(a1 - a0) / 6))); for (let k = 1; k <= N; k++) { const a = a0 + (a1 - a0) * k / N; p.push([mx + cos(a) * rx, my + sin(a) * rx]); } x = u; y = v; }
  }
  return out;
}
const rnd = n => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - floor(v); };
const trace = (g, ls, M) => { g.beginPath(); for (const p of ls) { p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0] * M[0] + M[2], q[1] * M[1] + M[3])); if (p.z) g.closePath(); } };

/* ---- each dancer's own sign, wings and damage ---- */
const L = (d, c, w = 4.5) => [d, null, c, w], arc = (x, y, r, a, b, n = 20) => cr([...Array(n + 1)].map((_, i) => { const t = a + (b - a) * i / n; return [x + cos(t) * r, y + sin(t) * r]; }));
export const SIGN = {
  neon: () => [L(tri(300, 420, 318), '#9a5cff', 6), L(tri(300, 420, 268), '#ff2f8e', 4), ...[...Array(9)].map((_, i) => { const x = 60 + i * 60, h = 20 + 46 * abs(sin(live.beat * 1.6 + i * 1.3)); return L(`M${x},${712 - h}L${x},712`, '#1fe3ff', 5); })],
  ginger: () => [-1, 1].flatMap(k => { const x = 300 + k * 196, b = 1 + (live.kick || 0) * .14; return [L(poly([[x - 66, 470], [x + 66, 470], [x + 66, 792], [x - 66, 792]]), '#ff7a1a', 5), L(circ(x, 548, 34 * b), '#ffc93d', 4.5), L(circ(x, 548, 14), '#2a8bff', 4), L(circ(x, 690, 52 * b), '#ffc93d', 5), L(circ(x, 690, 34 * b), '#2a8bff', 4), L(circ(x, 690, 12), '#ff7a1a', 4)]; }),
  cherry: () => { const h = (s, c, w) => L(`M300,${420 + 300 * s}C${300 - 420 * s},${420 + 40 * s} ${300 - 250 * s},${420 - 330 * s} 300,${420 - 120 * s}C${300 + 250 * s},${420 - 330 * s} ${300 + 420 * s},${420 + 40 * s} 300,${420 + 300 * s}Z`, c, w), b = 1 + (live.kick || 0) * .05; return [h(1.02 * b, '#ff2244', 6), h(.86 * b, '#ff7fa6', 4)]; },
  sage: () => [L(cr([...[...Array(15)].map((_, i) => { const t = .75 + i / 14 * 4.78; return [290 + cos(t) * 286, 410 + sin(t) * 286]; }), ...[...Array(13)].map((_, i) => { const t = 5.2 - i / 12 * 4.12; return [390 + cos(t) * 218, 410 + sin(t) * 218]; })], true), '#2dffb0', 5.5), ...[[520, 170], [548, 560], [470, 90]].map(([x, y], i) => L(`M${x},${y - 17}V${y + 17}M${x - 17},${y}H${x + 17}`, i % 2 ? '#ffd24a' : '#ff4fa8', 4))],
  cadence: () => [...[470, 570, 670].map((y, i) => L(`M34,${y}Q300,${y + 10 + 12 * (live.kick || 0)} 566,${y}`, ['#ff1f3a', '#f4f0ff', '#8a5cff'][i], 5)), ...[34, 566].map(x => L(poly([[x - 13, 430], [x + 13, 430], [x + 13, 790], [x - 13, 790]]), '#ff2d7e', 4.5)), L(`M70,250C70,170 170,170 170,250L184,276L56,276Z`, '#ffc93d', 5), L(circ(120 + 9 * sin(live.beat * PI), 292, 11), '#ffc93d', 4.5), L('M120,190V160', '#ffc93d', 4.5)],
  drifa: () => { const o = []; for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6, X = r => 300 + cos(a) * r, Y = r => 400 + sin(a) * r; o.push(L(`M${X(70)},${Y(70)}L${X(300)},${Y(300)}`, '#56d4ff', 5.5)); for (const [r, l] of [[150, 60], [220, 48]]) for (const s of [-1, 1]) o.push(L(`M${X(r)},${Y(r)}L${X(r) + cos(a + s * .95) * l},${Y(r) + sin(a + s * .95) * l}`, '#7a9cff', 4)); } o.push(L(poly([...Array(6)].map((_, i) => [300 + cos(i * PI / 3) * 116, 400 + sin(i * PI / 3) * 116])), '#ffe08a', 4)); return o; }};
export const WING = { // drawn from the shoulders, so they move with her
  neon: (C, k) => [-1, 1].flatMap(s => [0, 1, 2, 3].map(i => { const a = -.95 + i * .52 - k * .16, r = 210 - i * 22, x = C[0] + s * 40, y = C[1]; return L(poly([[x, y], [x + s * cos(a - .13) * r, y + sin(a - .13) * r], [x + s * cos(a + .2) * r * .82, y + sin(a + .2) * r * .82]]), ['#1fe3ff', '#ff2f8e', '#9a5cff', '#d9ff3a'][i], 4.5); })),
  ginger: (C, k) => [-1, 1].flatMap(s => [0, 1, 2, 3].map(i => L(arc(C[0] + s * 36, C[1] + 20, 96 + i * 38 + k * 16, s > 0 ? -1 : PI - .75, s > 0 ? .75 : PI + 1), ['#ffc93d', '#ff7a1a', '#2a8bff', '#ff7a1a'][i], 6 - i * .7))),
  cherry: (C, k) => [-1, 1].flatMap(s => [0, 1, 2, 3].map(i => { const a = -1.15 + i * .56 - k * .12, r = 200 - i * 18, x = C[0] + s * 34, y = C[1] + 6, u = [s * cos(a), sin(a)], v = [-u[1], u[0]], p = (d, w) => `${x + u[0] * d + v[0] * w},${y + u[1] * d + v[1] * w}`; return L(`M${p(20, 0)}C${p(r * .4, 58)} ${p(r * .95, 52)} ${p(r, 0)}C${p(r * .95, -52)} ${p(r * .4, -58)} ${p(20, 0)}Z`, i % 2 ? '#ffe6cf' : '#ff2244', 4.5); })),
  sage: (C, k, F) => [-1, 1].flatMap(s => [0, 1, 2, 3].map(i => { const w = sin(live.beat * PI / 2 + i * .7) * 12, x = F.hip[0], y = F.hip[1] - 6; return L(cr([[x + s * 20, y], [x + s * (96 + i * 22), y + 36 - i * 48 + w], [x + s * (178 + i * 10), y - 40 - i * 74 - w], [x + s * (150 + i * 4 + k * 14), y - 130 - i * 72]]), ['#ff4fa8', '#2dffb0', '#ffd24a', '#2dffb0'][i], 6); })),
  cadence: (C, k) => [...Array(6)].map((_, i) => { const a = -PI / 2 + (i - 2.5) * .5, r = 196 + k * 26, x = C[0] + cos(a) * r, y = C[1] - 20 + sin(a) * r; return L(poly([...Array(8)].map((_, j) => [x + cos(a + j * PI / 4 + .39) * 34, y + sin(a + j * PI / 4 + .39) * 34])) + `M${x - cos(a) * 36},${y - sin(a) * 36}L${x - cos(a) * 62},${y - sin(a) * 62}`, i % 2 ? '#8a5cff' : '#ff1f3a', 5); }),
  drifa: (C, k) => [-1, 1].flatMap(s => [0, 1, 2, 3, 4].map(i => { const a = -1.25 + i * .42 - k * .14, r = 236 - abs(i - 1) * 30, x = C[0] + s * 46, y = C[1], u = [s * cos(a), sin(a)], v = [-u[1], u[0]], p = (d, w) => [x + u[0] * d + v[0] * w, y + u[1] * d + v[1] * w]; return L(poly([p(34, 0), p(r * .55, 17), p(r, 0), p(r * .55, -17)]), i % 2 ? '#ffe08a' : '#56d4ff', 4.2); }))};
const HURT = {
  neon: h => [L(h([[-30, -80], [-58, -132], [-10, -90]]), ACID), L(h([[30, -80], [58, -132], [10, -90]]), ACID)],
  ginger: h => [L(h([[-46, -52], [-104, -84], [-88, -30], [-46, -34]]), ACID), L(h([[46, -52], [104, -84], [88, -30], [46, -34]]), ACID)],
  cherry: h => [-2, -1, 0, 1, 2].map(i => L(h([[i * 22 - 9, -74 + abs(i) * 8], [i * 32, -128 + abs(i) * 16], [i * 22 + 9, -74 + abs(i) * 8]]), i % 2 ? BONE : RED, 4)),
  sage: h => [L(h([[-20, 34], [-14, 54], [-8, 35], [0, 40], [8, 35], [14, 54], [20, 34]]), BONE, 4), L(h([[-58, -98], [-74, -150], [-40, -106]]), RED), L(h([[58, -98], [74, -150], [40, -106]]), RED)],
  cadence: h => [L(h([[-52, -44], [-98, -112], [-22, -78]]), RED, 5.5), L(h([[52, -44], [98, -112], [22, -78]]), RED, 5.5)],
  drifa: h => [L(h([[-40, -50], [-92, -76], [-112, -140], [-62, -100], [-26, -66]]), RED, 5), L(h([[40, -50], [92, -76], [112, -140], [62, -100], [26, -66]]), RED, 5)]};
function hurt(who) { // horns, torn claws and dead eyes
  const F = live.F, p = pen(F), h = a => Q(p.h(a)), o = HURT[who](h);
  for (const k of [-1, 1]) { const x = who === 'cadence' ? 22 : 20; o.push([poly(p.h([[k * 5, 8], [k * (x + 16), -14], [k * (x + 10), 14]])), BD, RED, 5]); }
  for (const [l, s] of [['aL', -1], ['aR', 1]]) for (const t of [.12, .3]) { const a = p.at(l, t, -s, 2), q = F[l].n(t); o.push(L(Q([[a[0] - 11, a[1] + 3], [a[0] - s * q[0] * 38, a[1] - s * q[1] * 38], [a[0] + 11, a[1] + 3]]), ACID, 4)); }
  return o;
}
const wob = i => sin(live.beat * PI / 2 + i * 1.9);
export const FOES = { // small enemies made from broken sound, centred on 0,0, about 50 in radius
  Skip: () => [L(arc(0, 0, 46, .35, 5.75), RED, 5), L(arc(0, 0, 31, .5, 5.5), BONE, 3.4), L(circ(0, 0, 10), ACID, 4), L('M47,-22L24,-12L36,2L18,8L46,22', RED, 4.5), L('M-26,-18L-8,-8M-26,18L-8,8', ACID, 4)],
  Mute: () => [L('M-40,-16L-16,-16L12,-40L12,40L-16,16L-40,16Z', BONE, 5), L('M24,-20L52,20M52,-20L24,20', RED, 6), L('M-20,-4L-6,2M-20,8L-6,2', RED, 3.6), L('M-24,16L-30,44M-8,22L-6,46', ACID, 4)],
  Hum: () => [L(cr([...Array(13)].map((_, i) => [-62 + i * 9.6, sin(i * 1.05 + live.beat * 3) * (8 + i * 1.7)])), ACID, 6), L(cr([...Array(13)].map((_, i) => [-62 + i * 9.6, sin(i * 1.05 + live.beat * 3) * (8 + i * 1.7) + 13])), RED, 3.6), L(circ(62, sin(12 * 1.05 + live.beat * 3) * 28, 9), BONE, 4)],
  Clip: () => [L(poly([...Array(20)].map((_, i) => { const a = i / 20 * TAU + live.beat * .2, r = i % 2 ? 26 : 50 + 7 * wob(i); return [cos(a) * r, sin(a) * r]; })), RED, 5), L('M-14,-7L-3,0M14,-7L3,0', BONE, 4.5), L('M-13,11L-6,7L0,12L6,7L13,11', ACID, 4)]};

/* ---- drawing ---- */
export function tube(g, ls, c, w, M, k, a = 1) { trace(g, ls, M); g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w * k; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = w * k * .26; g.stroke(); g.globalAlpha = 1; }
const len = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
function jag(p, id, roll) { // rebuild a smooth line from long straight breaks
  const T = len(p); if (T < 46) return [p]; const st = T > 300 ? 36 : 25, n = max(2, Math.round(T / st)), out = []; let i = 1, acc = 0;
  for (let k = 0; k <= n; k++) { const want = T * k / n; while (i < p.length - 1 && acc + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) < want) { acc += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); i++; } const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = min(1, (want - acc) / d), j = k && k < n ? 9 : 0, q = id * 31 + k * 7 + roll; out.push([a[0] + (b[0] - a[0]) * u + (rnd(q) - .5) * j, a[1] + (b[1] - a[1]) * u + (rnd(q + 3) - .5) * j]); }
  if (T > 120 && !p.z) { const c = 1 + floor(rnd(id * 5 + roll) * (out.length - 2)); return [out.slice(0, c), out.slice(c + (rnd(id + roll) > .6 ? 1 : 0))].filter(q => q.length > 1); } return [out]; }
// M = [scale x, scale y, move x, move y]; k = line scale; E = spare canvas context for the echo outlines
export function drawDancer(g, E, take, who, M, k, still) {
  const kick = still ? 0 : live.kick || 0, beat = live.beat || 0, S = [abs(M[1]), M[1], M[4], M[3]]; // S: same place, but without the spin, for things behind her
  let [cmds] = cast[who](); const F = live.F, fat = 1 + kick * .22, map = take === 'marquee' ? ALT[who] : take === 'static' ? BAD[who] : null, C = c => map?.[c?.toLowerCase()] || c;
  if (who === 'drifa' && (take === 'signs' || take === 'over')) cmds = cmds.slice(6); // her loose shards would tangle with the snowflake and wings
  if (take === 'signs') SIGN[who]().forEach(([d, , c, w], i) => { const off = !still && rnd(floor(beat * 4) * 3 + i * 17 + who.length) > .965; const ls = flat(d); tube(g, ls, c, w, S, k, off ? .16 : .62 + kick * .3); });
  if (take === 'marquee') { const n = 34, on = floor(beat * 2); for (let i = 0; i <= n; i++) { const t = i / n, a = PI + t * PI, x = 300 + cos(a) * 262, y = 330 + sin(a) * 300 + (t === 0 || t === 1 ? 0 : 0); const lit = ((i - on) % 4 + 4) % 4 === 0; g.globalAlpha = lit ? 1 : .32; g.fillStyle = lit ? '#fff' : colors(take, who)[i % 2]; g.beginPath(); g.arc(x * S[0] + S[2], y * S[1] + S[3], (lit ? 7 : 5) * k, 0, TAU); g.fill(); } for (const s of [-1, 1]) for (let i = 1; i < 12; i++) { const lit = ((i * s - on) % 4 + 4) % 4 === 0; g.globalAlpha = lit ? 1 : .32; g.fillStyle = lit ? '#fff' : colors(take, who)[i % 2]; g.beginPath(); g.arc((300 + s * 262) * S[0] + S[2], (330 + i * 38) * S[1] + S[3], (lit ? 7 : 5) * k, 0, TAU); g.fill(); } g.globalAlpha = 1; }
  const parts = cmds.map(([d, f, c, w]) => [flat(d), f, C(c), w]);
  if (take === 'over') {
    WING[who](F.chest, kick, F).forEach(([d, , c, w]) => tube(g, flat(d), c, w, M, k, .7 + kick * .3));
    // outline copies: one joined silhouette, stroked wide, then hollowed out
    const P = new Path2D(); for (const [ls, f] of parts) if (f) for (const p of ls) { let A = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; A += a[0] * b[1] - b[0] * a[1]; } (A * M[0] < 0 ? [...p].reverse() : p).forEach((q, i) => P[i ? 'lineTo' : 'moveTo'](q[0] * M[0] + M[2], q[1] * M[1] + M[3])); P.closePath(); }
    const cs = DANCERS[who].c, t = still ? .4 : beat - floor(beat); E.lineJoin = 'round'; for (let i = drawDancer.crowd ? 1 : 2; i >= 0; i--) { const r = 13 + (i + t) * 17; E.globalAlpha = 1; E.globalCompositeOperation = 'source-over'; E.strokeStyle = E.fillStyle = cs[(i + floor(beat)) & 1]; E.lineWidth = 2 * r * k; E.globalAlpha = max(0, 1 - (i + t) / 3) * .95; E.globalCompositeOperation = 'destination-out'; const a = E.globalAlpha; E.globalAlpha = 1; E.stroke(P); E.fill(P); E.globalCompositeOperation = 'source-over'; E.globalAlpha = a; E.stroke(P); E.fill(P); E.globalAlpha = 1; E.globalCompositeOperation = 'destination-out'; E.lineWidth = 2 * (r - 3.4) * k; E.stroke(P); E.fill(P); } E.globalCompositeOperation = 'source-over';
  }
  if (take === 'static') hurt(who).forEach(([d, f, c, w]) => parts.push([flat(d), f, c, w]));
  const roll = still ? 0 : floor(beat * 2) * 13;
  parts.forEach(([ls, f, c, w], id) => {
    if (f) { trace(g, ls, M); const cut = c || f === BD; if (cut) g.globalCompositeOperation = 'destination-out'; g.fillStyle = cut ? '#000' : map ? C(f) : f; g.fill(); g.globalCompositeOperation = 'source-over'; } // limbs cut away the lines behind them, so bodies stay empty glass
    if (!c) return;
    if (take === 'static') { const js = ls.flatMap(p => { const o = jag(p, id, roll); if (p.z && o.length === 1) o[0].z = 1; return o; }); g.globalAlpha = .55; trace(g, js, [M[0], M[1], M[2] - 6 * k * (1 + kick * 2), M[3]]); g.strokeStyle = id % 3 ? RED : ACID; g.lineWidth = 1.6 * k; g.stroke(); tube(g, js, c, w * .95 * fat, M, k); }
    else if (take === 'marquee') { trace(g, ls, M); g.globalAlpha = .5; g.strokeStyle = c; g.lineWidth = w * k * .75; g.stroke(); const L0 = max(...ls.map(len)); if (L0 < 60) return tube(g, ls, c, w, M, k); g.setLineDash([30 * k, 22 * k]); g.lineDashOffset = -(beat * 52 % 52) * k * (id % 2 ? 1 : -1); tube(g, ls, c, w * 1.12 * fat, M, k); g.setLineDash([]); }
    else if (take === 'signs') { tube(g, ls, c, w * 1.08 * fat, M, k); for (const p of ls) if (!p.z && len(p) > 70) for (const q of [p[0], p[p.length - 1]]) { g.fillStyle = '#d8d2ff'; g.beginPath(); g.arc(q[0] * M[0] + M[2], q[1] * M[1] + M[3], w * .62 * k, 0, TAU); g.fill(); } }
    else tube(g, ls, c, w * fat, M, k);
  });
}
export function drawFoe(g, name, x, y, s) { for (const [d, , c, w] of FOES[name]()) tube(g, flat(d), c, w * 1.1, [s, s, x, y], s); }
