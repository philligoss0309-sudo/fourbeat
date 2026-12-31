// From the "Neon cast in gameplay" mock-up: phone-charm versions of the cast, big heads and tiny bodies, in the same open tubes.
const {sin, cos, abs, floor, PI} = Math, cache = {}, P = d => cache[d] ||= new Path2D(d);
const el = (x, y, a, b = a) => `M${x - a},${y}a${a},${b} 0 1,0 ${2 * a},0a${a},${b} 0 1,0 ${-2 * a},0Z`;
const oct = (x, y, r) => 'M' + [...Array(8)].map((_, i) => `${(x + cos(i * PI / 4 + .39) * r).toFixed(1)},${(y + sin(i * PI / 4 + .39) * r).toFixed(1)}`).join('L') + 'Z';
const swirl = (x, y, r) => 'M' + [...Array(22)].map((_, i) => `${(x + cos(i * .62) * r * i / 21).toFixed(1)},${(y + sin(i * .62) * r * i / 21).toFixed(1)}`).join('L');
const HEAD = 'M-31,-62C-31,-84 -17,-91 0,-91C17,-91 31,-84 31,-62C31,-45 17,-36 0,-36C-17,-36 -31,-45 -31,-62Z';
// each part: [path, colour, width, hides what is behind it, 'm' to draw it mirrored too]
const K = {
  neon: {c: ['#ff2f8e', '#1fe3ff', '#9a5cff', '#d9ff3a'], back: [['M-27,-78C-54,-92 -62,-58 -50,-28C-44,-36 -40,-44 -38,-54C-36,-62 -32,-68 -27,-70Z', 0, 3.2, 1, 'm'], ['M-36,-76C-51,-72 -53,-52 -48,-40', 1, 2.4, 0, 'm']], top: [['M-31,-62C-24,-66 -20,-72 -18,-78C-12,-70 -4,-67 3,-68C8,-70 11,-74 12,-79C17,-71 24,-66 31,-62', 0, 3], ['M-33,-64C-35,-100 35,-100 33,-64', 2, 3.4], [el(-33, -58, 5.5, 8), 1, 3, 1, 'm']], body: ['M-12,-37H12L19,-13H-19Z', 0], trim: [['M-10,-34L0,-24L10,-34', 1, 2.6], ['M-7,-13L-5,-24M7,-13L5,-24', 1, 2]], boot: 3},
  ginger: {c: ['#ff7a1a', '#ffc93d', '#2a8bff', '#ffc93d'], back: [['M10,-86C26,-108 58,-92 52,-58C50,-44 44,-34 36,-30C40,-46 38,-60 30,-68Z', 1, 3.2, 1], ['M28,-90C44,-86 46,-66 43,-46', 0, 2.4]], top: [['M-31,-62C-26,-74 -14,-76 0,-76C14,-76 26,-74 31,-62', 1, 3], ['M-27,-86Q0,-94 27,-86L25,-72Q12,-70 4,-73Q0,-76 -4,-73Q-12,-70 -25,-72Z', 2, 3.4, 1], ['M-18,-82L-13,-77M10,-83L15,-78', 1, 2]], body: ['M-13,-37H13L15,-14H-15Z', 1], trim: [['M-14,-22H14', 2, 3], ['M-7,-37V-24M7,-37V-24', 0, 2.2]], boot: 0},
  cherry: {c: ['#ff2244', '#ffe6cf', '#ff7fa6', '#ff2244'], back: [['M-32,-66C-40,-50 -38,-36 -29,-31C-24,-34 -24,-40 -24,-44M32,-66C40,-50 38,-36 29,-31C24,-34 24,-40 24,-44', 0, 3.2]], top: [['M-31,-60C-30,-72 -20,-76 -16,-76C-14,-70 -8,-68 0,-68C8,-68 14,-70 16,-76C20,-76 30,-72 31,-60', 0, 3], ['M0,-94C-8,-106 -20,-104 -18,-94C-20,-84 -8,-82 0,-94C8,-106 20,-104 18,-94C20,-84 8,-82 0,-94Z', 1, 3, 1], [el(30, -82, 5), 0, 2.8, 1], [el(38, -76, 5), 0, 2.8, 1], ['M30,-87Q36,-98 40,-96Q38,-88 38,-81', 3, 2]], body: ['M-9,-37H9L22,-14Q17,-8 11,-14Q5,-8 0,-14Q-5,-8 -11,-14Q-17,-8 -22,-14Z', 0], trim: [['M-13,-26Q0,-22 13,-26', 1, 2.4]], boot: 0},
  sage: {c: ['#2dffb0', '#ff4fa8', '#ffd24a', '#ffd24a'], back: [['M14,-16C40,-10 46,-30 38,-44C35,-49 29,-45 32,-40C37,-30 30,-22 15,-25Z', 0, 3, 1]], top: [['M-31,-62C-24,-72 -12,-70 -6,-77C0,-69 16,-69 31,-62', 0, 3], ['M-28,-76L-31,-104L-10,-90', 0, 3.4, 1, 'm'], ['M-25,-84L-26,-95L-18,-89', 1, 2.2, 0, 'm'], ['M-22,-50L-36,-53M-22,-46L-35,-44', 2, 1.8, 0, 'm']], body: ['M-11,-37H11L12,-26C24,-20 21,-6 15,-4H-15C-21,-6 -24,-20 -12,-26Z', 0], trim: [['M-12,-27H12', 1, 3]], boot: 2},
  cadence: {c: ['#ff2d7e', '#ff1f3a', '#f4f0ff', '#8a5cff'], back: [['M-38,-46C-44,-98 -16,-101 0,-101C16,-101 44,-98 38,-46C30,-36 -30,-36 -38,-46Z', 3, 3.4, 1]], top: [['M-31,-60C-28,-78 -12,-80 0,-72C12,-80 28,-78 31,-60', 2, 2.6]], body: ['M-14,-37H14L15,-14H-15Z', 3], trim: [['M0,-36V-20M-5,-31H5', 2, 2.4]], boot: 0, glove: 1},
  drifa: {c: ['#56d4ff', '#f2fbff', '#ffe08a', '#7a9cff'], back: [['M-31,-70C-46,-52 -44,-30 -38,-18L-30,-26L-26,-16L-22,-34M31,-70C46,-52 44,-30 38,-18L30,-26L26,-16L22,-34', 2, 3]], top: [['M-31,-60L-18,-74L-4,-70L0,-76L4,-70L18,-74L31,-60', 2, 2.8], ['M-24,-82L-26,-101L-13,-91L0,-111L13,-91L26,-101L24,-82Q0,-90 -24,-82Z', 0, 3.4, 1], ['M-13,-47L-16,-40M13,-47L16,-40M-13,-65V-70M13,-65V-70', 3, 2.4]], body: ['M-15,-37H15L13,-14H-13Z', 0], trim: [['M-13,-20H13', 1, 3], ['M0,-24V-16M-3.5,-22L3.5,-18M3.5,-22L-3.5,-18', 2, 1.8]], boot: 3}};
export const strapColors = who => K[who].c;
export const charmHeight = who => who === 'drifa' ? 114 : 104;
export function chibi(g, who, beat, still) {
  const k = K[who], C = k.c, B = still ? 0 : beat, up = still ? 0 : abs(sin(B * PI)), side = floor(B) % 2 ? 1 : -1, sq = still ? 1 : 1 - .09 * Math.exp(-(B - floor(B)) * 7);
  // once: a path that changes every frame, so it is not worth keeping
  const draw = ([d, c, w, hide, m], once) => { const p = once === true ? new Path2D(d) : P(d); for (const q of m ? [1, -1] : [1]) { g.save(); g.scale(q, 1); if (hide) { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(p); g.globalCompositeOperation = 'source-over'; } g.strokeStyle = typeof c === 'number' ? C[c] : c; g.lineWidth = w; g.stroke(p); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = w * .28; g.stroke(p); g.restore(); } };
  const all = l => { for (const p of l) draw(p); };
  g.save(); g.lineCap = g.lineJoin = 'round';
  g.scale(2 - sq, sq); g.save(); const tilt = still ? 0 : sin(B * PI / 2) * .1; g.translate(0, -36); g.rotate(tilt); g.translate(0, 36); all(k.back); g.restore();
  for (const q of [-1, 1]) { const lift = q === side ? up * 6 : 0; draw([`M${q * 8 - 5},-15V${-6 - lift}Q${q * 8 - 6 + q},${1 - lift} ${q * 8},${1 - lift}Q${q * 8 + 6 + q},${1 - lift} ${q * 8 + 5},${-6 - lift}V-15`, k.boot, 3, 1], true); }
  draw([k.body[0], k.body[1], 3.2, 1]); all(k.trim);
  g.save(); g.translate(0, -36); g.rotate(tilt); g.translate(0, 36); draw([HEAD, who === 'drifa' || who === 'cadence' ? 1 : k.body[1], 3.2, 1]);
  const blink = !still && B % 8 > 7.7;
  if (who === 'cadence') for (const q of [-1, 1]) { draw([el(q * 13, -56, 10), 0, 2.8]); draw([swirl(q * 13, -56, 7), 1, 1.8]); }
  else for (const q of [-1, 1]) if (blink) draw([`M${q * 13 - 5},-55q5,5 10,0`, 1, 2.6]); else { g.fillStyle = '#fff'; g.fill(P(el(q * 13, -56, 4.6, 6.8))); g.fillStyle = '#0a0616'; g.fill(P(el(q * 13 + 1.4, -58.5, 1.7, 2.2))); draw([el(q * 13, -56, 5.4, 7.6), who === 'cherry' ? 0 : 1, 1.6]); }
  for (const q of [-1, 1]) draw([`M${q * 23 - 3},-46h6`, '#ff7fb4', 2.6]);
  draw([who === 'sage' ? 'M-5,-47q2.5,4 5,0q2.5,4 5,0' : who === 'cadence' ? 'M-4,-43h8' : 'M-4,-47q4,6 8,0', 0, 2.3]);
  all(k.top); g.restore();
  for (const q of [-1, 1]) { const a = q === side ? -.5 - up * .45 : .5 - up * .25; g.save(); g.translate(q * 14, -30); g.scale(q, 1); g.rotate(a); draw(['M0,-4H15a4,4 0 0,1 0,8H0', who === 'drifa' ? 0 : k.body[1], 2.8, 1]); draw([k.glove !== undefined ? oct(24, 0, 9) : el(21, 0, 4.6), k.glove ?? 1, 2.8, 1]); g.restore(); }
  g.restore();
}
