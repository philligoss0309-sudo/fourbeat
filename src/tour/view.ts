import { CHARACTER_LIST, characterMeta, characterTierFrameSrcs, characterAltTierFrameSrcs, jacketThumbSrc, portraitSrc, victoryFrameSrcs, type CharacterId } from '../characters';
import { trackMeta } from '../tracks';
import type { Difficulty } from '../types';
import { DANCER_POWERS, HEADLINERS, KIND_LABEL, UPGRADES, isUnlocked, upgrade, type Upgrade, type UpgradeId } from './catalog';
import type { TourProfile } from './profile';
import type { TourRules } from './rules';
import { LEAVE_COST, TOUR_STOPS, type Healed, type TourRun } from './run';

export interface TourActions {
  begin(lead: CharacterId, difficulty: Difficulty): void;
  resume(): void;
  play(): void;
  pick(id: string): void;
  redraw(): void;
  exit(): void;
  home(): void;
  abandon(): void;
}

export interface EndSummary {
  rank: number;
  outfit: string | null;
  unlocks: Upgrade[];
}

interface HomeState {
  profile: TourProfile;
  run: TourRun | null;
  lead: CharacterId;
  difficulty: Difficulty;
  outfit: (id: CharacterId) => 'default' | 'alt';
}

const LANES = ['Left lane', 'Second lane', 'Third lane', 'Right lane'];
const DIFFS: readonly Difficulty[] = ['chill', 'normal', 'hard'];
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const num = (n: number): string => Math.round(n).toLocaleString('en-US');
const name = (id: CharacterId): string => characterMeta(id).name;

function esc(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function colors(id: CharacterId): string {
  const m = characterMeta(id);
  return `--c1:${m.primary};--c2:${m.secondary}`;
}

function sprite(id: CharacterId, tier: 'neutral' | 'high' | 'peak', outfit: 'default' | 'alt'): string {
  return (outfit === 'alt' ? characterAltTierFrameSrcs(id, tier) : characterTierFrameSrcs(id, tier))[0]!;
}

/** All tour screens, and the small tour strip shown during a song. */
export class TourView {
  readonly root: HTMLElement;
  ready: 'loading' | 'ready' | 'failed' = 'loading';
  private hud: HTMLElement;
  private procEl: HTMLElement;
  private pads: HTMLElement[];
  private procTimer = 0;
  private unlocks: Upgrade[] = [];
  private home: HomeState | null = null;
  private tab: 'best' | 'cards' = 'best';
  private confirming = false;
  private screen: 'home' | 'pick' | 'stop' | 'end' = 'home';
  private hudKey = '';
  private hotLane = -1;

  constructor(
    private readonly app: HTMLElement,
    private readonly act: TourActions,
  ) {
    this.root = document.createElement('div');
    this.root.id = 'tour-root';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Tour mode');
    app.appendChild(this.root);

    this.hud = document.createElement('div');
    this.hud.className = 'tour-hud';
    this.hud.hidden = true;
    document.getElementById('groove')?.insertAdjacentElement('afterend', this.hud);
    this.procEl = document.createElement('div');
    this.procEl.className = 'tour-proc';
    this.procEl.setAttribute('aria-hidden', 'true');
    document.getElementById('stage')?.appendChild(this.procEl);
    this.pads = [...document.querySelectorAll<HTMLElement>('#pads .pad')];

    this.root.addEventListener('click', (event) => {
      const btn = (event.target as Element).closest<HTMLElement>('[data-act]');
      if (btn && !(btn as HTMLButtonElement).disabled) this.click(btn);
    });
  }

  private click(btn: HTMLElement): void {
    const value = btn.dataset.value ?? '';
    switch (btn.dataset.act) {
      case 'lead':
        if (this.home) this.paintHome({ ...this.home, lead: value as CharacterId });
        return;
      case 'diff':
        if (this.home) this.paintHome({ ...this.home, difficulty: value as Difficulty });
        return;
      case 'tab':
        this.tab = value === 'cards' ? 'cards' : 'best';
        if (this.home) this.paintHome(this.home);
        return;
      case 'begin':
        if (this.home) this.act.begin(this.home.lead, this.home.difficulty);
        return;
      case 'abandon':
        if (this.confirming) {
          this.confirming = false;
          this.act.abandon();
        } else {
          this.confirming = true;
          if (this.home) this.paintHome(this.home);
        }
        return;
      case 'resume': this.act.resume(); return;
      case 'play': this.act.play(); return;
      case 'pick': this.act.pick(value); return;
      case 'redraw': this.act.redraw(); return;
      case 'home': this.act.home(); return;
      case 'exit': this.act.exit(); return;
    }
  }

  back(): void {
    if (this.root.hidden) return;
    if (this.confirming) {
      this.confirming = false;
      if (this.home) this.paintHome(this.home);
      return;
    }
    this.act.exit();
  }

  hide(): void {
    this.root.hidden = true;
  }

  private show(screen: TourView['screen'], html: string, dancer: CharacterId): void {
    const same = this.screen === screen && !this.root.hidden;
    const top = same ? (this.root.querySelector('.tour-page')?.scrollTop ?? 0) : 0;
    const held = same ? (document.activeElement as HTMLElement | null)?.dataset : undefined;
    const heldKey = held?.act ? `[data-act="${held.act}"]${held.value ? `[data-value="${held.value}"]` : ''}` : '';
    this.screen = screen;
    this.root.hidden = false;
    this.root.dataset.view = screen;
    this.root.style.cssText = `${colors(dancer)};--stage:url("${new URL(`./backdrops/stage-${dancer}.webp`, window.location.href).href}")`;
    this.root.innerHTML = `<div class="tour-page"><div class="tour-inner">${html}</div></div>`;
    const page = this.root.querySelector<HTMLElement>('.tour-page')!;
    page.scrollTop = top;
    if (heldKey) this.root.querySelector<HTMLElement>(heldKey)?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- home

  showHome(state: HomeState): void {
    this.confirming = false;
    this.paintHome(state);
  }

  private paintHome(state: HomeState): void {
    this.home = state;
    const { profile, run, lead, difficulty } = state;
    const power = DANCER_POWERS[lead];
    const head = `
      <header class="tour-top">
        <h2>Tour</h2>
        <button type="button" class="tour-quiet" data-act="exit">Back to menu</button>
      </header>`;
    if (run) {
      const at = run.phase === 'pick' ? run.stop + 1 : run.stop;
      const body = `
        <section class="tour-continue">
          <img src="${portraitSrc(run.lead)}" alt="" />
          <div>
            <h3>${name(run.lead)}&rsquo;s tour is waiting</h3>
            <p>${cap(run.difficulty)}, ${at} of ${TOUR_STOPS} stops cleared, ${Math.ceil(run.groove)} groove, ${num(run.score)} points.</p>
          </div>
        </section>
        ${this.route(run)}
        <div class="tour-actions">
          <button type="button" class="tour-go" data-act="resume">Continue tour</button>
          <button type="button" class="tour-quiet" data-act="abandon">${this.confirming ? 'Tap again to end this tour' : 'End this tour'}</button>
        </div>`;
      this.show('home', head + body + this.records(profile, run.difficulty), run.lead);
      return;
    }
    const cast = CHARACTER_LIST.map(
      (id) => `
      <button type="button" class="tour-dancer" role="radio" aria-checked="${id === lead}" data-act="lead" data-value="${id}" style="${colors(id)}">
        <img src="${sprite(id, 'neutral', state.outfit(id))}" alt="" />
        <strong>${name(id)}</strong><small>${power === DANCER_POWERS[id] ? power.title : DANCER_POWERS[id].title}</small>
      </button>`,
    ).join('');
    const body = `
      <p class="tour-lede">Seven stops, one groove bar. It carries from song to song, and the tour ends when it runs out. Pick an upgrade after every stop, then face the headliner.</p>
      <div class="tour-cast" role="radiogroup" aria-label="Lead dancer">${cast}</div>
      <section class="tour-power" aria-live="polite">
        <p><b>${name(lead)}&rsquo;s power</b> ${esc(power.power)}</p>
        <p><b>The catch</b> ${esc(power.catch)}</p>
      </section>
      <div class="tour-diffs" role="radiogroup" aria-label="Difficulty">
        ${DIFFS.map((d) => `<button type="button" role="radio" aria-checked="${d === difficulty}" data-act="diff" data-value="${d}">${cap(d)}</button>`).join('')}
      </div>
      <div class="tour-actions"><button type="button" class="tour-go" data-act="begin">Start tour</button></div>`;
    this.show('home', head + body + this.records(profile, difficulty), lead);
  }

  private records(profile: TourProfile, difficulty: Difficulty): string {
    const open = UPGRADES.filter((u) => isUnlocked(u, profile.stats)).length;
    const rows = profile.boards[difficulty];
    const best = rows.length
      ? `<ol class="tour-board">${rows
          .map(
            (r) => `<li><img src="${portraitSrc(r.lead)}" alt="" /><span>${name(r.lead)}${r.guest ? ` and ${name(r.guest)}` : ''}<small>${r.won ? 'Finished the tour' : `${r.stops} of ${TOUR_STOPS} stops`}</small></span><b>${num(r.score)}</b></li>`,
          )
          .join('')}</ol>`
      : `<p class="tour-empty">No ${cap(difficulty)} tours yet. Your ten best will be kept here.</p>`;
    const cards = `<div class="tour-collection">${UPGRADES.map((u) => {
      const got = isUnlocked(u, profile.stats);
      return `<div class="tour-mini" data-kind="${u.kind}" data-locked="${!got}"><b>${esc(u.name)}</b><small>${got ? esc(u.text) : `Locked. ${esc(u.unlock!.hint)}.`}</small></div>`;
    }).join('')}</div>`;
    return `
      <section class="tour-records">
        <div class="tour-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${this.tab === 'best'}" data-act="tab" data-value="best">Best tours, ${cap(difficulty)}</button>
          <button type="button" role="tab" aria-selected="${this.tab === 'cards'}" data-act="tab" data-value="cards">Upgrades ${open}/${UPGRADES.length}</button>
        </div>
        ${this.tab === 'best' ? best : cards}
      </section>`;
  }

  // ---------------------------------------------------------------- shared pieces

  private route(run: TourRun): string {
    const nodes = run.stops
      .map((stop, i) => {
        const done = run.results[i]?.cleared === true;
        const failed = run.results[i]?.cleared === false;
        const here = run.phase === 'stop' && i === run.stop;
        const last = i === run.stops.length - 1;
        const state = done ? 'done' : failed ? 'failed' : here ? 'here' : 'ahead';
        return `<li data-state="${state}"${last ? ' data-last="true"' : ''}><i>${last ? `<img src="${portraitSrc(run.headliner)}" alt="" />` : i + 1}</i><span>${last ? 'Headliner' : esc(trackMeta(stop.trackId).title)}</span></li>`;
      })
      .join('');
    return `<ol class="tour-route" aria-label="Tour route">${nodes}</ol>`;
  }

  private groove(value: number, from?: number): string {
    const low = value < 30;
    return `<div class="tour-groove" data-low="${low}"><span>Groove</span><div><i style="width:${value}%"></i>${from !== undefined && from < value ? `<em style="left:${from}%;width:${value - from}%"></em>` : ''}</div><b>${Math.ceil(value)}</b></div>`;
  }

  private setup(run: TourRun): string {
    const chips = [`<li style="${colors(run.lead)}"><b>${name(run.lead)}</b> ${esc(DANCER_POWERS[run.lead].power)} ${esc(DANCER_POWERS[run.lead].catch)}</li>`];
    if (run.guest) chips.push(`<li style="${colors(run.guest)}"><b>${name(run.guest)}, guest</b> ${esc(DANCER_POWERS[run.guest].power)}</li>`);
    for (const [id, count] of Object.entries(run.upgrades) as [UpgradeId, number][]) {
      const u = upgrade(id);
      const text = count > 1 && u.again ? u.again : u.text;
      const spent = id === 'second-wind' && run.secondWindUsed ? ' Already used.' : '';
      const lane = id === 'hot-lane' ? ` Yours is the ${LANES[run.hotLane]!.toLowerCase()}.` : '';
      chips.push(`<li data-kind="${u.kind}"><b>${esc(u.name)}</b> ${esc(text)}${lane}${spent}</li>`);
    }
    return `<ul class="tour-setup">${chips.join('')}</ul>`;
  }

  // ---------------------------------------------------------------- next stop

  showStop(run: TourRun): void {
    const stop = run.stops[run.stop]!;
    const meta = trackMeta(stop.trackId);
    const last = run.stop === run.stops.length - 1;
    const rival = run.headliner;
    const twist = HEADLINERS[rival];
    const seconds = Math.round(stop.end - stop.start);
    const card = last
      ? `<section class="tour-rival" style="${colors(rival)}">
          <img src="${sprite(rival, 'peak', 'default')}" alt="${name(rival)}" />
          <div>
            <p class="tour-where">Final stop</p>
            <h3>${name(rival)} headlines</h3>
            <p class="tour-song">${esc(meta.title)}, the full song</p>
            <p><b>${esc(twist.name)}</b> ${esc(twist.text)}</p>
            <p>Every hit here pays 50% more.</p>
          </div>
        </section>`
      : `<section class="tour-next">
          <img src="${jacketThumbSrc(meta.jacket)}" alt="" />
          <div>
            <p class="tour-where">Stop ${run.stop + 1} of ${TOUR_STOPS}</p>
            <h3>${esc(meta.title)}</h3>
            <p class="tour-song">${name(meta.jacket)}, ${Math.round(meta.bpm)} BPM, ${seconds} seconds</p>
          </div>
        </section>`;
    const html = `
      ${this.route(run)}
      ${card}
      ${this.groove(run.groove)}
      <div class="tour-actions">
        <button type="button" class="tour-go" data-act="play">Start</button>
        <button type="button" class="tour-quiet" data-act="exit">Save and exit</button>
      </div>
      ${this.setup(run)}`;
    this.show('stop', html, last ? rival : meta.jacket);
    this.setReady(this.ready);
  }

  setReady(state: TourView['ready']): void {
    this.ready = state;
    const btn = this.root.querySelector<HTMLButtonElement>('[data-act="play"]');
    if (!btn) return;
    btn.disabled = state === 'loading';
    btn.textContent = state === 'loading' ? 'Loading the song…' : state === 'failed' ? 'Song didn’t load. Try again' : 'Start';
  }

  // ---------------------------------------------------------------- pick one

  showPick(run: TourRun, healed: readonly Healed[]): void {
    const result = run.results[run.results.length - 1];
    const guest = run.offer?.kind === 'guest';
    const gained = healed.reduce((sum, h) => sum + h.amount, 0);
    const cards = (run.offer?.ids ?? [])
      .map((id) => {
        if (guest) {
          const who = id as CharacterId;
          return `<button type="button" class="tour-card tour-guest" data-act="pick" data-value="${who}" style="${colors(who)}">
            <img src="${portraitSrc(who)}" alt="" /><span><strong>${name(who)}</strong><em>${esc(DANCER_POWERS[who].title)}</em><small>${esc(DANCER_POWERS[who].power)}</small></span></button>`;
        }
        const u = upgrade(id as UpgradeId);
        const owned = run.upgrades[u.id] ?? 0;
        const text = owned && u.again ? u.again : u.text;
        const lane = u.id === 'hot-lane' ? ` Yours is the ${LANES[run.hotLane]!.toLowerCase()}.` : '';
        return `<button type="button" class="tour-card" data-act="pick" data-value="${u.id}" data-kind="${u.kind}"${u.rare ? ' data-rare="true"' : ''}>
          <em>${u.rare ? 'Rare ' : ''}${KIND_LABEL[u.kind]}${owned ? ', second copy' : ''}</em><strong>${esc(u.name)}</strong><small>${esc(text)}${lane}</small></button>`;
      })
      .join('');
    const heals = healed.length ? `<p class="tour-heals">${healed.map((h) => `${esc(h.label)} +${h.amount}`).join(', ')}</p>` : '';
    const html = `
      ${this.route(run)}
      <section class="tour-cleared">
        <h3>Stop ${run.stop + 1} cleared</h3>
        <dl>
          <div><dt>Points</dt><dd>${num(result?.score ?? 0)}</dd></div>
          <div><dt>Accuracy</dt><dd>${(result?.accuracy ?? 0).toFixed(1)}%</dd></div>
          <div><dt>Best streak</dt><dd>${result?.maxCombo ?? 0}</dd></div>
          <div><dt>Misses</dt><dd>${result?.misses ?? 0}</dd></div>
        </dl>
      </section>
      ${this.groove(run.groove, Math.max(0, run.groove - gained))}${heals}
      ${this.unlockNote()}
      <h3 class="tour-choose">${guest ? 'Invite a guest dancer' : 'Pick one upgrade'}</h3>
      ${guest ? '<p class="tour-lede">She joins you for the rest of the tour. You get her power without her catch.</p>' : ''}
      <div class="tour-cards" data-count="${run.offer?.ids.length ?? 0}">${cards}</div>
      ${!guest && run.redraws > 0 ? `<div class="tour-actions"><button type="button" class="tour-quiet" data-act="redraw">Redraw cards (${run.redraws} left)</button></div>` : ''}`;
    this.show('pick', html, run.lead);
  }

  addUnlocks(items: Upgrade[]): void {
    this.unlocks.push(...items);
  }

  takeUnlocks(): Upgrade[] {
    const out = this.unlocks;
    this.unlocks = [];
    return out;
  }

  private unlockNote(items: readonly Upgrade[] = this.unlocks): string {
    if (!items.length) return '';
    return `<p class="tour-unlock"><b>New upgrade${items.length > 1 ? 's' : ''} unlocked</b> ${items.map((u) => esc(u.name)).join(', ')}</p>`;
  }

  // ---------------------------------------------------------------- end

  showEnd(run: TourRun, end: EndSummary, outfit: 'default' | 'alt'): void {
    const cleared = run.results.filter((r) => r.cleared).length;
    const image = run.won ? (victoryFrameSrcs(run.lead)[0] ?? portraitSrc(run.lead)) : sprite(run.lead, 'neutral', outfit);
    const failedAt = run.results.find((r) => !r.cleared);
    const line = run.won
      ? `${name(run.lead)} out-danced ${name(run.headliner)}${run.guest ? ` with ${name(run.guest)}` : ''}.`
      : failedAt
        ? `The groove ran out during ${trackMeta(failedAt.trackId).title}.`
        : `Ended after ${cleared} of ${TOUR_STOPS} stops.`;
    const rows = run.results
      .map((r, i) => `<li data-cleared="${r.cleared}"><i>${i + 1}</i><span>${esc(trackMeta(r.trackId).title)}<small>${r.accuracy.toFixed(1)}%, streak ${r.maxCombo}</small></span><b>${num(r.score)}</b></li>`)
      .join('');
    const html = `
      <section class="tour-end" data-won="${run.won}">
        <img src="${image}" alt="${name(run.lead)}" />
        <div>
          <h2>${run.won ? 'Tour complete' : 'Tour over'}</h2>
          <p>${esc(line)}</p>
          <p class="tour-total"><b>${num(run.score)}</b> points</p>
          ${end.rank ? `<p>${end.rank === 1 ? `Your best ${cap(run.difficulty)} tour.` : `Number ${end.rank} of your ${cap(run.difficulty)} tours.`}</p>` : ''}
          ${end.outfit ? `<p class="tour-unlock"><b>Outfit unlocked</b> ${esc(end.outfit)}</p>` : ''}
          ${this.unlockNote(end.unlocks)}
        </div>
      </section>
      <div class="tour-actions">
        <button type="button" class="tour-go" data-act="home">New tour</button>
        <button type="button" class="tour-quiet" data-act="exit">Back to menu</button>
      </div>
      <ol class="tour-board tour-stops">${rows}</ol>
      ${this.setup(run)}`;
    this.show('end', html, run.lead);
  }

  // ---------------------------------------------------------------- during a song

  startHud(run: TourRun): void {
    const last = run.stop === run.stops.length - 1;
    this.app.dataset.tour = '1';
    this.hotLane = run.upgrades['hot-lane'] ? run.hotLane : -1;
    this.hudKey = '';
    this.hud.hidden = false;
    this.hud.innerHTML = `<b>${last ? `Headliner: ${esc(HEADLINERS[run.headliner].name)}` : `Stop ${run.stop + 1} of ${TOUR_STOPS}`}</b><span class="tour-shields" aria-label="Shields"></span><span class="tour-num"></span>`;
    const quit = document.querySelector('#pause-quit span');
    if (quit) quit.textContent = `✕ Leave song (costs ${LEAVE_COST} groove)`;
  }

  paintHud(groove: number, rules: TourRules): void {
    const shown = Math.ceil(groove);
    const key = `${shown}|${rules.shields}|${rules.claimedLane}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    this.app.dataset.tourLow = groove < 25 ? '1' : '0';
    this.hud.querySelector('.tour-num')!.textContent = `Groove ${shown}`;
    this.hud.querySelector('.tour-shields')!.innerHTML = '<i></i>'.repeat(rules.shields);
    this.pads.forEach((pad, lane) => {
      const mark = lane === rules.claimedLane ? 'danger' : lane === this.hotLane ? 'hot' : '';
      if ((pad.dataset.tourLane ?? '') !== mark) pad.dataset.tourLane = mark;
    });
  }

  proc(label: string): void {
    this.procEl.textContent = label;
    this.procEl.classList.remove('show');
    void this.procEl.offsetWidth;
    this.procEl.classList.add('show');
    window.clearTimeout(this.procTimer);
    this.procTimer = window.setTimeout(() => this.procEl.classList.remove('show'), 1000);
  }

  endHud(): void {
    delete this.app.dataset.tour;
    delete this.app.dataset.tourLow;
    this.hud.hidden = true;
    this.procEl.classList.remove('show');
    for (const pad of this.pads) delete pad.dataset.tourLane;
    const quit = document.querySelector('#pause-quit span');
    if (quit) quit.textContent = '✕ Quit to Song Select';
  }
}
