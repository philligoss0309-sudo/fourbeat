/**
 * STAGED, NOT LIVE: approved unique per-character background effects.
 * Ported to canvas from the approved Blender mockups in
 * /workspace/fourbeat-blender-vfx-mockups/unique-characters (fx_unique.py).
 * Coordinates are the mockup's 1328x1166 (2x the 664x583 desktop stage canvas), y down.
 * The seeded particle layouts are the exact values Python's random produced for the
 * mockup seeds (Ginger 31, Cherry 8, Sage 44, Cadence jag seeds), so placement matches.
 *  - Ginger, Rodeo Block Party: golden fireflies and tumbling straw.
 *  - Cherry, Velvet Encore Lounge: rising kiss hearts with camera-flash glints.
 *  - Sage, Moonlit Rooftop Cypher: night-breeze ribbons and drifting leaves.
 *  - Cadence, Final Bell Gym: comic one-two-three punch impacts with spiral rings.
 * Drawn behind crowd, dancer, notes and receptors. Each effect is on its own character only.
 */
export type UniqueFxCharacter = 'ginger' | 'cherry' | 'sage' | 'cadence';

const W = 1328;
const H = 1166;
const TAU = Math.PI * 2;
const INK = '1c0b2e';

/** Loop length in seconds, matching the mockup motion previews (96 frames). */
export const UNIQUE_FX_LOOP_SECONDS: Record<UniqueFxCharacter, number> = {
  ginger: 9.6,
  cherry: 12,
  sage: 9.6,
  cadence: 1.4,
};
/** Cadence holds each beat of the one-two-three: 220, 220, 260, 700 ms. */
const CADENCE_HOLDS = [0.22, 0.22, 0.26, 0.7] as const;

export function uniqueFxCharacter(character: string): UniqueFxCharacter | null {
  return character === 'ginger' || character === 'cherry' || character === 'sage' || character === 'cadence'
    ? character
    : null;
}

type Pt = readonly [number, number];
interface Op { z: number; seq: number; color: string; alpha: number; pts: Pt[] }

const GINGER_STRAW: ReadonlyArray<readonly [number, number, number, number, number, number]> = [[16.305512544511398,107.58543516754578,0.39283736155074256,2.148422977533305,1,29.403209845344144],[710.7617298650258,467.83116508677875,0.13959163537175368,3.0841472251098234,1,25.945999866183158],[181.3762803300672,362.0934088004854,0.4477509299372836,1.2961271424030938,1,19.417778314980843],[1022.8892191652725,573.7553966111788,0.3415332376845004,0.6469409097939232,2,22.378736668544114],[1268.3898602086015,166.47279986236836,0.2169260339166057,1.8375205053304888,1,29.444916759571147],[1113.7708202518095,253.76462222054238,0.20385781040508322,2.6276706042774225,2,18.364436574528767],[976.1408251634083,562.1422478636998,0.6511506871050149,0.6859951786293128,2,26.757819089365462],[257.3821780018175,425.36438440053087,0.219183232501851,0.13010414570773315,2,21.52047938117469],[759.4810207941272,329.72076255752864,0.6507579150510818,0.99392634420794,1,29.717169351809872],[1319.3760374677727,514.935350385256,0.30631313395820525,0.5538568889985187,2,19.1222856199961],[256.0265076621635,593.8075964887917,0.6013895375634087,2.1845613354966344,1,26.034881329462433],[378.2347030088591,223.7438576947311,0.8392305373523669,2.7799184877374863,1,23.457600492471542],[1063.1236934323704,307.38405954378743,0.7889144126216256,1.76456815248087,1,21.212307134169276],[1159.489115189153,423.1038053337236,0.9607744603910091,0.6317937858959055,1,26.56151702911947],[1134.2301431423796,326.0302959788583,0.4981476263078415,2.4769486290314386,2,28.32450354448561],[1303.3793874807202,334.79041839288135,0.5906849953388876,2.6846519028410274,2,19.655172031876432]];
const GINGER_FLIES: ReadonlyArray<readonly [number, number, number, number]> = [[335.6560768445704,470.87407033243863,0.9731544467001224,8.070164830225183],[983.8639262136911,513.9104779610091,0.9850326140960756,6.394778228921876],[73.5133323438856,282.47280471973454,0.282519962235111,5.7044532595019914],[49.007033304732275,134.032687203788,0.8651903913456601,5.199952480893328],[1135.2725739001291,182.45035287111452,0.19331536402303195,8.28290688593702],[420.86165309463786,169.00081326359577,0.4548513707408621,7.77973817328812],[251.03791540086212,569.7807878324463,0.40139869769617564,7.096159851391064],[1178.7509708934922,333.67530236389837,0.7170083956365918,6.867587933717848],[221.43258566306253,133.21823457583756,0.7831177290294784,7.979387318836068],[427.3896137888831,469.21825995891066,0.5797439424142754,5.6646884990336765],[1236.0917702061092,130.44995519296975,0.42487354731308424,5.562521017954055],[519.8870295437357,242.15442341695683,0.4255158818537468,7.844352165072065],[258.27596179214464,203.93981380105677,0.778828406851361,7.940441398002182],[1225.1707262487178,79.55286877421787,0.61471199116014,8.581566729369328],[372.67186015843504,179.8714662094509,0.813872350023011,6.455534136610175],[199.1487363200689,544.8261370205087,0.38415443679139205,5.7937764596938806],[966.8473789791078,264.9338789639304,0.6978688088013943,6.47302162981974],[991.4374636779229,99.11274444045895,0.24903281692278445,7.499700149703056],[232.12974503527636,356.39068096977644,0.9354238856741106,6.109418501205673],[953.0153315808034,80.00969071639975,0.4824753713161444,6.188581133132958],[632.3263449440747,63.30736960222584,0.00019860474194166589,6.518716939463673],[349.3492224584312,238.1576086994963,0.9125697780105984,7.317584315164858],[1046.5416521037819,520.8169406873046,0.23319664030551468,7.420780513955681],[1082.587317438949,380.74825865197187,0.3197318378825833,5.383994301269885],[272.0024113867013,171.23032434749462,0.3732021369506081,7.169768526924916],[1273.1736072693004,459.2831405949836,0.5193243990808618,8.433404423585312],[432.79649463347977,289.85679179071485,0.6772036493829038,7.216959562495291],[123.41938507261762,303.5298964583081,0.823483270187488,5.969233720275247],[1174.0012866236711,88.54092577096696,0.9546321139578232,7.736284402384643],[451.04320592964234,643.000432078885,0.796515260259481,5.246724704735819]];
const CHERRY_HEARTS: ReadonlyArray<readonly [number, number, number, number]> = [[153.4821656584774,0.9622950358343828,0.007579853919051573,28.39152153456055],[921.1286231070093,0.24744098492908506,0.05994771234975474,18.978555005889344],[306.36163253095265,0.4591337627723967,0.027187945868288568,24.404671183894376],[960.5470853474453,0.8305212736329717,0.005373937406435376,19.449476230304402],[77.36159860399232,0.2667674610031978,0.024459831777657426,32.13922170782094],[1029.3507329707068,0.11373092728079992,0.015501402361914765,33.84044554435029],[93.23177578178495,0.6201679619366842,0.0226323080544452,27.55602026062482],[1014.386625331063,0.6913005716059722,0.029854832099404323,27.344705945397997],[401.92231527211595,0.5815365449219398,0.008528278741262784,16.223096447099753],[1238.133980042011,0.488666830225436,0.01163123986789932,32.97484217096819],[283.1968879134532,0.7289414598373052,0.05285758112898629,20.427411374368376],[1021.1100070635957,0.8780765043655034,0.008098543953135496,29.521610687858804],[105.94629635626804,0.6901812576784687,0.04212872491346173,33.04999491001831],[1200.367849838609,0.5036214040516742,0.011858889300580901,17.85303749709608],[264.6959245073102,0.5097908203084482,0.004285249922330098,32.1611919721791],[1076.6113211988436,0.701294776387035,0.01319730178007592,19.633839393035917],[74.38801327177157,0.3432312773152538,0.016010537907624352,23.04463527977976],[1028.5592493196245,0.8343162067636538,0.053488062955552154,18.329768802906376],[215.92023436615167,0.1661816532354342,0.039790285461593654,33.52206504707809],[964.0738731801866,0.7664747399142047,0.01800268521151681,15.251134903221875],[351.44515671743386,0.3418159249156466,0.01020942117383738,23.276538671534652],[975.0882990074122,0.41010097834465864,0.026763201984981423,22.941269371827325]];
const SAGE_LEAVES: ReadonlyArray<readonly [number, number, number, number, number, number]> = [[591.5599531605069,0.5419720091045962,569.7735982723426,21.473319018736213,1.414718991468211,-2],[325.345971889123,0.5686891973674716,110.40459643779695,29.842269131481533,4.327980032585752,2],[1004.2028585527224,0.37842657112328093,294.2275824880987,28.67833479777331,2.0490715920055327,-2],[490.61266799662366,0.2827296153993901,145.89982875360135,26.154196940220395,3.6984008599562146,2],[1388.5208592470021,0.10771686541376935,427.0411194611242,32.57394471806212,0.21993240499066868,2],[138.73713018821798,0.4761064791447629,164.912519257919,20.820596602684677,4.694269827016802,-2],[62.90809547559876,0.9605715782694924,459.92906340592106,28.938064579141656,4.640790947374353,3],[1067.2426327375454,0.6534460470937047,248.1645158851312,30.626743648888873,3.9619140399318495,3],[1161.2414718172442,0.15058686758027584,341.5014605841934,32.90914509532478,4.628338025526896,2],[892.3333221882656,0.9733471336917295,494.75185793804405,22.891573773337676,0.05837020774210848,-2],[839.8951560482618,0.6038295823841571,385.24459096557564,22.94433124307779,5.933827566055412,3],[288.21998371005884,0.11151918292748253,255.08507809860222,30.73279119382151,3.8121782776883344,-2],[1446.4340193519233,0.7607140172122542,457.52081777108486,25.635234487912463,0.8965002226383066,3],[1064.5073529622218,0.005396832672037721,441.5802238444125,31.894674785691684,0.39621899236642405,-2],[9.758429812204593,0.27391238643523974,464.9786719817704,27.770654331857315,1.2103223042744358,-2],[404.5333787470603,0.960930898622313,208.3156992297655,19.908268451333818,3.2184645163244556,3],[477.7003037862795,0.7976510337565176,89.44221782598072,25.875927390145588,2.5205744446948777,2],[792.2080918406031,0.9428553614749281,93.87936799897005,22.530064954191044,5.928101998477499,3],[191.73201796169153,0.9257536712409951,288.7407732174188,23.832803568001708,2.7864045742948234,2],[1306.5203948189896,0.7706955830267418,217.98144718914298,26.467794366510475,5.186304656266365,-2],[50.19386446135493,0.2342285183076288,344.077501049207,26.0613288268753,5.429856316308903,3],[202.08368772514635,0.9438361261235957,200.78939455240598,22.24448231575619,3.7521741366127173,3],[163.41946254718445,0.9672698402809403,600.7042420097456,21.036664282750674,0.030093235075072326,2],[1358.2253352953455,0.6833114228386512,533.9846897313391,24.349286586437636,6.0484148390203085,3]];
const JAG: Record<string, readonly number[]> = { "3:11": [0.905667, 1.008846, 0.953184, 1.020784, 1.045259, 0.913106, 0.82474, 1.067494, 0.913367, 0.946866, 1.178432, 0.994053, 1.121126, 0.995271, 1.050065, 0.930123, 1.04855, 1.073609, 1.008345, 1.04825, 1.061708, 0.912806],"1:11": [0.868371, 1.069487, 1.094959, 0.951014, 0.998357, 0.989898, 1.054573, 1.057745, 0.853789, 0.905669, 1.120875, 0.986553, 1.094421, 0.900421, 0.980339, 1.044308, 0.902354, 1.089054, 1.144514, 0.906118, 0.829161, 1.008282], "2:9": [1.164172, 1.089565, 0.840358, 0.916974, 1.12078, 1.047194, 1.061103, 0.961627, 1.03814, 1.02136, 1.029233, 0.931677, 0.975041, 0.978706, 1.080284, 1.098964, 1.161782, 1.008835], "3:8": [0.905667, 1.008846, 0.953184, 1.020784, 1.045259, 0.913106, 0.82474, 1.067494, 0.913367, 0.946866, 1.178432, 0.994053, 1.121126, 0.995271, 1.050065, 0.930123], "2:11": [1.164172, 1.089565, 0.840358, 0.916974, 1.12078, 1.047194, 1.061103, 0.961627, 1.03814, 1.02136, 1.029233, 0.931677, 0.975041, 0.978706, 1.080284, 1.098964, 1.161782, 1.008835, 0.980148, 0.953648, 0.832933, 0.905489], "3:9": [0.905667, 1.008846, 0.953184, 1.020784, 1.045259, 0.913106, 0.82474, 1.067494, 0.913367, 0.946866, 1.178432, 0.994053, 1.121126, 0.995271, 1.050065, 0.930123, 1.04855, 1.073609], "4:8": [0.904977, 0.920633, 0.962581, 0.930994, 0.843945, 0.980318, 1.150464, 1.06009, 1.095459, 0.944386, 1.013205, 0.955337, 0.882159, 0.921237, 0.897184, 1.085495], "20:11": [1.14603, 1.037251, 1.095943, 1.080923, 0.913538, 1.027145, 1.14578, 1.074426, 1.026259, 0.933876, 0.968148, 1.098768, 0.857169, 0.963828, 1.162014, 0.98988, 0.895115, 0.963381, 1.147109, 0.967114, 0.973854, 1.025537], "21:9": [0.879382, 1.037953, 1.0486, 0.99582, 0.897765, 1.058527, 1.110828, 1.002491, 1.00183, 0.947211, 0.821145, 0.974209, 1.03073, 0.913853, 1.10575, 0.946451, 0.90377, 0.908467], "22:8": [1.164955, 0.928074, 0.828502, 1.099726, 0.886331, 0.924118, 1.054512, 0.969129, 1.140238, 0.946348, 1.165415, 0.96389, 1.036411, 1.086418, 1.066694, 1.08477], "40:11": [0.985098, 1.075574, 0.831465, 0.956485, 1.166245, 1.032864, 0.866214, 0.969678, 1.13671, 0.988152, 0.830308, 1.079236, 0.866755, 1.028253, 1.043049, 0.992133, 1.166315, 0.93531, 1.037708, 0.922721, 1.167615, 0.928961], "41:9": [0.957167, 0.946144, 0.879773, 1.082767, 1.028058, 1.038027, 1.019101, 0.976709, 1.083385, 1.015286, 1.101235, 1.032316, 1.122147, 0.987879, 0.875818, 0.929967, 1.080341, 0.933502], "42:8": [1.050194, 0.905002, 0.919011, 0.944642, 1.08513, 1.03534, 1.141185, 0.917388, 0.971892, 0.905959, 0.89871, 1.001071, 0.829553, 0.939768, 1.053958, 1.008988], "4:9": [0.904977, 0.920633, 0.962581, 0.930994, 0.843945, 0.980318, 1.150464, 1.06009, 1.095459, 0.944386, 1.013205, 0.955337, 0.882159, 0.921237, 0.897184, 1.085495, 1.118411, 1.06133], "5:8": [1.044245, 1.048357, 1.10627, 1.08849, 1.086363, 1.084465, 0.830442, 0.993125, 1.159608, 1.029795, 1.144324, 0.922641, 0.988865, 0.949315, 1.015754, 1.014788]};

const HEART: Pt[] = Array.from({ length: 40 }, (_, i) => {
  const a = (i * TAU) / 40;
  return [Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16] as Pt;
});
const LEAF: Pt[] = [[-1, 0], [-0.6, -0.34], [-0.1, -0.5], [0.45, -0.34], [1, 0], [0.45, 0.34], [-0.1, 0.5], [-0.6, 0.34]];

function pmod(a: number, m: number): number {
  return ((a % m) + m) % m;
}

class Scene {
  ops: Op[] = [];
  private seq = 0;
  poly(pts: Pt[], hex: string, alpha: number, z: number): void {
    this.ops.push({ z, seq: this.seq++, color: hex, alpha: Math.round(alpha * 100) / 100, pts });
  }
  disc(x: number, y: number, r: number, hex: string, alpha: number, z: number, n = 14): void {
    const pts: Pt[] = [];
    for (let t = 0; t < n; t++) pts.push([x + r * Math.cos((t * TAU) / n), y + r * Math.sin((t * TAU) / n)]);
    this.poly(pts, hex, alpha, z);
  }
  star(x: number, y: number, r: number, inner: number, points: number, hex: string, alpha: number, z: number, rot = -Math.PI / 2): void {
    const pts: Pt[] = [];
    for (let i = 0; i < points * 2; i++) {
      const a = rot + (i * Math.PI) / points;
      const rr = i % 2 === 0 ? r : inner;
      pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]);
    }
    this.poly(pts, hex, alpha, z);
  }
  ribbon(pts: Pt[], width: number, hex: string, alpha: number, z: number): void {
    const top: Pt[] = [];
    const bot: Pt[] = [];
    const n = pts.length - 1;
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i]!;
      const [ax, ay] = pts[Math.max(i - 1, 0)]!;
      const [bx, by] = pts[Math.min(i + 1, n)]!;
      const dx = bx - ax;
      const dy = by - ay;
      const L = Math.hypot(dx, dy) || 1;
      const w = width * Math.sin(Math.PI * (0.04 + (0.92 * i) / n));
      top.push([x - (dy / L) * w, y + (dx / L) * w]);
      bot.push([x + (dy / L) * w, y - (dx / L) * w]);
    }
    for (let i = 0; i < n; i++) this.poly([top[i]!, top[i + 1]!, bot[i + 1]!, bot[i]!], hex, alpha, z);
  }
}

function xf(shape: readonly Pt[], x: number, y: number, s: number, a: number, sx = 1): Pt[] {
  const c = Math.cos(a);
  const n = Math.sin(a);
  return shape.map(([u, v]) => [x + (u * sx * c - v * n) * s, y + (u * sx * n + v * c) * s] as Pt);
}

/** t is the loop fraction in [0, 1). */
function ginger(sc: Scene, t: number): void {
  GINGER_STRAW.forEach(([x0, y0, ph, a0, spin, L]) => {
    const x = pmod(x0 + t * (W + 100), W + 100) - 50;
    const y = y0 + 26 * Math.sin(TAU * (2 * t + ph));
    const a = a0 + TAU * t * spin;
    const layers: Array<[number, string, number]> = [[5.5, INK, 1], [3.0, 'd99a3c', 2]];
    for (const [w, c, z] of layers) {
      sc.poly(xf([[-L - (w - 3), 0], [0, -w], [L + (w - 3), 0], [0, w]], x, y, 1, a), c, 0.85, z);
    }
  });
  GINGER_FLIES.forEach(([bx, by, ph, r]) => {
    const x = bx + 34 * Math.sin(TAU * (t + ph)) + 12 * Math.sin(TAU * (3 * t + ph));
    const y = by + 24 * Math.cos(TAU * (2 * t + ph));
    const glow = 0.5 + 0.5 * Math.sin(TAU * (2 * t + ph * 3));
    if (glow > 0.25) {
      sc.disc(x, y, r * 3.0, 'ff9a2e', 0.1 + 0.1 * glow, 3, 24);
      sc.disc(x, y, r * 1.9, 'ffc23d', 0.22 + 0.18 * glow, 4, 24);
    }
    sc.disc(x, y, r + 1.5, INK, 0.7, 5, 16);
    sc.disc(x, y, r, glow > 0.25 ? 'ffd34a' : 'b9822c', 1, 6, 16);
    sc.disc(x - r * 0.15, y - r * 0.15, r * 0.5, 'fff6c2', 0.35 + 0.65 * glow, 7, 12);
  });
}

function cherry(sc: Scene, t: number): void {
  const palette: Array<[string, string]> = [['ff2f6d', 'ff9dbb'], ['e0143c', 'ff7a8c'], ['ff77b0', 'ffd0e4']];
  CHERRY_HEARTS.forEach(([bx, ph, jit, s], i) => {
    const span = H * 0.66;
    const y = H * 0.68 - pmod(Math.floor(i / 2) / 11 + jit + t, 1) * span;
    const x = bx + 30 * Math.sin(TAU * (2 * t + ph));
    const a = 0.28 * Math.sin(TAU * (t * 2 + ph));
    const [col, hi] = palette[i % 3]!;
    const fade = Math.min(1, (y - 10) / 110);
    if (fade <= 0.05) return;
    sc.poly(xf(HEART, x, y, s + 4.5, a), '2e0414', fade, 1);
    sc.poly(xf(HEART, x, y, s, a), col, fade, 2);
    sc.poly(xf(HEART, x - s * 0.36, y - s * 0.3, s * 0.26, a - 0.5, 0.6), hi, fade, 3);
  });
  const k = Math.round(t * 32); // staggered flash glints, upper corners
  const spots: Array<[number, number]> = [[0.1, 0.12], [0.89, 0.2], [0.2, 0.34], [0.8, 0.08], [0.07, 0.27], [0.93, 0.38]];
  spots.forEach(([fx, fy], j) => {
    const age = pmod(k - Math.floor((j * 8) / 3) * 2, 16);
    if (age < 3 || j === Math.floor(k / 8) % 6) {
      const r = age < 3 ? [46, 34, 20][Math.min(age, 2)]! : 26;
      const x = fx * W;
      const y = fy * H;
      sc.star(x, y, r + 7, r * 0.2 + 4, 4, '2e0414', 0.8, 8);
      sc.star(x, y, r, r * 0.15, 4, 'ffe9b8', 1, 9);
      sc.star(x, y, r * 0.5, r * 0.12, 4, 'ffffff', 1, 10);
    }
  });
}

/** Cubic segment used by the curling Sage ribbons. */
function sageBez(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number, skipFirst: boolean): Pt[] {
  const pts: Pt[] = [];
  for (let i = skipFirst ? 1 : 0; i < n; i++) {
    const u = i / (n - 1);
    const v = 1 - u;
    pts.push([
      v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
      v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1],
    ]);
  }
  return pts;
}

/** Tapered flame stroke: pointed tail, fuller curl at the head. */
function sageStroke(sc: Scene, pts: Pt[], width: number, hex: string, alpha: number, z: number): void {
  const top: Pt[] = [];
  const bot: Pt[] = [];
  const n = pts.length - 1;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    const [ax, ay] = pts[Math.max(i - 1, 0)]!;
    const [bx, by] = pts[Math.min(i + 1, n)]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const u = i / n;
    const env = Math.sin(Math.PI * u) ** 0.7 * (0.55 + 0.7 * u);
    const w = width * env;
    top.push([x - (dy / len) * w, y + (dx / len) * w]);
    bot.push([x + (dy / len) * w, y - (dx / len) * w]);
  }
  for (let i = 0; i < n; i++) sc.poly([top[i]!, top[i + 1]!, bot[i + 1]!, bot[i]!], hex, alpha, z);
}

/** One curling ribbon, same brush-curl language as Sage's painted pink and mint ribbons. */
function sageCurlPath(cx: number, cy: number, length: number, rot: number, flip: number): Pt[] {
  const L = length;
  const body = sageBez([0, 0.22 * L], [0.02 * L, -0.04 * L], [0.36 * L, -0.26 * L], [0.24 * L, -0.46 * L], 36, false);
  const tip = sageBez([0.24 * L, -0.46 * L], [0.12 * L, -0.68 * L], [-0.30 * L, -0.60 * L], [-0.16 * L, -0.32 * L], 26, true);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [...body, ...tip].map(([x, y]) => {
    const xf = x * flip;
    return [cx + xf * c - y * s, cy + xf * s + y * c] as Pt;
  });
}

function sage(sc: Scene, t: number): void {
  // Curling pink and mint ribbons replace the thin pale breeze streaks. Drifting leaves below are unchanged.
  // [baseY, phase, speed, length, tilt, flip, kind]  kind 0 = pink, 1 = mint
  const curls: Array<[number, number, number, number, number, number, 0 | 1]> = [
    [230, 0.0, 1, 280, 0.12, 1, 0],
    [340, 0.37, 1, 250, -0.16, -1, 1],
    [430, 0.71, 1, 270, 0.18, 1, 0],
    [290, 0.55, 1, 240, -0.08, -1, 1],
  ];
  curls.forEach(([y0, ph, sp, length, tilt, flip, kind]) => {
    const x = pmod(t * sp + ph, 1) * (W + 560) - 280;
    const y = y0 + 16 * Math.sin(TAU * (t + ph));
    const rot = tilt + 0.08 * Math.sin(TAU * (t * 0.5 + ph));
    const pts = sageCurlPath(x, y, length, rot, flip);
    const body = kind === 0 ? 'f02a84' : '62b288';
    const hi = kind === 0 ? 'ffb0d8' : 'b4e4c2';
    sageStroke(sc, pts, 34, body, 0.7, 1);
    sageStroke(sc, pts.slice(5, -3), 11, hi, 0.86, 2);
  });
  const palette: Array<[string, string]> = [['5fbf6a', 'b7ee9a'], ['2f9c8c', '86dcc8'], ['93c94f', 'def29a']];
  SAGE_LEAVES.forEach(([x0, ph, y0, s, a0, spin], i) => {
    const x = pmod(x0 + t * (W + 120), W + 120) - 60;
    const y = y0 + 40 * Math.sin(TAU * (t + ph)) + 14 * Math.sin(TAU * (3 * t + ph));
    const a = a0 + TAU * t * spin;
    const flip = 0.45 + 0.55 * Math.abs(Math.cos(TAU * (2 * t + ph)));
    const [col, hi] = palette[i % 3]!;
    sc.poly(xf(LEAF, x, y, s + 4, a, flip), '062019', 1, 4);
    sc.poly(xf(LEAF, x, y, s, a, flip), col, 1, 5);
    sc.poly(xf([[-0.8, 0], [-0.2, -0.3], [0.45, -0.2], [0.85, 0]], x, y, s, a, flip), hi, 1, 6);
    sc.ribbon(xf([[-1.45, 0.06], [-0.8, 0], [0.0, 0], [0.75, 0]], x, y, s, a, flip), 1.8, '062019', 1, 7);
  });
}

function jag(sc: Scene, x: number, y: number, r: number, inner: number, n: number, hex: string, z: number, rot: number, seed: number): void {
  const f = JAG[`${seed}:${n}`]!;
  const pts: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const rr = (i % 2 === 0 ? r : inner) * f[i]!;
    pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]);
  }
  sc.poly(pts, hex, 1, z);
}

/** age 0 = hit, 1 = opening, 2 = leftover ticks. */
function impact(sc: Scene, x: number, y: number, R: number, age: 0 | 1 | 2, seed: number, z: number): void {
  if (age === 0) {
    jag(sc, x, y, R * 0.86, R * 0.46, 11, '22041a', z, 0.2, seed);
    jag(sc, x, y, R * 0.74, R * 0.4, 11, 'ff3d9a', z + 1, 0.2, seed);
    jag(sc, x, y, R * 0.5, R * 0.28, 9, 'ffe45c', z + 2, 0.5, seed + 1);
    jag(sc, x, y, R * 0.28, R * 0.16, 8, 'ffffff', z + 3, 0.1, seed + 2);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10 + 0.18;
    const [d0, d1] = ({ 0: [0.95, 1.22], 1: [0.62, 1.22], 2: [1.06, 1.34] } as const)[age];
    const wid = R * (age < 2 ? 0.05 : 0.03);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const shape = (g: number, w: number): Pt[] => [
      [x + c * (R * d0 - g), y + s * (R * d0 - g)],
      [x + (c * R * (d0 + d1)) / 2 - s * w, y + (s * R * (d0 + d1)) / 2 + c * w],
      [x + c * (R * d1 + g), y + s * (R * d1 + g)],
      [x + (c * R * (d0 + d1)) / 2 + s * w, y + (s * R * (d0 + d1)) / 2 - c * w],
    ];
    const fade = age < 2 ? 1 : 0.6;
    sc.poly(shape(6, wid + 5), '22041a', fade, z + 4);
    sc.poly(shape(0, wid), ['ff3d9a', 'ffffff', 'ffe45c'][i % 3]!, fade, z + 5);
  }
  if (age === 1) {
    // hollow cel ring with a spiral, her glasses motif
    for (const [rr, col, w] of [[R * 0.52, '22041a', 17], [R * 0.52, 'ff3d9a', 10]] as Array<[number, string, number]>) {
      for (let i = 0; i < 40; i++) {
        const a0 = (i * TAU) / 40;
        const a1 = ((i + 1) * TAU) / 40;
        const q = (ang: number, sgn: number): Pt => [x + (rr + (sgn * w) / 2) * Math.cos(ang), y + (rr + (sgn * w) / 2) * Math.sin(ang)];
        sc.poly([q(a0, 1), q(a1, 1), q(a1, -1), q(a0, -1)], col, 1, z + (w > 10 ? 6 : 7));
      }
    }
    const sp: Pt[] = [];
    for (let i = 0; i < 64; i++) sp.push([x + (4 + i * R * 0.0048) * Math.cos(i * 0.2), y + (4 + i * R * 0.0048) * Math.sin(i * 0.2)]);
    sc.ribbon(sp, 9, '22041a', 1, z + 8);
    sc.ribbon(sp, 5, 'ffe45c', 1, z + 9);
  }
}

/** f = 0..3: jab (left), cross (right), hook (left, big), fade. */
function cadence(sc: Scene, f: number): void {
  const A: [number, number, number] = [W * 0.15, H * 0.16, 105];
  const B: [number, number, number] = [W * 0.84, H * 0.2, 118];
  const C: [number, number, number] = [W * 0.2, H * 0.3, 150];
  if (f === 0) impact(sc, ...A, 0, 1, 1);
  if (f === 1) { impact(sc, ...A, 1, 1, 1); impact(sc, ...B, 0, 2, 20); }
  if (f === 2) { impact(sc, ...A, 2, 1, 1); impact(sc, ...B, 1, 2, 20); impact(sc, ...C, 0, 3, 40); }
  if (f === 3) { impact(sc, ...B, 2, 2, 20); impact(sc, ...C, 1, 3, 40); }
}

export function cadenceBeat(seconds: number): number {
  let t = pmod(seconds, UNIQUE_FX_LOOP_SECONDS.cadence);
  for (let i = 0; i < CADENCE_HOLDS.length; i++) {
    if (t < CADENCE_HOLDS[i]!) return i;
    t -= CADENCE_HOLDS[i]!;
  }
  return 3;
}

function rgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Build the effect geometry for a character at a loop fraction (cadence: beat 0..3). Exported for tests. */
export function uniqueFxOps(character: UniqueFxCharacter, t: number): Op[] {
  const sc = new Scene();
  if (character === 'ginger') ginger(sc, t);
  else if (character === 'cherry') cherry(sc, t);
  else if (character === 'sage') sage(sc, t);
  else cadence(sc, t);
  return sc.ops.sort((a, b) => a.z - b.z || a.seq - b.seq);
}

function turnsLeft(pts: readonly Pt[]): boolean {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    const [u, v] = pts[(i + 1) % pts.length]!;
    area += x * v - u * y;
  }
  return area < 0;
}

/** Draw the character's effect for the given clock (seconds) onto a w x h stage canvas. */
export function drawUniqueFx(ctx: CanvasRenderingContext2D, w: number, h: number, character: UniqueFxCharacter, seconds: number): void {
  const t = character === 'cadence' ? cadenceBeat(seconds) : pmod(seconds, UNIQUE_FX_LOOP_SECONDS[character]) / UNIQUE_FX_LOOP_SECONDS[character];
  const ops = uniqueFxOps(character, t);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.scale(w / W, h / H);
  // Neighbors in one color are one fill: a ribbon is 60 pieces, and phones pay for each fill.
  for (let i = 0; i < ops.length; ) {
    const { color, alpha, z } = ops[i]!;
    ctx.fillStyle = rgba(color, alpha);
    ctx.beginPath();
    for (; i < ops.length && ops[i]!.color === color && ops[i]!.alpha === alpha && ops[i]!.z === z; i++) {
      // All wound the same way, so pieces that touch or overlap never cancel out.
      const { pts } = ops[i]!;
      const flip = turnsLeft(pts);
      for (let k = 0; k < pts.length; k++) {
        const [x, y] = pts[flip ? pts.length - 1 - k : k]!;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();
}
