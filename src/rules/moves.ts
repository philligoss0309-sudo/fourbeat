/**
 * Places Slams, Swipes and Glides where the song calls for them, read from `move-cues.ts`. Each style has its own lean.
 * Three rules: a move needs a real moment in the music, plain notes come before and after it, and moves never crowd a thumb.
 * Songs without cues, such as the player's own, use `placeSwipes` and `placeGlides`.
 */
import { HOLD_MIN, noteEnd, THUMB_REST } from './holds';
import { MOVE_CUES, type MoveCues } from './move-cues';
import { GLIDE_GAP, GLIDE_ROOM, SWIPE_PLANS, linkGlide, type SwipeDir } from './swipes';
import type { Difficulty, Flick, Note, TrackId } from './types';

/** How a style shares out its moves, and how hard a hit has to land to earn a Slam. Drops always can. */
interface Lean { swipe: number; slam: number; glide: number; slamFrom: number }
export const LEANS: Readonly<Record<string, Lean>> = {
  neon: { swipe: 0.7, slam: 0.12, glide: 0.18, slamFrom: 5 },
  cadence: { swipe: 0.7, slam: 0.15, glide: 0.15, slamFrom: 5 },
  ginger: { swipe: 0.42, slam: 0.43, glide: 0.15, slamFrom: 4 },
  drifa: { swipe: 0.42, slam: 0.43, glide: 0.15, slamFrom: 4 },
  cherry: { swipe: 0.35, slam: 0.12, glide: 0.53, slamFrom: 5 },
  sage: { swipe: 0.35, slam: 0.12, glide: 0.53, slamFrom: 5 },
};
/** A drop is 5 and up in the cues. */
const DROP = 5;
/** The softest hit that may carry a swipe. */
const SWIPE_FROM = 6;
/** Beats per move, on average, so a song has about as many as before. */
const BEATS_PER_MOVE = 7.5;
/** From the end of one move to the start of the next. */
export const BREATHER = { beats: 3, notes: 3 };
/** Beats from one Slam to the next, so each stays an event. */
const SLAM_EVERY = 8;
const WARMUP_BEATS = 4;
/** How many plain notes may make way for a glide, as in `placeGlides`. */
const GLIDE_THIN: Record<Difficulty, number> = { chill: 0, normal: 0, hard: 2, expert: 4 };
/** A Slam on a drop may push more aside than one inside a phrase. */
const DROP_EXTRA = 5;

const PITCH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const thumb = (lane: number): number => lane >> 1;

interface Move { kind: 'slam' | 'swipe' | 'glide'; score: number; at: number; n: number; dir: 1 | -1 }
interface Song { id: TrackId; bpm: number; firstBeat: number; mirror?: boolean }

export const hasMoveCues = (id: TrackId): boolean => MOVE_CUES[id] !== undefined;

/** The grid step of the song's first real bar line. */
export const firstBarStep = (id: TrackId): number => MOVE_CUES[id]?.bar ?? 0;

/** Left and right the other way round. */
function flip(notes: readonly Note[]): Note[] {
  return notes.map((note) => ({
    ...note,
    lane: 3 - note.lane,
    ...(note.flick === 'left' ? { flick: 'right' as const } : note.flick === 'right' ? { flick: 'left' as const } : {}),
    ...(note.glide ? { glide: { ...note.glide, dir: (note.glide.dir > 0 ? -1 : 1) as 1 | -1 } } : {}),
  }));
}

export function placeMoves(notes: readonly Note[], song: Song, difficulty: Difficulty): Note[] {
  // A mirrored chart gets the very same moves turned round, so it is worth the same online.
  if (song.mirror) return flip(placeMoves(flip(notes), { ...song, mirror: false }, difficulty));
  const out = notes.map((note) => ({ ...note }));
  const cues: MoveCues | undefined = MOVE_CUES[song.id];
  const lean = LEANS[song.id.split('-')[0]!];
  if (!out.length || !cues || !lean || !(song.bpm > 0)) return out;
  const beat = 60 / song.bpm;
  const plan = SWIPE_PLANS[difficulty];
  const step = (note: Note): number => Math.round((note.time - song.firstBeat) / (beat / 4));
  const cue = (line: string, k: number): number => Number(line[k] ?? 0) || 0;
  const pitch = (k: number): number => PITCH.indexOf(cues.tune[k] ?? '.');
  // Three songs have their real beat between the grid's beats, and their notes sit on both.
  const halfBeat = cues.bar % 4 !== 0;
  const start = out[0]!.time + WARMUP_BEATS * beat;
  // A drop with no note on it borrows the nearest one, up to a beat away.
  for (let k = cues.bar; k < cues.slam.length; k += 16) {
    if (cue(cues.slam, k) < DROP || out.some((note) => step(note) === k)) continue;
    const near = out.filter((note) => Math.abs(step(note) - k) <= 4).sort((a, b) => Math.abs(step(a) - k) - Math.abs(step(b) - k))[0];
    if (!near) continue;
    near.time = song.firstBeat + (k * beat) / 4;
    delete near.hold;
  }
  out.sort((a, b) => a.time - b.time);
  const moves: Move[] = [];

  out.forEach((note, i) => {
    if (note.time < start) return;
    const k = step(note);
    const inBar = (((k - cues.bar) % 16) + 16) % 16;
    const slam = cue(cues.slam, k);
    // Slams sit on a bar line for a drop, and on a strong beat otherwise.
    if (inBar % 8 === 0 && slam >= (inBar === 0 ? lean.slamFrom : Math.max(lean.slamFrom, 4))) moves.push({ kind: 'slam', score: slam + (inBar === 0 ? 1 : 0), at: i, n: 1, dir: 1 });
    const crack = cue(cues.swipe, k);
    if ((inBar % 4 === 0 || (halfBeat && k % 4 === 0)) && crack >= SWIPE_FROM) moves.push({ kind: 'swipe', score: crack + (inBar % 8 === 4 ? 1.5 : 0), at: i, n: 1, dir: 1 });
    for (const n of [4, 3, 2]) {
      const run = out.slice(i, i + n);
      if (run.length < n || run.some((bead) => bead.hold)) continue;
      const gap = run[1]!.time - note.time;
      if (gap < GLIDE_GAP.min || gap > GLIDE_GAP.max || run.some((bead, j) => j > 0 && Math.abs(bead.time - run[j - 1]!.time - gap) > 0.012)) continue;
      const tones = run.map((bead) => pitch(step(bead))).filter((tone) => tone >= 0);
      const rise = tones.length > 1 ? tones[tones.length - 1]! - tones[0]! : 0;
      const hits = Math.min(...run.map((bead) => cue(cues.swipe, step(bead))));
      // Either the tune runs somewhere, or every bead is struck, as in a drum fill.
      if (!rise && hits < 4) continue;
      // The charts' lanes already follow the tune, and know it better than the cues do. The cues settle it when the lanes end where they began.
      const climb = run[n - 1]!.lane - note.lane || rise;
      const dir = climb ? (climb > 0 ? 1 : -1) : note.lane < 2 ? 1 : -1;
      if (n === 2 && run[1]!.lane - note.lane !== dir) continue;
      moves.push({ kind: 'glide', score: n * 1.5 + (rise ? 3 : 0) + hits * 0.3, at: i, n, dir });
      break;
    }
  });

  const gone = new Set<Note>();
  const taken: Array<{ from: number; to: number; slam: boolean }> = [];
  const isMove = (note: Note): boolean => note.flick !== undefined || note.glide !== undefined;
  /** Plain notes left between two moments, both ends out. */
  const plainBetween = (a: number, b: number): number => {
    const times = new Set<number>();
    for (const note of out) if (note.time > a + 0.001 && note.time < b - 0.001 && !gone.has(note) && !isMove(note)) times.add(Math.round(note.time * 50));
    return times.size;
  };
  /** The plain notes in the way of a move, or null when it can't go here. */
  const clear = (move: Move, drop: boolean): Note[] | null => {
    const run = out.slice(move.at, move.at + move.n);
    const first = run[0]!;
    const last = run[run.length - 1]!;
    if (run.some((note) => gone.has(note) || isMove(note))) return null;
    if (!drop && run.some((note) => note.hold)) return null;
    const found: Note[] = [];
    for (const other of out) {
      if (run.includes(other) || gone.has(other)) continue;
      const before = first.time - other.time;
      const after = other.time - last.time;
      if (before > 6.5 || after > 1) continue;
      if (other.hold && before > 0 && noteEnd(other) > first.time - plan.before) {
        // A hold may lead into a drop, and lets go in time for it.
        if (!drop) return null;
      }
      const same = thumb(other.lane) === thumb(first.lane);
      let need: number;
      if (move.kind === 'glide') need = before > 0 ? GLIDE_ROOM.before : GLIDE_ROOM.after;
      else if (move.kind === 'slam') need = plan.board;
      else need = same ? Math.max(plan.any, before > 0 ? plan.before : plan.after) : plan.any;
      if (Math.max(before, after) >= need - 0.001) continue;
      if ((other.hold && !drop) || isMove(other)) return null;
      found.push(other);
    }
    const most = move.kind === 'glide' ? GLIDE_THIN[difficulty] : plan.thin + (move.kind === 'slam' && plan.thin ? 1 : 0) + (drop ? DROP_EXTRA : 0);
    if (found.length > most) return null;
    // On a phone, quick pairs on one side are shared between the thumbs, which a move beside them would prevent.
    const near = out.filter((note) => !gone.has(note) && !found.includes(note) && !run.includes(note) && note.time > first.time - 0.5 && note.time < last.time + 0.5);
    const rushed = near.some((note, i) => near.slice(0, i).some((other) => thumb(other.lane) === thumb(note.lane) && note.time - other.time > 0.001 && note.time - other.time < THUMB_REST));
    return rushed && !drop ? null : found;
  };
  const breathes = (from: number, to: number, slam: boolean, without: readonly Note[]): boolean => {
    without.forEach((note) => gone.add(note));
    const ok = taken.every((other) => {
      const [a, b] = other.to < from ? [other.to, from] : [to, other.from];
      return b - a >= (slam && other.slam ? SLAM_EVERY : BREATHER.beats) * beat - 0.001 && plainBetween(a, b) >= BREATHER.notes;
    });
    without.forEach((note) => gone.delete(note));
    return ok;
  };

  const turns = new Map<string, SwipeDir>();
  let side = 1;
  /** The same spot in a two-bar phrase asks for the same swipe each time round. The outer lanes only swipe inward. */
  const direction = (note: Note): SwipeDir => {
    if (note.lane === 0) return 'right';
    if (note.lane === 3) return 'left';
    const k = (step(note) - cues.bar + 32) % 32;
    const key = `${k}|${note.lane}`;
    let dir = turns.get(key);
    if (!dir) {
      side = -side;
      dir = k >= 28 ? 'up' : side > 0 ? 'left' : 'right';
      turns.set(key, dir);
    }
    return dir;
  };

  const put = (move: Move): boolean => {
    const run = out.slice(move.at, move.at + move.n);
    const first = run[0]!;
    const last = run[run.length - 1]!;
    const drop = move.kind === 'slam' && cue(cues.slam, step(first)) >= DROP;
    const away = clear(move, drop);
    if (!away || !breathes(first.time, last.time, move.kind === 'slam', away)) return false;
    if (move.kind === 'glide') {
      const lane = move.dir > 0 ? Math.min(first.lane, 4 - move.n) : Math.max(first.lane, move.n - 1);
      run.forEach((note, j) => { note.lane = lane + j * move.dir; });
      linkGlide(run);
    } else {
      delete first.hold;
      first.flick = (move.kind === 'slam' ? 'slam' : direction(first)) as Flick;
      if (drop) for (const other of out) {
        if (!other.hold || other.time >= first.time || noteEnd(other) <= first.time - plan.before) continue;
        const hold = first.time - 0.32 - other.time;
        if (hold >= HOLD_MIN) other.hold = hold;
        else delete other.hold;
      }
    }
    for (const note of away) gone.add(note);
    if (away.length) last.worth = (last.worth ?? 1) + away.length;
    taken.push({ from: first.time, to: last.time, slam: move.kind === 'slam' });
    return true;
  };

  const budget = (out[out.length - 1]!.time - out[0]!.time) / beat / BEATS_PER_MOVE;
  const best = (kind: Move['kind']): Move[] => moves.filter((move) => move.kind === kind).sort((a, b) => b.score - a.score || a.at - b.at);
  // Drops first, then what the style leans on, then the rest.
  const left = { slam: Math.max(2, Math.round(budget * lean.slam)), swipe: Math.round(budget * lean.swipe), glide: Math.round(budget * lean.glide) };
  const kinds = (['slam', 'swipe', 'glide'] as const).slice().sort((a, b) => (b === 'slam' ? 1 : 0) - (a === 'slam' ? 1 : 0) || lean[b] - lean[a]);
  for (const kind of kinds) for (const move of best(kind)) if (left[kind] > 0 && put(move)) left[kind] -= 1;
  return out.filter((note) => !gone.has(note));
}
