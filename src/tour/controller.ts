import { openChapters, type StoryProgress } from './story';
import './tour.css';
import type { Room } from '../sound/room-music';
import type { CharacterId } from '../dancers/characters';
import type { Difficulty, TrackId } from '../rules/types';
import { hashString } from '../rules/prng';
import type { StageAct } from '../stage/render';
import type { TourEffects } from '../effects/tour';
import { trackMeta } from '../songs/tracks';
import { Fight, bossesFor, type Boss } from './fight';
import { TourStage } from './stage';
import { newlyUnlocked, addToBoard, loadProfile, saveProfile, type TourProfile } from './profile';
import { TourRules } from './rules';
import { beginSong, finishSong, leaveSong, newTour, pick, redraw, TOUR_STOPS, type Healed, type TourRun } from './run';
import { TourView, type EndSummary } from './view';

/** What tour mode borrows from the main game. */
export interface TourHost {
  character(): CharacterId;
  difficulty(): Difficulty;
  /** Load the song and chart and put these dancers on stage. Player settings are held until restore(). */
  prepare(stop: { trackId: TrackId; difficulty: Difficulty; lead: CharacterId; guest: CharacterId | null }): Promise<void>;
  /** Start the 3, 2, 1 lead-in for the prepared song. */
  start(section: { start: number; end: number }, rules: TourRules): void;
  /** Score state of the song on stage. */
  outcome(): { score: number; accuracy: number; maxCombo: number; misses: number; strays: number; perfects: number; combo: number; groove: number; failed: boolean };
  /** Silence the song and clear the stage, staying in tour mode. */
  stopSong(): void;
  /** Back to the normal menu with the player's own settings. */
  restore(): void;
  /** True when this was news. */
  unlockOutfit(id: CharacterId): string | null;
  outfit(id: CharacterId): 'default' | 'alt';
  /** Share the stage with a Static boss, or clear it with null. */
  act(act: StageAct | null): void;
  musicFade(level: number): void;
  toast(message: string): void;
  /** Unlock audio inside a tap. */
  unlockAudio(): void;
  names(ids: CharacterId[]): void;
  /** Speak a win or loss line, after delayMs. */
  callout(id: CharacterId, result: 'win' | 'loss', delayMs: number): void;
  /** The opening against Static, enemies, her lines, last chance and the result stamp. */
  fx?: TourEffects;
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class TourMode {
  /** Tour screens are open or a tour song is on stage. */
  active = false;
  inSong = false;
  private profile: TourProfile;
  private run: TourRun | null = null;
  private rules: TourRules | null = null;
  private fight: Fight | null = null;
  private view: TourView;
  private healed: Healed[] = [];
  private lastEnd: EndSummary | null = null;
  private loading = 0;
  private borrowed = false;
  private faded = 1;
  /** The opening is on screen, and the song waits for it. */
  private intro = false;

  constructor(
    private readonly host: TourHost,
    app: HTMLElement,
  ) {
    this.profile = loadProfile(storage());
    this.view = new TourView(app, {
      begin: (lead, difficulty) => this.begin(lead, difficulty),
      resume: () => this.showCurrent(),
      play: () => void this.play(),
      pick: (id) => this.choose(id),
      redraw: () => this.redraw(),
      exit: () => this.exit(),
      home: () => this.home(),
      abandon: () => this.abandon(),
      wear: (id, on) => this.wear(id, on),
      read: (id) => this.read(id),
    });
  }

  get root(): HTMLElement {
    return this.view.root;
  }

  get overlayOpen(): boolean {
    return this.active && !this.view.root.hidden;
  }

  /** 0 to 1: how much of the show Static holds right now. Her enemy in a lane pulls hardest. */
  get torn(): number {
    const { fight } = this;
    if (!this.inSong || !fight) return 0;
    return fight.hold * (fight.foe ? 1 : 0.45);
  }

  /** Whose lights belong around the open screen. */
  get stageDancer(): CharacterId {
    return this.view.host;
  }

  /** The song that belongs to the screen now open, or `picked` before a tour has one. */
  roomMusic(picked: TrackId): Room | null {
    const { run } = this;
    const { place } = this.view;
    if (place === 'story' || place === 'home') return { track: run?.stops[run.stop]?.trackId ?? picked, place };
    const track = run?.stops[run.stop]?.trackId;
    if (!run || !track) return null;
    if (place === 'end') return { track, place: run.won ? 'won' : 'lost' };
    return { track, place: place === 'pick' ? 'picked' : 'stop' };
  }

  open(): void {
    if (this.active) return;
    this.active = true;
    this.profile = loadProfile(storage());
    this.run = this.profile.run;
    // The page closed during a song: same price as leaving it.
    if (this.run?.inSong) this.setRun(leaveSong(this.run, this.run.groove));
    if (this.run?.phase === 'over') this.finishTour();
    else this.home();
  }

  private home(): void {
    this.view.showHome({
      profile: this.profile,
      run: this.run && this.run.phase !== 'over' ? this.run : null,
      lead: this.run && this.run.phase !== 'over' ? this.run.lead : this.host.character(),
      difficulty: this.host.difficulty(),
      outfit: (id) => this.host.outfit(id),
    });
  }

  private setRun(run: TourRun): void {
    this.run = run;
    this.profile.run = run.phase === 'over' ? null : run;
    saveProfile(this.profile, storage());
  }

  private begin(lead: CharacterId, difficulty: Difficulty): void {
    const seed = hashString(`${Date.now()}|${Math.random()}`) >>> 0;
    this.healed = [];
    this.lastEnd = null;
    this.profile.stats.tours += 1;
    this.setRun(newTour(seed, lead, difficulty));
    this.showCurrent();
  }

  private read(id: string): void {
    if (this.profile.read.includes(id)) return;
    this.profile.read.push(id);
    saveProfile(this.profile, storage());
  }

  private storySoFar(): StoryProgress {
    return { restored: this.profile.restored, signs: this.profile.signs.length };
  }

  private wear(id: CharacterId, on: boolean): void {
    if (!this.profile.signs.includes(id)) return;
    this.profile.wearing = this.profile.wearing.filter((x) => x !== id);
    if (on) this.profile.wearing.push(id);
    saveProfile(this.profile, storage());
  }

  private abandon(): void {
    if (!this.run) return;
    this.setRun({ ...this.run, phase: 'over', won: false, offer: null });
    this.finishTour();
  }

  private showCurrent(): void {
    const run = this.run;
    if (!run) return this.home();
    if (run.phase === 'pick') this.view.showPick(run, this.healed);
    else if (run.phase === 'stop') {
      this.view.showStop(run);
      void this.load(run);
    } else this.finishTour();
  }

  /** Get the next song ready while the player reads the stop screen. */
  private async load(run: TourRun): Promise<boolean> {
    const ticket = ++this.loading;
    this.view.setReady('loading');
    const stop = run.stops[run.stop]!;
    try {
      this.borrowed = true;
      await this.host.prepare({ trackId: stop.trackId, difficulty: run.difficulty, lead: run.lead, guest: run.guest });
      if (ticket !== this.loading) return false;
      this.view.setReady('ready');
      return true;
    } catch {
      if (ticket === this.loading) this.view.setReady('failed');
      return false;
    }
  }

  private async play(): Promise<void> {
    const run = this.run;
    if (this.intro) return this.host.fx?.skipIntro();
    if (!run || run.phase !== 'stop' || this.inSong) return;
    this.host.unlockAudio();
    if (this.view.ready !== 'ready') {
      if (this.view.ready === 'failed') await this.load(run);
      return;
    }
    const stop = run.stops[run.stop]!;
    const last = run.stop === run.stops.length - 1;
    const seed = hashString(`${run.seed}|song|${run.stop}`) >>> 0;
    const boss = bossesFor(run)[run.stop] ?? null;
    const fight = boss ? new Fight(boss, stop.start, stop.end, seed) : null;
    const { fx } = this.host;
    if (fx && boss) {
      const ticket = this.loading;
      this.intro = true;
      await fx.intro(this.view.root, this.opening(run, boss));
      this.intro = false;
      // Left while it played.
      if (!this.active || this.run !== run || this.loading !== ticket) return;
    }
    const stage = new TourStage(run.lead, this.profile.wearing.includes(run.lead), fight);
    this.fight = fight;
    if (fight) {
      fight.onEvent = (event, foe) => {
        stage.note(event, foe);
        fx?.fight(event, foe.name);
        if (event === 'pop') this.view.proc(`${foe.name} popped`);
      };
    }
    this.rules = new TourRules({
      lead: run.lead,
      guest: run.guest,
      upgrades: run.upgrades,
      hotLane: run.hotLane,
      difficulty: run.difficulty,
      stop: run.stop,
      headliner: last ? run.headliner : null,
      startGroove: run.groove,
      startCombo: run.combo,
      secondWindUsed: run.secondWindUsed,
      start: stop.start,
      end: stop.end,
      seed,
      fight,
    });
    this.rules.onProc = (label) => {
      this.view.proc(label);
      fx?.proc(label);
    };
    this.setRun(beginSong(run));
    this.inSong = true;
    this.view.hide();
    this.view.startHud(this.run!, fight);
    this.host.act(stage);
    this.host.start({ start: stop.start, end: stop.end }, this.rules);
    if (!fx) return;
    stage.wall = fx.wall;
    fx.begin(document.body, () => document.getElementById('stage')!.getBoundingClientRect(), run.lead, boss);
  }

  private where(run: TourRun): string {
    return run.stop === run.stops.length - 1 ? 'Final stop' : `Stop ${run.stop + 1} of ${TOUR_STOPS}`;
  }

  private opening(run: TourRun, boss: Boss): Parameters<TourEffects['intro']>[1] {
    const meta = trackMeta(run.stops[run.stop]!.trackId);
    return {
      lead: run.lead,
      boss,
      tags: ['Lead', boss.headliner ? 'Half taken by Static' : 'Taken by Static'],
      tape: `${this.where(run)}   ${meta.title}   ${Math.round(meta.bpm)} BPM`,
      names: () => this.host.names([run.lead]),
    };
  }

  /** The effects' share of a frame. `end` is the last note. */
  effects(now: number, time: number, end: number, bpm: number, first: number): void {
    const stop = this.run?.stops[this.run.stop];
    if (!this.inSong || !stop) return;
    const left = this.fight ? this.fight.boss.foes.length - this.fight.popped : 0;
    // Eight beats is two bars: long enough to look, short enough to matter.
    const warning = this.fight?.warning(time, (8 * 60) / bpm) ?? null;
    this.host.fx?.frame(now, { warning, time, start: stop.start, end, bpm, first, groove: this.host.outcome().groove, left });
  }

  /** Remember the groove when the page may be about to go away. */
  checkpoint(): void {
    if (!this.inSong || !this.run) return;
    const groove = Math.min(this.run.groove, this.host.outcome().groove);
    this.profile.run = { ...this.run, groove };
    saveProfile(this.profile, storage());
  }

  /** Runs once per frame while a tour song is on stage. */
  frame(songTime: number, end: number): void {
    if (!this.inSong || !this.run || !this.rules) return;
    // The stop ends before the music does, so ease it out instead of cutting it.
    const left = end + 0.6 - songTime;
    const level = Math.max(0, Math.min(1, left / 1.8));
    if (level !== this.faded) this.host.musicFade((this.faded = level));
    this.view.paintHud(this.host.outcome().groove, this.rules);
  }

  songFinished(): void {
    if (!this.inSong || !this.run || !this.rules) return;
    const out = this.host.outcome();
    const before = this.run;
    const stats = this.profile.stats;
    const statsBefore = { ...stats };
    stats.perfects += out.perfects;
    stats.bestStop = Math.max(stats.bestStop, before.stop + 1);
    if (before.stop === before.stops.length - 1) stats.headliners += 1;
    if (!out.failed) {
      stats.stopsCleared += 1;
      if (out.misses === 0) stats.cleanStops += 1;
      if (before.stop === before.stops.length - 1) stats.wins += 1;
    }
    this.view.addUnlocks(newlyUnlocked(statsBefore, stats));
    const told = openChapters(this.storySoFar());
    if (this.fight?.restored) this.profile.restored += 1;
    if (openChapters(this.storySoFar()) > told) this.view.chapter = true;
    const { run, healed } = finishSong(before, { ...out, secondWindUsed: this.rules.secondWindUsed, ...(this.fight ? { restored: this.fight.restored } : {}) }, stats);
    const boss = this.fight?.boss ?? null;
    const saved = this.fight?.restored ?? false;
    this.healed = healed;
    this.endSong();
    this.setRun(run);
    this.showCurrent();
    this.stamp(before, run, boss, saved, out);
  }

  /** The result lands over the next screen. */
  private stamp(before: TourRun, run: TourRun, boss: Boss | null, saved: boolean, out: ReturnType<TourHost['outcome']>): void {
    const win = !out.failed;
    const last = before.stop === before.stops.length - 1;
    const landed = this.host.fx?.result(this.view.root, {
      win,
      you: before.lead,
      rival: boss?.id ?? null,
      saved,
      stamp: win ? (last ? 'TOUR COMPLETE' : 'CLEARED') : 'TOUR OVER',
      rows: win ? [['Score', out.score], ['Groove', Math.ceil(run.groove)]] : [['Score', out.score], ['Stops cleared', `${before.stop} of ${TOUR_STOPS}`]],
    });
    if (landed) this.host.callout(before.lead, win ? 'win' : 'loss', landed * 1000 + 600);
  }

  /** The pause screen's Quit during a tour song. */
  leaveSong(): void {
    if (!this.inSong || !this.run) return;
    const groove = this.host.outcome().groove;
    this.endSong();
    this.setRun(leaveSong(this.run, groove));
    this.healed = [];
    this.showCurrent();
  }

  private endSong(): void {
    this.inSong = false;
    this.rules = null;
    this.fight = null;
    this.host.fx?.end();
    this.host.act(null);
    this.view.endHud();
    this.host.stopSong();
    this.host.musicFade((this.faded = 1));
  }

  private choose(id: string): void {
    if (!this.run) return;
    this.setRun(pick(this.run, id));
    this.showCurrent();
  }

  private redraw(): void {
    if (!this.run) return;
    this.setRun(redraw(this.run, this.profile.stats));
    this.view.showPick(this.run, this.healed);
  }

  private finishTour(): void {
    const run = this.run;
    if (!run) return this.home();
    if (!this.lastEnd) {
      const cleared = run.results.filter((r) => r.cleared).length;
      const now = new Date();
      const row = {
        score: run.score,
        lead: run.lead,
        guest: run.guest,
        stops: cleared,
        won: run.won,
        date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      };
      let rank = 0;
      if (run.score > 0) {
        const placed = addToBoard(this.profile.boards[run.difficulty], row);
        this.profile.boards[run.difficulty] = placed.rows;
        rank = placed.rank;
      }
      let outfit: string | null = null;
      let sign: CharacterId | null = null;
      if (run.won) {
        if (!this.profile.wonWith.includes(run.lead)) this.profile.wonWith.push(run.lead);
        outfit = this.host.unlockOutfit(run.lead);
        const last = run.results[run.stops.length - 1];
        if (last?.restored && !this.profile.signs.includes(run.headliner)) {
          const told = openChapters(this.storySoFar());
          this.profile.signs.push(run.headliner);
          if (openChapters(this.storySoFar()) > told) this.view.chapter = true;
          sign = run.headliner;
        }
      }
      this.lastEnd = { rank, outfit, sign, unlocks: this.view.takeUnlocks() };
      saveProfile(this.profile, storage());
    }
    this.view.showEnd(run, this.lastEnd, this.host.outfit(run.lead));
  }

  /** Close tour mode. A tour in progress stays saved. */
  private exit(): void {
    this.loading += 1;
    this.active = false;
    this.lastEnd = null;
    this.host.fx?.clear();
    this.view.hide();
    if (this.run?.phase === 'over') this.run = null;
    if (this.borrowed) this.host.restore();
    this.borrowed = false;
  }

  /** Escape or gamepad B on a tour screen. */
  back(): void {
    this.view.back();
  }
}
