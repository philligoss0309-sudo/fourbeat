import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { Run } from '../rules/game';
import type { Note } from '../rules/types';
import { FOES_PER_STOP, FOE_GRACE, Fight, bossesFor, type FoeId } from './fight';
import { emptyProfile, loadProfile, saveProfile } from './profile';
import { TourRules, type StopSetup } from './rules';
import { newTour } from './run';

const chart = (n = 200): Note[] => Array.from({ length: n }, (_, i) => ({ time: 1 + i * 0.25, lane: i % 4, judged: false, skipped: false }));
function setup(foes: FoeId[], over: Partial<StopSetup> = {}) {
  const fight = new Fight({ id: 'cherry', headliner: Boolean(over.headliner), foes }, 0, 52, 5);
  const rules = new TourRules({
    lead: 'neon', guest: null, upgrades: {}, hotLane: 0, difficulty: 'normal', stop: 1, headliner: null,
    startGroove: 60, startCombo: 0, secondWindUsed: false, start: 0, end: 52, seed: 5, fight, ...over,
  });
  const run = new Run();
  run.rules = rules;
  run.load(chart(), { bpm: 120, duration: 52, difficulty: 'normal', mode: 'synth' });
  return { fight, rules, run };
}
/** Play every note, skipping the ones `skip` picks. */
function play(run: Run, until: number, skip: (n: Note) => boolean = () => false): void {
  for (const n of run.notes) {
    if (n.time > until) break;
    if (!n.judged && !skip(n)) run.tryHit(n.lane, n.time);
    run.update(n.time + 0.01);
  }
}

describe('who has gone static', () => {
  it('gives every stop after the opener a different dancer and ends on the headliner with all four enemies', () => {
    for (let seed = 1; seed < 200; seed += 1) {
      const run = newTour(seed, CHARACTER_LIST[seed % 6]!, 'normal');
      const bosses = bossesFor(run);
      expect(bosses.map((b) => b?.foes.length ?? 0)).toEqual(FOES_PER_STOP);
      expect(new Set(bosses.slice(1).map((b) => b!.id)).size).toBe(6);
      expect(bosses[6]).toMatchObject({ id: run.headliner, headliner: true });
      expect(new Set(bosses[6]!.foes).size).toBe(4);
      expect(bossesFor(JSON.parse(JSON.stringify(run)))).toEqual(bosses); // a saved tour meets the same ones
    }
  });
});

describe('a Static fight', () => {
  it('takes a Slam as a hit in any lane, and a missed one as nobody\'s lane', () => {
    const { fight, run } = setup(['Clip']);
    play(run, 12, () => Boolean(fight.foe));
    const foe = fight.foe!;
    const other = (foe.lane + 1) % 4;
    const note = (flick?: Note['flick']): Note => ({ time: foe.since + 3, lane: other, judged: false, skipped: false, ...(flick ? { flick } : {}) });
    foe.hits = 0;
    expect(fight.hit(note(), 'perfect')).toBeNull();
    expect(fight.hit(note('slam'), 'perfect')).toBe('hit');
    expect(foe.hits).toBe(1);
    fight.miss({ ...note('slam'), lane: foe.lane });
    expect(foe.hits).toBe(1);
    fight.miss({ ...note(), lane: foe.lane });
    expect(foe.hits).toBe(0);
  });

  it('pops each enemy with hits in its lane and restores the signal', () => {
    const { fight, run } = setup(['Mute', 'Clip']);
    const seen: string[] = [];
    fight.onEvent = (e) => { if (e !== 'hit') seen.push(e); };
    play(run, 52);
    expect(seen).toEqual(['arrive', 'pop', 'arrive', 'restore']);
    expect(fight.restored).toBe(true);
    expect(fight.hold).toBe(0);
  });

  it('claims a lane after a grace period, where misses cost double and let it recover', () => {
    const { fight, rules } = setup(['Clip']);
    for (let t = 0; !fight.foe; t += 0.05) rules.drain(t);
    const foe = fight.foe;
    expect(fight.claims(foe.since + FOE_GRACE / 2)).toBe(-1);
    rules.drain(foe.since + FOE_GRACE + 0.1);
    expect(rules.claimedLane).toBe(foe.lane);
    foe.hits = 3;
    const cost = (lane: number) => rules.miss({ time: 9, lane, judged: false, skipped: false }, 0, 50).loss;
    expect(cost(foe.lane)).toBeCloseTo(2 * cost((foe.lane + 1) % 4), 5);
    expect(foe.hits).toBe(2);
  });

  it('gives each enemy its own trick', () => {
    const at = (name: FoeId) => {
      const { fight, rules } = setup([name]);
      rules.begin(chart());
      for (let t = 0; !fight.foe; t += 0.1) fight.update(t);
      const note = (): Note => ({ time: fight.foe!.since + 2, lane: fight.foe!.lane, judged: false, skipped: false });
      return { fight, rules, note };
    };
    const skip = at('Skip');
    const lane = skip.fight.foe!.lane;
    skip.rules.hit(skip.note(), 'perfect', 1, 50);
    skip.rules.hit(skip.note(), 'perfect', 2, 50);
    expect(skip.fight.foe!.lane).not.toBe(lane);
    const mute = at('Mute');
    expect(mute.rules.hit(mute.note(), 'perfect', 1, 50).groove).toBe(0);
    const clip = at('Clip');
    clip.rules.hit(clip.note(), 'good', 1, 50);
    expect(clip.fight.foe!.hits).toBe(0);
    const hum = at('Hum');
    hum.rules.drain(10);
    expect(hum.rules.drain(10.5)).toBeGreaterThan(0);
  });

  it("ends the headliner's twist once her signal is back", () => {
    const { fight, rules } = setup(['Clip'], { headliner: 'sage' });
    rules.begin(chart());
    rules.drain(1.5);
    expect(rules.drain(2)).toBeGreaterThan(0);
    fight.restored = true;
    fight.foe = null;
    expect(rules.drain(2.5)).toBe(0);
  });

  it('never touches the timing windows', () => {
    const { run } = setup(['Skip', 'Mute', 'Hum', 'Clip'], { headliner: 'cherry' });
    expect(run.windows()).toEqual(new Run().windows());
  });
});

describe('neon signs', () => {
  it('are kept, and can only be worn once won', () => {
    let data: string | null = null;
    const store = { getItem: () => data, setItem: (_: string, v: string) => { data = v; } };
    const profile = emptyProfile();
    profile.signs = ['cherry'];
    profile.wearing = ['cherry'];
    saveProfile(profile, store);
    expect(loadProfile(store)).toEqual(profile);
    data = JSON.stringify({ signs: ['cherry', 'nobody'], wearing: ['neon', 'cherry'] });
    expect(loadProfile(store)).toMatchObject({ signs: ['cherry'], wearing: ['cherry'] });
  });
});

describe('the warning before an enemy', () => {
  it('names the lane the enemy then takes, and only shortly before it does', () => {
    for (let lead = 1; lead < 6; lead += 1) {
      const { fight, run } = setup(['Mute', 'Clip', 'Hum']);
      let warned = -1;
      let from = 0;
      let arrivals = 0;
      fight.onEvent = (e) => {
        if (e !== 'arrive') return;
        arrivals += 1;
        expect(fight.foe!.lane).toBe(warned);
        expect(fight.foe!.since - from).toBeLessThan(lead + 0.3);
        warned = -1;
      };
      for (const n of run.notes) {
        const next = fight.warning(n.time, lead);
        if (next && warned < 0) from = n.time;
        if (next) warned = next.lane;
        run.tryHit(n.lane, n.time);
        run.update(n.time + 0.01);
        if (fight.foe) expect(fight.warning(n.time, lead)).toBeNull();
      }
      expect(arrivals).toBe(3);
    }
  });
});
