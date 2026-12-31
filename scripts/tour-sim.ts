/**
 * Plays whole tours with simulated players, on the real charts, through the game's own scoring code.
 *   npm run sim:tour                    win rates by difficulty and player
 *   npm run sim:tour -- --detail hard   stops, dancers, headliners and upgrades for one difficulty
 *   npm run sim:tour -- --density       notes per second, the source of TRACK_HEAT and USUAL_DENSITY
 * Options: --tours 600 (per row), --players 1,2,3 (notes missed, in percent), --only hard, --loose 1.5 (sloppier timing),
 * --wrong 0.8 (share of misses that hit a wrong lane), --moves 1.5 (Swipes, Slams and Glides missed that much more often than notes),
 * --plain (no Swipes, Slams or Glides). Run one difficulty per process to use several cores.
 * The players are guesses. Use this to compare settings, not to promise what real people will score.
 */
import { readFileSync } from 'node:fs';
import { CHARACTER_LIST, type CharacterId } from '../src/dancers/characters';
import { chartFromAccents } from '../src/songs/chart';
import { builtInNotes } from '../src/songs/charts';
import { Run } from '../src/rules/game';
import { placeMoves } from '../src/rules/moves';
import type { SwipeDir } from '../src/rules/swipes';
import { mulberry32 } from '../src/rules/prng';
import { TRACK_LIST, buildTrack } from '../src/songs/tracks';
import { DIFFICULTIES, type Difficulty, type Note, type TrackId } from '../src/rules/types';
import { UPGRADES, type TourStats, type UpgradeId } from '../src/tour/catalog';
import { Fight, bossesFor } from '../src/tour/fight';
import { TourRules } from '../src/tour/rules';
import { beginSong, finishSong, newTour, pick, type TourRun } from '../src/tour/run';
import { parseVocalChartNotes } from '../src/versions/v15';

const args = process.argv.slice(2);
const option = (name: string): string | undefined => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
/** Share of misses that are a press in the wrong lane, which also costs groove. */
const WRONG_LANE = Number(option('--wrong') ?? 0.35);
/** Above 1: sloppier timing for the same number of misses. */
const LOOSE = Number(option('--loose') ?? 1);

/** How much more often a move is missed than a plain note. */
const MOVES = Number(option('--moves') ?? 1);
const PLAIN = args.includes('--plain');

/** Everything unlocked, or a first-time player. */
const VETERAN: TourStats = { tours: 20, wins: 5, stopsCleared: 60, bestStop: 7, headliners: 8, perfects: 9999, cleanStops: 5 };
const NEWCOMER: TourStats = { tours: 1, wins: 0, stopsCleared: 0, bestStop: 0, headliners: 0, perfects: 0, cleanStops: 0 };

const charts = new Map<string, Note[]>();
function chartOf(id: TrackId, difficulty: Difficulty): Note[] {
  const key = `${id}|${difficulty}`;
  let notes = charts.get(key);
  if (!notes) {
    const track = buildTrack(id);
    const file = track.chartSrc?.replace(/^\.\//, 'public/').replace(/\?.*/, '');
    const authored = file ? parseVocalChartNotes(JSON.parse(readFileSync(file).toString('utf8')), difficulty) : [];
    notes = authored.length > 0 ? authored : builtInNotes(track, difficulty) ?? chartFromAccents(track.accents, difficulty, `synth:${id}`, track.bpm);
    charts.set(key, notes);
  }
  return notes;
}

/** Same cut as startSynth() in main.ts. */
function sectionNotes(run: TourRun): Note[] {
  const { trackId, start, end } = run.stops[run.stop]!;
  const cut = chartOf(trackId, run.difficulty)
    .filter((n) => n.time >= (start > 0 ? start + 1.4 : 0) && n.time <= end - 0.8)
    .map((n) => ({ time: n.time, lane: n.lane, judged: false, skipped: false, ...(n.hold ? { hold: n.hold } : {}) }));
  const track = buildTrack(trackId);
  return PLAIN ? cut : placeMoves(cut, { id: trackId, bpm: track.bpm, firstBeat: track.firstBeatOffset }, run.difficulty);
}

const density = new Map<Difficulty, number>();
function usualDensity(difficulty: Difficulty): number {
  let value = density.get(difficulty);
  if (value === undefined) {
    let notes = 0;
    let seconds = 0;
    for (const id of TRACK_LIST) {
      const chart = chartOf(id, difficulty);
      notes += chart.length;
      seconds += chart[chart.length - 1]!.time - chart[0]!.time;
    }
    density.set(difficulty, (value = notes / seconds));
  }
  return value;
}

/** `mixed` is the everyday player: goes for safety about half the time, and for whatever looks fun otherwise. */
type Style = 'careful' | 'mixed' | 'random' | 'points';
const CAREFUL: readonly UpgradeId[] = [
  'iron-mic', 'velvet-rope', 'crowd-surf', 'metronome', 'double-guard', 'water-break', 'merch-table', 'encore-energy', 'second-wind',
  'steady-hands', 'clean-exit', 'safety-catch', 'backstage-pass', 'long-set', 'spotlight', 'on-the-one', 'big-finish', 'fever-pitch',
  'edge-walker', 'top-billing', 'hot-lane', 'double-dare', 'glass-heels', 'no-net',
];
const CAREFUL_GUESTS: readonly CharacterId[] = ['sage', 'cadence', 'drifa', 'neon', 'cherry', 'ginger'];

function choose(run: TourRun, style: Style, rand: () => number): string {
  const ids = run.offer!.ids as string[];
  if (style === 'random' || (style === 'mixed' && rand() < 0.5)) return ids[Math.floor(rand() * ids.length)]!;
  const order = (run.offer!.kind === 'guest' ? CAREFUL_GUESTS : CAREFUL) as readonly string[];
  const ranked = [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return style === 'points' ? ranked[ranked.length - 1]! : ranked[0]!;
}

export interface Player {
  /** Share of notes missed on a chart of usual density. */
  miss: number;
  /** Spread of hit timing, seconds. */
  spread: number;
}

function gauss(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

/** One song. Busy moments cause more misses, misses come in small clumps, and some are wrong-lane presses. */
function playSong(run: TourRun, player: Player, rand: () => number) {
  const stop = run.stops[run.stop]!;
  const boss = bossesFor(run)[run.stop] ?? null;
  const seed = (run.seed * 31 + run.stop) >>> 0;
  const fight = boss ? new Fight(boss, stop.start, stop.end, seed) : null;
  const rules = new TourRules({
    lead: run.lead, guest: run.guest, upgrades: run.upgrades, hotLane: run.hotLane, difficulty: run.difficulty, stop: run.stop,
    headliner: run.stop === run.stops.length - 1 ? run.headliner : null, startGroove: run.groove, startCombo: run.combo,
    secondWindUsed: run.secondWindUsed, start: stop.start, end: stop.end, seed, fight,
  });
  const game = new Run();
  game.rules = rules;
  const notes = sectionNotes(run);
  game.load(notes, { bpm: 120, duration: stop.end, difficulty: run.difficulty, mode: 'synth' });
  const usual = usualDensity(run.difficulty);
  const presses: { at: number; lane: number; until: number; swipe?: SwipeDir; bead?: boolean }[] = [];
  let shaken = 0;
  let from = 0;
  for (let i = 0; i < notes.length; i += 1) {
    const note = notes[i]!;
    while (notes[from]!.time < note.time - 1.5) from += 1;
    const load = (i - from + 1) / 1.5 / usual;
    const chance = Math.min(0.6, player.miss * (note.flick || note.glide ? MOVES : 1) * 0.8 * load ** 1.5 + shaken);
    if (rand() < chance) {
      shaken = Math.min(0.3, shaken + 0.15);
      if (rand() < WRONG_LANE) presses.push({ at: note.time, lane: (note.lane + 1 + Math.floor(rand() * 3)) % 4, until: 0 });
      continue;
    }
    shaken *= 0.4;
    if (note.flick || note.glide) {
      const swipe: SwipeDir | undefined = note.flick === 'slam' ? 'up' : note.flick;
      presses.push({ at: note.time + gauss(rand) * player.spread, lane: note.lane, until: 0, ...(swipe ? { swipe } : { bead: true }) });
      continue;
    }
    // Holds are let go early a little more often than notes are missed.
    const kept = note.hold && rand() < player.miss * 1.5 ? 0.4 : 1;
    presses.push({ at: note.time + gauss(rand) * player.spread, lane: note.lane, until: note.time + (note.hold ?? 0) * kept });
  }
  presses.sort((a, b) => a.at - b.at);
  let low = run.groove;
  let next = 0;
  const until = [0, 0, 0, 0];
  for (let t = stop.start; game.status === 'playing' && t < stop.end + 6; t += 1 / 30) {
    while (next < presses.length && presses[next]!.at <= t) {
      const p = presses[next++]!;
      if (p.swipe) game.swipe(p.swipe, p.at);
      else if (p.bead) game.touchGlide(p.lane, p.at);
      else if (game.tryHit(p.lane, p.at) === null) game.whiff(p.lane, p.at);
      until[p.lane] = p.until;
    }
    game.update(t, until.map((end) => end >= t));
    low = Math.min(low, game.score.groove);
  }
  const s = game.score;
  const judged = s.perfect + s.great + s.good + s.miss;
  return {
    low, notes: judged, perfects: s.perfect, score: s.score, accuracy: 100, maxCombo: s.maxCombo, misses: s.miss, strays: s.stray ?? 0,
    combo: s.combo, groove: s.groove, failed: game.failed, secondWindUsed: rules.secondWindUsed, ...(fight ? { restored: fight.restored } : {}),
  };
}

export interface TourResult {
  run: TourRun;
  misses: number;
  notes: number;
  perfects: number;
  grooveAfter: number[];
}

export function playTour(seed: number, lead: CharacterId, difficulty: Difficulty, player: Player, style: Style, stats: TourStats, gift?: UpgradeId): TourResult {
  const rand = mulberry32(seed ^ 0x5bd1e995);
  let run = newTour(seed, lead, difficulty);
  if (gift) run = { ...run, upgrades: { [gift]: 1 } };
  const total = { misses: 0, notes: 0, perfects: 0, grooveAfter: [] as number[] };
  while (run.phase !== 'over') {
    if (run.phase === 'pick') run = pick(run, choose(run, style, rand));
    else {
      const out = playSong(run, player, rand);
      total.misses += out.misses;
      total.notes += out.notes;
      total.perfects += out.perfects;
      total.grooveAfter.push(out.groove);
      run = finishSong(beginSong(run), out, stats).run;
    }
  }
  return { run, ...total };
}

/** Players who miss less are also tighter on time. */
export function playerOf(percent: number): Player {
  return { miss: percent / 100, spread: LOOSE * (0.016 + 0.0035 * Math.min(6, percent)) };
}

function many(tours: number, difficulty: Difficulty, percent: number, style: Style, stats = VETERAN, lead?: CharacterId, gift?: UpgradeId): TourResult[] {
  return Array.from({ length: tours }, (_, i) => playTour(i * 7919 + 13, lead ?? CHARACTER_LIST[i % 6]!, difficulty, playerOf(percent), style, stats, gift));
}
const pct = (n: number): string => `${Math.round(n * 100)}%`.padStart(5);
const winRate = (r: TourResult[]): number => r.filter((x) => x.run.won).length / r.length;
const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

function overview(tours: number, players: number[], difficulties: readonly Difficulty[]): void {
  console.log('difficulty player | finished: mixed  careful  points  new player | really missed  perfects  stops cleared (mixed)');
  for (const difficulty of difficulties) {
    for (const p of players) {
      const mixed = many(tours, difficulty, p, 'mixed');
      const careful = many(tours, difficulty, p, 'careful');
      const points = many(tours, difficulty, p, 'points');
      const fresh = many(tours, difficulty, p, 'mixed', NEWCOMER);
      const notes = mixed.reduce((a, r) => a + r.notes, 0);
      console.log(
        `${difficulty.padEnd(10)} ${String(p).padStart(4)}%  |          ${pct(winRate(mixed))}   ${pct(winRate(careful))}   ${pct(winRate(points))}       ${pct(winRate(fresh))}  |` +
          `     ${(100 * mixed.reduce((a, r) => a + r.misses, 0) / notes).toFixed(1).padStart(4)}%       ${pct(mixed.reduce((a, r) => a + r.perfects, 0) / notes)}   ` +
          mean(mixed.map((r) => r.run.results.filter((x) => x.cleared).length)).toFixed(1),
      );
    }
  }
}

function detail(tours: number, difficulty: Difficulty, percent: number): void {
  const base = many(tours, difficulty, percent, 'random');
  console.log(`\n${difficulty}, player missing ${percent}%, random picks: ${pct(winRate(base))} finished`);
  console.log('stop      reached  ended here  groove left when cleared');
  for (let i = 0; i < 7; i += 1) {
    const here = base.filter((r) => r.run.results.length > i);
    const lost = here.filter((r) => !r.run.results[i]!.cleared).length;
    const left = here.filter((r) => r.run.results[i]!.cleared).map((r) => r.grooveAfter[i]!);
    console.log(`${i + 1}         ${pct(here.length / base.length)}   ${pct(lost / Math.max(1, here.length))}       ${mean(left).toFixed(0)}`);
  }
  console.log('\nlead       finished   average score');
  for (const lead of CHARACTER_LIST) {
    const r = many(tours, difficulty, percent, 'random', VETERAN, lead);
    console.log(`${lead.padEnd(10)} ${pct(winRate(r))}   ${Math.round(mean(r.map((x) => x.run.score)) / 1000)}k`);
  }
  console.log('\npicks      finished   average score   best tenth');
  for (const style of ['careful', 'mixed', 'points'] as const) {
    const r = many(tours, difficulty, percent, style);
    const scores = r.map((x) => x.run.score).sort((x, y) => y - x);
    console.log(`${style.padEnd(10)} ${pct(winRate(r))}   ${Math.round(mean(scores) / 1000)}k          ${Math.round(scores[Math.floor(scores.length / 10)]! / 1000)}k`);
  }
  console.log('\nheadliner  beaten when reached');
  for (const id of CHARACTER_LIST) {
    const met = base.filter((r) => r.run.headliner === id && r.run.results.length === 7);
    console.log(`${id.padEnd(10)} ${pct(winRate(met))}  (${met.length})`);
  }
  console.log('\nupgrade held from the start   finished   score against none');
  const score = mean(base.map((r) => r.run.score));
  UPGRADES.filter((u) => !u.only || u.only.includes(difficulty))
    .map((u) => ({ u, r: many(tours, difficulty, percent, 'random', VETERAN, undefined, u.id) }))
    .sort((a, b) => winRate(b.r) - winRate(a.r))
    .forEach(({ u, r }) => {
      const change = winRate(r) - winRate(base);
      console.log(`${u.name.padEnd(16)} ${u.kind.padEnd(8)} ${pct(winRate(r))} ${change >= 0 ? '+' : '-'}${Math.abs(Math.round(change * 100))}`.padEnd(42) + `x${(mean(r.map((x) => x.run.score)) / score).toFixed(2)}`);
    });
}

const tours = Number(option('--tours') ?? 600);
const players = (option('--players') ?? '1,2,3,5,8').split(',').map(Number);
const only = option('--detail') as Difficulty | undefined;
if (args.includes('--density')) {
  for (const id of TRACK_LIST) {
    const song = buildTrack(id).duration;
    console.log(id.padEnd(11), DIFFICULTIES.map((d) => `${d} ${(chartOf(id, d).length / song).toFixed(2)}`).join('  '));
  }
  console.log('while notes are playing:', DIFFICULTIES.map((d) => `${d} ${usualDensity(d).toFixed(2)}`).join('  '));
} else if (only) for (const p of players) detail(tours, only, p);
else overview(tours, players, DIFFICULTIES.filter((d) => (option('--only') ?? d) === d));
