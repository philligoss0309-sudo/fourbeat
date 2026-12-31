import { CHAPTERS, openChapters, unreadChapters } from './story';
import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { Run } from '../rules/game';
import { TRACK_LIST, trackMeta } from '../songs/tracks';
import type { Note } from '../rules/types';
import { UPGRADES } from './catalog';
import { addToBoard, emptyProfile, loadProfile, newlyUnlocked, saveProfile, type TourScore } from './profile';
import { TourRules, missCost, missScale, type StopSetup } from './rules';
import { GUEST_AFTER_STOP, TOUR_STOPS, TRACK_HEAT, beginSong, finishSong, leaveSong, newTour, parseRun, pick, redraw, type SongOutcome, type TourRun } from './run';

const setup = (over: Partial<StopSetup> = {}): StopSetup => ({
  lead: 'neon', guest: null, upgrades: {}, hotLane: 2, difficulty: 'normal', stop: 0, headliner: null,
  startGroove: 50, startCombo: 0, secondWindUsed: false, start: 0, end: 100, seed: 7, ...over,
});
const chart = (n: number, lane = 0): Note[] =>
  Array.from({ length: n }, (_, i) => ({ time: 1 + i * 0.5, lane, judged: false, skipped: false }));
function song(over: Partial<StopSetup> = {}, notes = chart(100)): { run: Run; rules: TourRules } {
  const run = new Run();
  const rules = new TourRules(setup(over));
  run.rules = rules;
  run.load(notes, { bpm: 120, duration: 100, difficulty: 'normal', mode: 'synth' });
  return { run, rules };
}
const good: SongOutcome = { score: 1000, accuracy: 95, maxCombo: 60, misses: 1, strays: 0, combo: 30, groove: 60, failed: false, secondWindUsed: false };
const stats = emptyProfile().stats;

function playOut(run: TourRun): TourRun {
  while (run.phase !== 'over') {
    run = run.phase === 'pick' ? pick(run, run.offer!.ids[0]!) : finishSong(beginSong(run), good, stats).run;
  }
  return run;
}

describe('scoring without tour rules', () => {
  it('never fails a run and keeps the normal groove numbers', () => {
    const run = new Run();
    run.load(chart(20), { bpm: 120, duration: 20, difficulty: 'normal', mode: 'synth' });
    run.tryHit(0, 1);
    expect(run.score.groove).toBe(69);
    run.update(9);
    expect(run.score.groove).toBe(0);
    expect(run.status).toBe('playing');
    expect(run.failed).toBe(false);
  });
});

describe('tour rules', () => {
  it('leaves the timing windows alone for every dancer and upgrade', () => {
    const plain = new Run();
    for (const lead of CHARACTER_LIST) {
      const { run } = song({ lead, upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, u.max])) });
      expect(run.windows()).toEqual(plain.windows());
    }
  });

  it('starts from the carried groove and ends the song when it runs out', () => {
    const { run } = song({ startGroove: 10 });
    let finished = 0;
    run.onFinish = () => { finished += 1; };
    expect(run.score.groove).toBe(10);
    run.update(30);
    expect(run.failed).toBe(true);
    expect(run.status).toBe('results');
    expect(finished).toBe(1);
    expect(run.score.miss).toBe(Math.ceil(10 / (missCost('normal', 0) * missScale('normal', run.notes))));
  });

  it('pays and heals a move for the notes that made way for it, and prices misses by the chart as written', () => {
    const plain = song({}, chart(100));
    const moved = chart(100).filter((_, i) => i % 10 !== 1).map((note, i) => (i % 9 === 0 ? { ...note, flick: 'up' as const, worth: 2 } : note));
    const { run } = song({}, moved);
    expect(missScale('normal', run.notes)).toBeCloseTo(missScale('normal', plain.run.notes), 5);
    plain.run.tryHit(plain.run.notes[0]!.lane, plain.run.notes[0]!.time);
    const start = plain.run.score.groove;
    run.swipe('up', run.notes[0]!.time);
    expect(run.score.score / plain.run.score.score).toBeCloseTo(2, 1);
    expect(run.score.groove - 50).toBeCloseTo((start - 50) * 2, 5);
  });

  it('spends a shield on a miss and keeps the streak', () => {
    const { run, rules } = song({ upgrades: { 'velvet-rope': 1 } });
    for (let i = 0; i < 10; i += 1) run.tryHit(0, 1 + i * 0.5);
    const groove = run.score.groove;
    run.update(6.2);
    expect(run.score.miss).toBe(1);
    expect(run.score.combo).toBe(10);
    expect(run.score.groove).toBe(groove);
    expect(rules.shields).toBe(0);
  });

  it('second wind rescues once per tour', () => {
    const first = song({ startGroove: 1, upgrades: { 'second-wind': 1 } });
    first.run.update(1.3);
    expect(first.run.failed).toBe(false);
    expect(first.run.score.groove).toBe(35);
    expect(first.rules.secondWindUsed).toBe(true);
    const again = song({ startGroove: 1, upgrades: { 'second-wind': 1 }, secondWindUsed: true });
    again.run.update(1.3);
    expect(again.run.failed).toBe(true);
  });

  it('gives a guest her power without her catch', () => {
    const hit = (over: Partial<StopSetup>) => { const { run } = song(over); run.tryHit(0, 1); return run.score; };
    const plain = hit({ lead: 'ginger' });
    const guest = hit({ lead: 'ginger', guest: 'drifa' });
    expect(guest.score / plain.score).toBeCloseTo(1.4, 2);
    expect(guest.groove).toBeCloseTo(plain.groove, 5);
    expect(hit({ lead: 'drifa' }).groove).toBeLessThan(plain.groove);
  });

  it('hot lane pays triple and hurts double', () => {
    const hot = { 'hot-lane': 1 };
    const a = song({ upgrades: hot, hotLane: 0 });
    const b = song({ upgrades: hot, hotLane: 3 });
    a.run.tryHit(0, 1); b.run.tryHit(0, 1);
    expect(a.run.score.score / b.run.score.score).toBeCloseTo(3, 2);
    const ga = a.run.score.groove; const gb = b.run.score.groove;
    a.run.update(1.7); b.run.update(1.7);
    expect(ga - a.run.score.groove).toBeCloseTo(2 * (gb - b.run.score.groove), 5);
  });

  it('charges less per miss on busier songs, within limits', () => {
    const at = (perSecond: number): Note[] => Array.from({ length: perSecond * 60 }, (_, i) => ({ time: i / perSecond, lane: 0, judged: false, skipped: false }));
    expect(missScale('hard', at(6))).toBeLessThan(missScale('hard', at(4)));
    expect(missScale('normal', at(12))).toBe(0.75);
    expect(missScale('chill', at(0.5))).toBe(1.25);
    expect(missScale('normal', [])).toBe(1);
  });

  it('safety catch softens a miss and keeps half the streak, and no net still heals a little', () => {
    const miss = { time: 9, lane: 1, judged: false, skipped: false };
    const plain = song().rules.miss(miss, 40, 50);
    const caught = song({ upgrades: { 'safety-catch': 1 } }).rules.miss(miss, 40, 50);
    expect(caught.combo).toBe(20);
    expect(caught.loss).toBeCloseTo(plain.loss * 0.85, 5);
    const heal = (upgrades: StopSetup['upgrades']) => song({ upgrades }).rules.hit(miss, 'perfect', 1, 50).groove;
    expect(heal({ 'no-net': 1 })).toBeGreaterThan(0);
    expect(heal({ 'no-net': 1 })).toBeLessThan(heal({}) / 2);
  });

  it('mashing hurts but does not spend shields', () => {
    const { run, rules } = song({ upgrades: { 'velvet-rope': 1 } });
    run.whiff(3, 2);
    expect(run.score.groove).toBeLessThan(50);
    expect(rules.shields).toBe(1);
  });

  it("applies each headliner's twist", () => {
    const { run } = song({ headliner: 'sage' });
    for (let t = 1; t < 3; t += 0.05) { run.tryHit(0, t); run.update(t); }
    const calm = song();
    for (let t = 1; t < 3; t += 0.05) { calm.run.tryHit(0, t); calm.run.update(t); }
    expect(run.score.groove).toBeLessThan(calm.run.score.groove);
    const bell = song({ headliner: 'cadence' });
    bell.run.tryHit(0, 1.1);
    expect(bell.run.score.good).toBe(1);
    expect(bell.run.score.groove).toBe(48);
    const cherry = song({ headliner: 'cherry' });
    cherry.run.update(0.5);
    expect(cherry.rules.claimedLane).toBeGreaterThanOrEqual(0);
  });
});

describe('a tour', () => {
  it('plans seven different songs, opening on your dancer and closing on a rival', () => {
    expect(Object.keys(TRACK_HEAT).sort()).toEqual([...TRACK_LIST].sort());
    for (let seed = 1; seed < 200; seed += 1) {
      const lead = CHARACTER_LIST[seed % 6]!;
      const run = newTour(seed, lead, 'normal');
      expect(run.stops).toHaveLength(TOUR_STOPS);
      expect(new Set(run.stops.map((s) => s.trackId)).size).toBe(TOUR_STOPS);
      expect(run.stops[0]!.trackId.startsWith(lead)).toBe(true);
      expect(run.headliner).not.toBe(lead);
      expect(run.stops[6]!.trackId.startsWith(run.headliner)).toBe(true);
      for (const s of run.stops) {
        expect(s.start).toBeGreaterThanOrEqual(0);
        expect(s.end).toBeLessThanOrEqual(trackMeta(s.trackId).duration);
        expect(s.end - s.start).toBeGreaterThanOrEqual(59);
      }
    }
  });

  it('offers distinct cards, a guest after stop three, and ends after the headliner', () => {
    for (let seed = 1; seed < 100; seed += 1) {
      let run = newTour(seed, 'sage', 'chill');
      while (run.phase !== 'over') {
        if (run.phase === 'pick') {
          expect(new Set(run.offer!.ids).size).toBe(run.offer!.ids.length);
          expect(run.offer!.ids.length).toBeGreaterThanOrEqual(3);
          expect(run.offer!.kind).toBe(run.stop === GUEST_AFTER_STOP - 1 ? 'guest' : 'upgrade');
          if (run.offer!.kind === 'guest') expect(run.offer!.ids).not.toContain(run.headliner);
          expect(run.offer!.ids).not.toContain('double-guard'); // needs doubles, so Hard only
          run = pick(run, run.offer!.ids[seed % 3]!);
        } else run = finishSong(beginSong(run), good, stats).run;
      }
      expect(run.won).toBe(true);
      expect(run.score).toBe(7000);
      expect(run.guest).not.toBeNull();
    }
  });

  it('a failed song ends it', () => {
    const { run } = finishSong(beginSong(newTour(3, 'neon', 'hard')), { ...good, failed: true, groove: 0 }, stats);
    expect(run.phase).toBe('over');
    expect(run.won).toBe(false);
  });

  it('gives the same cards after a reload, new ones on a redraw, and refuses cards not offered', () => {
    const at = finishSong(beginSong(newTour(11, 'neon', 'normal')), good, stats).run;
    const twin = finishSong(beginSong(newTour(11, 'neon', 'normal')), good, stats).run;
    expect(twin.offer).toEqual(at.offer);
    const again = redraw(at, stats);
    expect(again.redraws).toBe(0);
    expect(again.offer).not.toEqual(at.offer);
    expect(redraw(again, stats)).toBe(again);
    expect(pick(at, 'no-net')).toBe(at);
  });

  it('charges for leaving a song and never pays groove back', () => {
    const run = beginSong(newTour(5, 'neon', 'normal'));
    expect(leaveSong(run, 100).groove).toBe(65);
    expect(leaveSong(run, 40).groove).toBe(25);
    expect(leaveSong(run, 10).phase).toBe('over');
  });
});

describe('saved progress', () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };

  it('round-trips a tour in progress and survives damaged data', () => {
    const store = memory();
    const profile = emptyProfile();
    profile.run = finishSong(beginSong(newTour(9, 'drifa', 'hard')), good, stats).run;
    saveProfile(profile, store);
    expect(loadProfile(store)).toEqual(profile);
    for (const bad of ['{', 'null', '[]', '{"run":{"v":1},"boards":3,"stats":{"wins":"x"}}']) {
      store.setItem('fourbeat.tour.v1', bad);
      expect(loadProfile(store)).toEqual(emptyProfile());
    }
    expect(parseRun({ ...profile.run, upgrades: { cheat: 1 } })).toBeNull();
    expect(parseRun({ ...profile.run, lead: 'nobody' })).toBeNull();
  });

  it('keeps the ten best tours and reports new unlocks once', () => {
    const row = (score: number) => ({ score, lead: 'neon' as const, guest: null, stops: 1, won: false, date: '' });
    let rows: TourScore[] = [];
    for (let i = 1; i <= 12; i += 1) rows = addToBoard(rows, row(i)).rows;
    expect(rows.map((r) => r.score)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    expect(addToBoard(rows, row(1)).rank).toBe(0);
    expect(newlyUnlocked(stats, { ...stats, wins: 1 }).map((u) => u.id)).toEqual(['backstage-pass']);
    expect(playOut(newTour(2, 'cherry', 'normal')).results).toHaveLength(7);
  });
});

describe('the story of Static', () => {
  it('opens one chapter at a time and never needs more than the six signs', () => {
    const steps = [[0, 0], [1, 0], [5, 0], [5, 1], [9, 3], [20, 6]].map(([restored, signs]) => openChapters({ restored: restored!, signs: signs! }));
    expect(steps).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(6);
    expect(unreadChapters({ restored: 1, signs: 0 }, ['lights-out'])).toBe(1);
  });

  it('lets every dancer speak, and gives players who already won signs their chapters', () => {
    const speakers = new Set(CHAPTERS.flatMap((c) => c.lines.map((l) => l.speaker)));
    expect(speakers.size).toBe(CHARACTER_LIST.length + 1);
    const old = JSON.stringify({ signs: ['neon', 'sage'] });
    const profile = loadProfile({ getItem: () => old, setItem: () => {} });
    expect(profile.restored).toBe(2);
    expect(profile.read).toEqual([]);
  });
});
