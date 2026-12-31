// How each dancer moves: poses per beat, planted feet, springs for hair and skirts.
import {live} from './cast.js';
const rad = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t;
// Arm angles in degrees: 0 = right, 90 = down, -90 = up. [upper arm, forearm]
// dx, dy = hips; lean = chest; hr = head tilt; fL, fR = foot offset from its planted spot.
const flip = p => ({...p, aL: p.aR.map(a => 180 - a), aR: p.aL.map(a => 180 - a), dx: -(p.dx || 0), lean: -(p.lean || 0), hr: -(p.hr || 0),
  fL: p.fR ? [-p.fR[0], p.fR[1]] : null, fR: p.fL ? [-p.fL[0], p.fL[1]] : null});
const wide = {aL: [150, -128], aR: [-40, -54], dx: -14, lean: 8, hr: -8};
const vee = {eyes: 'open', mouth: 'open', aL: [-140, -105], aR: [-40, -75], dy: -6};
const hips = {aL: [132, 42], aR: [48, 138]};
const oneUp = {eyes: 'wink', aL: [132, 42], aR: [-62, -84], dx: 20, lean: -10, hr: 9};
const point = {aL: [140, 40], aR: [-22, -22], dx: -18, lean: 14, hr: 6};
const kiss = {eyes: 'closed', mouth: 'smile', aL: [132, 42], aR: [62, -128], dx: 14, hr: 10};
const guard = {aL: [118, -76], aR: [66, -108], dy: 8};
const jabR = {eyes: 'open', aL: [118, -76], aR: [-4, 2], dx: 18, lean: 22, hr: 4};
const jabL = {...flip(jabR), dx: 6, lean: 0};
const upper = {aL: [118, -76], aR: [20, -86], dy: -12, lean: 12, dx: 10};
const horns = {mouth: 'roar', aL: [-155, -98], aR: [-25, -82], dy: -4};
const slam = {eyes: 'closed', mouth: 'smirk', aL: [150, -100], aR: [30, -80], dy: 34, head: 44};
const wave = {eyes: 'half', aL: [160, -130], aR: [-26, 34], dx: -22, lean: 12, hr: -12};

export const DANCERS = {
  neon: {name: 'Neon', song: 'Hyperdrive Neon', bpm: 155.99, off: .352, half: 1, bounce: 13, c: ['#1fe3ff', '#ff2f8e'],
    seq: [wide, flip(wide), oneUp, flip(oneUp), vee, {...hips, dy: 18}, vee, 'spin', point, flip(point), wide, flip(wide), {...hips, dy: 20}, vee, oneUp, 'spin']},
  ginger: {name: 'Ginger', song: 'Booty Bounce Blueprint', bpm: 106, off: .3, half: 0, bounce: 12, shake: 24, c: ['#ff7a1a', '#2a8bff'],
    seq: [oneUp, flip(oneUp), {...hips, dy: 26}, {...hips, dy: 30}, point, flip(point), {...hips, dy: 26}, vee]},
  cherry: {name: 'Cherry', song: 'Midnight Velvet', bpm: 122, off: .3, half: 0, bounce: 9, c: ['#ff2244', '#ff7fa6'],
    seq: [{...vee, dx: -16, lean: 8, hr: -9}, {...vee, dx: 16, lean: -8, hr: 9}, kiss, {...point, hr: -6}, oneUp, flip(oneUp), vee, 'spin']},
  sage: {name: 'Sage', song: 'Sunlit Liquid', bpm: 166, off: .3, half: 1, bounce: 12, flow: 1, c: ['#2dffb0', '#ff4fa8'],
    seq: [wave, {...flip(wave), fR: [-70, 80]}, {...vee, dx: -24, fR: [-40, 30]}, {...wave, fR: [24, -60]}, {...hips, dy: 24, fR: [-80, 88]}, {...flip(wave), fR: [-70, 80]}, {...vee, fR: [-80, 88]}, 'spin']},
  cadence: {name: 'Cadence', song: 'Ring the Bell', bpm: 171.18, off: .3, half: 1, bounce: 9, z: .86, c: ['#ff2d7e', '#8a5cff'],
    seq: [guard, jabR, guard, jabL, {...guard, dy: 36, dx: -22}, upper, guard, jabR, jabL, guard, {...guard, dy: 36, dx: 22}, flip(upper), guard, jabR, jabL, {...vee, hr: 0}]},
  drifa: {name: 'Drífa', song: 'Glacier Crown', bpm: 152, off: .3, half: 1, bounce: 10, z: 1.03, c: ['#56d4ff', '#ffe08a'],
    seq: [horns, slam, horns, slam, {...oneUp, dx: 0}, {...flip(oneUp), dx: 0}, slam, horns]},
};
for (const [k, v] of Object.entries({neon: .352, ginger: .534, cherry: .458, sage: .33, cadence: .159, drifa: .148})) DANCERS[k].off = v;

const full = p => ({dx: 0, dy: 0, lean: 0, hr: 0, head: 0, ...p, fL: p.fL || [0, 0], fR: p.fR || [0, 0]});
const style = 'first';
const mixP = (a, b, t) => {const o = {}; for (const k in b) if (typeof b[k] !== 'string') o[k] = Array.isArray(b[k]) ? b[k].map((v, i) => {let d = v - a[k][i]; if (k[0] === 'a') d = ((d + 540) % 360 + 360) % 360 - 180; return a[k][i] + d * t;}) : lerp(a[k], b[k], t); return o;};
const seqOf = d => d.S ||= d.seq.map((p, i) => ({p: full(p === 'spin' ? vee : p), spin: p === 'spin'}));

export function poseAt(d, b) {
  const S = seqOf(d), n = S.length, i = ((Math.floor(b) % n) + n) % n, t = b - Math.floor(b);
  const S0 = style === 'sleek';
  // sleek: snap into the pose, overshoot a touch, then hold it. first version: keep flowing.
  const z = Math.min(1, t / (d.flow ? .42 : .2)), back = 1 + 1.9 * Math.pow(z - 1, 3) + .9 * Math.pow(z - 1, 2);
  const u = S0 ? back : d.flow ? t * t * (3 - 2 * t) : 1 - Math.pow(1 - Math.min(1, t / .55), 3);
  const p = mixP(S[(i + n - 1) % n].p, S[i].p, u);
  // settle on the beat, lift between beats
  p.dy += S0 ? d.bounce * 1.1 * Math.exp(-t * 7) * Math.cos(t * 9) + 3 * t : d.bounce * (.5 + .5 * Math.cos(t * 6.283));
  if (S0) {p.dx *= 1.5; p.lean *= 1.15; const q = p.dx * 1.1; p.fL = [p.fL[0] + Math.max(0, q), p.fL[1]]; p.fR = [p.fR[0] + Math.min(0, q), p.fR[1]];}
  p.eyes = S[i].p.eyes; p.mouth = S[i].p.mouth; p.fx = S[i].spin ? 'wave' : S[i].p.fx; p.look = p.dx / 12;
  p.snap = S0 ? Math.max(0, 1 - t / .3) : 0; p.key = Math.floor(b);
  if (d.shake) p.dx += Math.sin(b * 6.283) * d.shake * (S[i].p.dy > 20 ? 1 : .35);
  return {p, sx: S[i].spin ? Math.cos(Math.min(1, t / (S0 ? .5 : 1)) * 6.283) : 1};
}

// Turn a drawing's resting joints into this frame's joints
const REST = {};
export function bend(name, p) {
  return o => {
    const R = REST[style + name] ||= (() => {const l = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), leg = L => ({a: l(L[0], L[1]), b: l(L[1], L[2]), s: Math.sign((L[2][0] - L[0][0]) * (L[1][1] - L[0][1]) - (L[2][1] - L[0][1]) * (L[1][0] - L[0][0])) || 1});
      return {L: leg(o.legL), R: leg(o.legR), aL: [l(o.armL[0], o.armL[1]), l(o.armL[1], o.armL[2])], aR: [l(o.armR[0], o.armR[1]), l(o.armR[1], o.armR[2])]};})();
    const tilt = style === 'sleek' ? p.dx * .32 : 0, add = (q, x, y) => [q[0] + x, q[1] + y], cx = p.dx * .35 + p.lean, cy = p.dy * .9;
    const leg = (J, r, f, ty) => {const h = add(J[0], p.dx, p.dy + ty), a = add(J[2], f[0], f[1]), D = Math.hypot(a[0] - h[0], a[1] - h[1]), e = Math.min(D, r.a + r.b - .5), ux = (a[0] - h[0]) / D, uy = (a[1] - h[1]) / D,
      m = (r.a * r.a - r.b * r.b + e * e) / (2 * e), q = Math.sqrt(Math.max(0, r.a * r.a - m * m)) * r.s;
      return [h, [h[0] + ux * m - uy * q, h[1] + uy * m + ux * q], [h[0] + ux * e, h[1] + uy * e]];};
    const arm = (J, l, a, ty) => {const s = add(J[0], cx, cy + ty), e = [s[0] + Math.cos(a[0] * rad) * l[0], s[1] + Math.sin(a[0] * rad) * l[0]]; return [s, e, [e[0] + Math.cos(a[1] * rad) * l[1], e[1] + Math.sin(a[1] * rad) * l[1]]];};
    return {...o, hip: add(o.hip, p.dx, p.dy), waist: add(o.waist, p.dx * .7 + p.lean * .3, p.dy), chest: add(o.chest, cx, cy), neck: add(o.neck, cx, cy), headP: add(o.headP, cx * 1.15, cy + p.head * .5), hr: (o.hr || 0) * .3 + p.hr + p.head * .35,
      eyes: p.eyes, mouth: p.mouth, fx: p.fx, look: p.look,
      legL: leg(o.legL, R.L, p.fL, tilt), legR: leg(o.legR, R.R, p.fR, -tilt), armL: arm(o.armL, R.aL, p.aL, -tilt * .8), armR: arm(o.armR, R.aR, p.aR, tilt * .8)};
  };
}

// springs for hair, tail and skirt
let nodes = {}, dtNow = .016;
export const setDt = v => { dtNow = v; }, resetSprings = () => { nodes = {}; };
live.lag = (id, pts, stiff = 1) => {
  const N = nodes[id] ||= pts.map(q => [q[0], q[1], 0, 0]);
  const steps = Math.max(1, Math.round(dtNow / .008)), h = dtNow / steps;
  return pts.map((q, i) => {const n = N[i], u = stiff === .5 ? .45 : i / (pts.length - 1), k = 900 * Math.pow(1 - u * .93, 2) + 55, c = 2 * Math.sqrt(k) * .42;
    if (i === 0 && stiff !== .5) {n[0] = q[0]; n[1] = q[1]; return q;}
    for (let s = 0; s < steps; s++) {n[2] += ((q[0] - n[0]) * k - n[2] * c) * h; n[3] += ((q[1] - n[1]) * k - n[3] * c) * h; n[0] += n[2] * h; n[1] += n[3] * h;}
    return [n[0], n[1]];});
};

