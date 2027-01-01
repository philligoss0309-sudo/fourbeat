import { CHARACTER_LIST, characterMeta, characterTierFrameSrcs, characterAltTierFrameSrcs, jacketThumbSrc, portraitSrc, victoryFrameSrcs, type CharacterId } from '../dancers/characters';
import { trackMeta } from '../songs/tracks';
import { dialogueBustSrc } from '../dancers/story-dialogue';
import { DIFFICULTIES, type Difficulty } from '../rules/types';
import { DANCER_POWERS, HEADLINERS, KIND_LABEL, UPGRADES, isUnlocked, upgrade, type Upgrade, type UpgradeId } from './catalog';
import { FIGHT_LINES, FOE_TEXT, bossesFor, type Boss, type Fight } from './fight';
import { playFigure } from './figure';
import type { TourProfile } from './profile';
import type { TourRules } from './rules';
import { CHAPTERS, chapterOpen, unreadChapters, type StoryProgress } from './story';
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
  /** Put a won neon sign on this dancer for tours, or take it off. */
  wear(id: CharacterId, on: boolean): void;
  /** A story chapter was read to its end. */
  read(id: string): void;
}

export interface EndSummary {
  rank: number;
  outfit: string | null;
  /** The headliner whose neon sign was just won. */
  sign: CharacterId | null;
  unlocks: Upgrade[];
}

interface HomeState {
  profile: TourProfile;
  run: TourRun | null;
  lead: CharacterId;
  difficulty: Difficulty;
  outfit: (id: CharacterId) => 'default' | 'alt';
}

const KIND_TINT: Record<Upgrade['kind'], string> = { heal: '#38f2a8', guard: '#2ee9ff', risk: '#ff6f8f', points: '#ffd23f' };
/** Whose metal goes around each kind. These frames have straight sides, so the words fit. */
const KIND_FRAME: Record<Upgrade['kind'], CharacterId> = { heal: 'sage', guard: 'drifa', risk: 'cadence', points: 'sage' };
const LANES = ['Left lane', 'Second lane', 'Third lane', 'Right lane'];
const DIFF_TINT: Record<Difficulty, string> = { chill: '#2ee9ff', normal: '#e040fb', hard: '#ffd23f', expert: '#ff5c7a' };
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

function neonFigure(id: CharacterId, take: 'static' | 'signs', hold: number, label: string): string {
  return `<canvas class="tour-neon" data-neon="${id}" data-take="${take}" data-hold="${hold}" role="img" aria-label="${label}"></canvas>`;
}

/** Who is waiting at this stop, and what her enemies do. */
function bossNote(boss: Boss): string {
  const foes = [...new Set(boss.foes)].map((foe) => `<li><b>${foe}</b> ${FOE_TEXT[foe]}</li>`).join('');
  const rule = `<p>${boss.foes.length > 1 ? 'One at a time, each enemy claims' : 'Her enemy claims'} a lane. Hits in that lane wear it down, and so does any Slam. Misses there cost double.</p>`;
  if (boss.headliner) return `<section class="tour-static" data-plain="true"><div>${rule}<ul>${foes}</ul></div></section>`;
  return `<section class="tour-static">
      ${neonFigure(boss.id, 'static', 1, `Static ${name(boss.id)}`)}
      <div><h3>Static ${name(boss.id)}</h3><blockquote>${FIGHT_LINES[boss.id][0]}</blockquote>${rule}<ul>${foes}</ul></div>
    </section>`;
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
  private tab: 'best' | 'cards' | 'story' = 'best';
  private scene: { chapter: number; line: number } | null = null;
  /** A chapter opened since the last tour screen. */
  chapter = false;
  private confirming = false;
  private screen: 'home' | 'pick' | 'stop' | 'end' | 'story' = 'home';
  private hudKey = '';
  private hotLane = -1;
  private fight: Fight | null = null;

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
        this.tab = value === 'cards' || value === 'story' ? value : 'best';
        if (this.home) this.paintHome(this.home);
        return;
      case 'wear':
        if (this.home) {
          this.act.wear(this.home.lead, value === 'signs');
          this.paintHome(this.home);
        }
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
      case 'chapter':
        this.scene = { chapter: Number(value), line: 0 };
        this.paintScene();
        return;
      case 'line': this.nextLine(); return;
      case 'scene-close': this.closeScene(); return;
      case 'resume': this.act.resume(); return;
      case 'play': this.act.play(); return;
      case 'pick': this.act.pick(value); return;
      case 'redraw': this.act.redraw(); return;
      case 'home': this.act.home(); return;
      case 'exit': this.act.exit(); return;
    }
  }

  /** Whose lights the screen has: the hall's own dancer at a stop, the lead elsewhere. */
  host: CharacterId = 'neon';

  get place(): TourView['screen'] {
    return this.screen;
  }

  back(): void {
    if (this.root.hidden) return;
    if (this.scene) {
      this.closeScene();
      return;
    }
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
    this.host = dancer;
    this.root.style.cssText = `${colors(dancer)};--stage:url("${new URL(`./backdrops/stage-${dancer}.webp`, window.location.href).href}")`;
    this.root.innerHTML = `<div class="tour-page"><div class="tour-inner">${html}</div></div>`;
    const page = this.root.querySelector<HTMLElement>('.tour-page')!;
    page.scrollTop = top;
    this.root.querySelectorAll<HTMLCanvasElement>('canvas[data-neon]').forEach((el) => {
      playFigure(el, el.dataset.neon as CharacterId, el.dataset.take as 'static' | 'signs', Number(el.dataset.hold ?? 1));
    });
    if (heldKey) this.root.querySelector<HTMLElement>(heldKey)?.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- home

  showHome(state: HomeState): void {
    this.chapter = false;
    this.scene = null;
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
        <button type="button" class="tour-quiet" data-frame="small" data-act="exit">Back to menu</button>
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
          <button type="button" class="tour-go" data-frame="play" data-act="resume">Continue tour</button>
          <button type="button" class="tour-quiet" data-frame="small" data-act="abandon">${this.confirming ? 'Tap again to end this tour' : 'End this tour'}</button>
        </div>`;
      this.show('home', head + body + this.records(profile, run.difficulty), run.lead);
      return;
    }
    const cast = CHARACTER_LIST.map(
      (id) => `
      <button type="button" class="tour-dancer" data-frame="cast" data-who="${id}" role="radio" aria-checked="${id === lead}" data-act="lead" data-value="${id}" style="${colors(id)}">
        <img src="${sprite(id, 'neutral', state.outfit(id))}" alt="" />
        <strong>${name(id)}</strong><small>${power === DANCER_POWERS[id] ? power.title : DANCER_POWERS[id].title}</small>
      </button>`,
    ).join('');
    const body = `
      <p class="tour-lede">Seven stops, one groove bar. <span>It carries from song to song, and the tour ends when it runs out. Static has got to the other dancers: pop its enemies at each stop to restore their signal, pick an upgrade, then face the headliner.</span></p>
      <div class="tour-cast" role="radiogroup" aria-label="Lead dancer">${cast}</div>
      <section class="tour-power" aria-live="polite">
        <p><b>${name(lead)}&rsquo;s power</b> ${esc(power.power)}</p>
        <p><b>The catch</b> ${esc(power.catch)}</p>
      </section>
      ${profile.signs.includes(lead)
        ? `<div class="tour-diffs tour-look" role="radiogroup" aria-label="${name(lead)}&rsquo;s look on tour">
        ${(['painted', 'signs'] as const).map((l) => `<button type="button" data-frame="small" role="radio" aria-checked="${(l === 'signs') === profile.wearing.includes(lead)}" data-act="wear" data-value="${l}">${l === 'signs' ? 'Neon sign' : 'Painted'}</button>`).join('')}
      </div>`
        : ''}
      <div class="tour-diffs" role="radiogroup" aria-label="Difficulty">
        ${DIFFICULTIES.map((d) => `<button type="button" data-frame="small" data-tint="${DIFF_TINT[d]}" role="radio" aria-checked="${d === difficulty}" data-act="diff" data-value="${d}">${cap(d)}</button>`).join('')}
      </div>
      <div class="tour-actions"><button type="button" class="tour-go" data-frame="play" data-act="begin">Start tour</button></div>`;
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
    const told: StoryProgress = { restored: profile.restored, signs: profile.signs.length };
    const fresh = unreadChapters(told, profile.read);
    return `
      <section class="tour-records">
        <div class="tour-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${this.tab === 'best'}" data-act="tab" data-value="best">Best tours, ${cap(difficulty)}</button>
          <button type="button" role="tab" aria-selected="${this.tab === 'cards'}" data-act="tab" data-value="cards">Upgrades ${open}/${UPGRADES.length}</button>
          <button type="button" role="tab" aria-selected="${this.tab === 'story'}" data-act="tab" data-value="story">Story${fresh ? ` <i class="tour-new">${fresh} new</i>` : ''}</button>
        </div>
        ${this.tab === 'best' ? best : this.tab === 'cards' ? cards : this.chapters(profile, told)}
      </section>`;
  }

  // ---------------------------------------------------------------- story

  private chapters(profile: TourProfile, told: StoryProgress): string {
    const lamps = CHARACTER_LIST.map((id) => `<li style="${colors(id)}" data-lit="${profile.signs.includes(id)}">${name(id)}</li>`).join('');
    const rows = CHAPTERS.map((c, i) => {
      const open = chapterOpen(i, told);
      const state = !open ? `Locked. ${esc(c.hint)}.` : profile.read.includes(c.id) ? 'Read again' : 'New';
      return `<li><button type="button" class="tour-chapter" data-act="chapter" data-value="${i}" data-new="${open && !profile.read.includes(c.id)}"${open ? '' : ' disabled'}><i>${i + 1}</i><span><strong>${open ? esc(c.title) : 'Not yet told'}</strong><small>${state}</small></span></button></li>`;
    }).join('');
    return `<ul class="tour-lamps" aria-label="Neon signs won back">${lamps}</ul><ol class="tour-chapters">${rows}</ol>`;
  }

  private paintScene(): void {
    if (!this.scene || !this.home) return;
    const chapter = CHAPTERS[this.scene.chapter]!;
    const line = chapter.lines[this.scene.line]!;
    const last = this.scene.line === chapter.lines.length - 1;
    const who = line.speaker;
    const lead = who === 'static' ? chapter.shape : who;
    const figure = who === 'static'
      ? neonFigure(chapter.shape, 'static', chapter.noise, `Static in the shape of ${name(chapter.shape)}`)
      : `<img src="${dialogueBustSrc(who)}" alt="${name(who)}" />`;
    this.show('story', `
      <header class="tour-top"><h2>${esc(chapter.title)}</h2><button type="button" class="tour-quiet" data-frame="small" data-act="scene-close">Close</button></header>
      <div class="tour-scene" data-who="${who}">${figure}</div>
      <section class="tour-say" data-who="${who}" aria-live="polite"><h3>${who === 'static' ? 'Static' : name(who)}</h3><p>${esc(line.text)}</p></section>
      <div class="tour-actions"><small>${this.scene.line + 1} of ${chapter.lines.length}</small><button type="button" class="tour-go" data-frame="play" data-act="line">${last ? 'Done' : 'Next'}</button></div>`, lead);
    if (last) this.act.read(chapter.id);
  }

  private nextLine(): void {
    if (!this.scene) return;
    if (this.scene.line >= CHAPTERS[this.scene.chapter]!.lines.length - 1) {
      this.closeScene();
      return;
    }
    this.scene.line += 1;
    this.paintScene();
  }

  private closeScene(): void {
    this.scene = null;
    if (this.home) this.paintHome(this.home);
    this.root.querySelector('.tour-chapters')?.scrollIntoView({ block: 'center' });
  }

  private chapterNote(): string {
    return this.chapter ? '<p class="tour-unlock"><b>New story chapter</b> Read it under Story on the Tour screen.</p>' : '';
  }

  // ---------------------------------------------------------------- shared pieces

  private route(run: TourRun): string {
    const bosses = bossesFor(run);
    const last = (i: number): boolean => i === run.stops.length - 1;
    const nodes = run.stops
      .map((stop, i) => {
        const done = run.results[i]?.cleared === true;
        const failed = run.results[i]?.cleared === false;
        const here = run.phase === 'stop' && i === run.stop;
        const boss = !last(i) && !done && bosses[i];
        const state = done ? 'done' : failed ? 'failed' : here ? 'here' : 'ahead';
        const owner = last(i) ? run.headliner : bosses[i]?.id;
        const lit = run.results[i]?.restored && owner ? ` data-sign="${i === run.results.length - 1 && run.phase !== 'stop' ? 'new' : 'lit'}" style="${colors(owner)}"` : '';
        return `<li${lit} data-state="${state}"${last(i) ? ' data-last="true"' : ''}${boss ? ' data-boss="true"' : ''}><i>${last(i) ? `<img src="${portraitSrc(run.headliner)}" alt="" />` : i + 1}</i><span>${last(i) ? 'Headliner' : esc(trackMeta(stop.trackId).title)}</span></li>`;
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
    this.chapter = false;
    const stop = run.stops[run.stop]!;
    const meta = trackMeta(stop.trackId);
    const last = run.stop === run.stops.length - 1;
    const rival = run.headliner;
    const twist = HEADLINERS[rival];
    const seconds = Math.round(stop.end - stop.start);
    const boss = bossesFor(run)[run.stop] ?? null;
    const card = last
      ? `<section class="tour-rival" style="${colors(rival)}">
          ${neonFigure(rival, 'static', 0.98, `${name(rival)}, half taken over by Static`)}
          <div>
            <p class="tour-where">Final stop</p>
            <h3>${name(rival)} headlines</h3>
            <blockquote>${FIGHT_LINES[rival][0]}</blockquote>
            <p class="tour-song">${esc(meta.title)}, the full song</p>
            <p><b>${esc(twist.name)}</b> ${esc(twist.text)}</p>
            <p>Every hit here pays 50% more. Static has half of her, so pop all four enemies to restore her signal and end ${esc(twist.name)} early.</p>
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
      ${boss ? bossNote(boss) : ''}
      ${this.groove(run.groove)}
      <div class="tour-actions">
        <button type="button" class="tour-go" data-frame="play" data-act="play">Start</button>
        <button type="button" class="tour-quiet" data-frame="small" data-act="exit">Save and exit</button>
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
            <i class="tour-bust" data-frame="cast" data-who="${who}" data-bust></i><span><strong>${name(who)}</strong><em>${esc(DANCER_POWERS[who].title)}</em><small>${esc(DANCER_POWERS[who].power)}</small></span></button>`;
        }
        const u = upgrade(id as UpgradeId);
        const owned = run.upgrades[u.id] ?? 0;
        const text = owned && u.again ? u.again : u.text;
        const lane = u.id === 'hot-lane' ? ` Yours is the ${LANES[run.hotLane]!.toLowerCase()}.` : '';
        return `<button type="button" class="tour-card" data-frame="song" data-who="${KIND_FRAME[u.kind]}" data-tint="${KIND_TINT[u.kind]}" data-act="pick" data-value="${u.id}" data-kind="${u.kind}"${u.rare ? ' data-rare="true"' : ''}>
          <em>${u.rare ? 'Rare ' : ''}${KIND_LABEL[u.kind]}${owned ? ', second copy' : ''}</em><strong>${esc(u.name)}</strong><small>${esc(text)}${lane}</small></button>`;
      })
      .join('');
    const boss = bossesFor(run)[run.stop];
    const saved = !boss || result?.restored === undefined
      ? ''
      : result.restored
        ? `<section class="tour-static" data-won="true">${neonFigure(boss.id, 'signs', 0, `${name(boss.id)} with her sign lit`)}<div><h3>${name(boss.id)}&rsquo;s signal restored</h3><blockquote>${FIGHT_LINES[boss.id][1]}</blockquote></div></section>`
        : `<p class="tour-lede">Static ${name(boss.id)} got away.</p>`;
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
      ${saved}
      ${this.groove(run.groove, Math.max(0, run.groove - gained))}${heals}
      ${this.unlockNote()}${this.chapterNote()}
      <h3 class="tour-choose">${guest ? 'Invite a guest dancer' : 'Pick one upgrade'}</h3>
      ${guest ? '<p class="tour-lede">She joins you for the rest of the tour. You get her power without her catch.</p>' : ''}
      <div class="tour-cards" data-count="${run.offer?.ids.length ?? 0}">${cards}</div>
      ${!guest && run.redraws > 0 ? `<div class="tour-actions"><button type="button" class="tour-quiet" data-frame="small" data-act="redraw">Redraw cards (${run.redraws} left)</button></div>` : ''}`;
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
    const restored = run.won ? run.results[run.results.length - 1]?.restored : undefined;
    const finale = restored === undefined
      ? ''
      : restored
        ? `<section class="tour-static" data-won="true">${neonFigure(run.headliner, 'signs', 0, `${name(run.headliner)} with her sign lit`)}<div><h3>${name(run.headliner)}&rsquo;s signal restored</h3><blockquote>${FIGHT_LINES[run.headliner][1]}</blockquote></div></section>`
        : `<p class="tour-lede">Static still has ${name(run.headliner)}. Pop all four of her enemies next time to win her neon sign.</p>`;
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
          ${end.sign ? `<p class="tour-unlock"><b>${name(end.sign)}&rsquo;s neon sign unlocked</b> She can wear it when she leads a tour.</p>` : ''}
          ${end.outfit ? `<p class="tour-unlock tour-outfit"><img src="${sprite(run.lead, 'high', 'alt')}" alt="" /><span><b>Outfit unlocked</b> ${esc(end.outfit)}</span></p>` : ''}
          ${this.unlockNote(end.unlocks)}${this.chapterNote()}
        </div>
      </section>
      ${finale}
      ${this.route(run)}
      <div class="tour-actions">
        <button type="button" class="tour-go" data-frame="play" data-act="home">New tour</button>
        <button type="button" class="tour-quiet" data-frame="small" data-act="exit">Back to menu</button>
      </div>
      <ol class="tour-board tour-stops">${rows}</ol>
      ${this.setup(run)}`;
    this.show('end', html, run.lead);
  }

  // ---------------------------------------------------------------- during a song

  startHud(run: TourRun, fight: Fight | null): void {
    this.fight = fight;
    const last = run.stop === run.stops.length - 1;
    this.app.dataset.tour = '1';
    this.hotLane = run.upgrades['hot-lane'] ? run.hotLane : -1;
    this.hudKey = '';
    this.hud.hidden = false;
    this.hud.innerHTML = `<b>${last ? esc(HEADLINERS[run.headliner].name) : `Stop ${run.stop + 1} of ${TOUR_STOPS}`}</b><span class="tour-foes"></span><span class="tour-shields" aria-label="Shields"></span><span class="tour-num"></span>`;
    const quit = document.querySelector('#pause-quit span');
    if (quit) quit.textContent = `✕ Leave song (costs ${LEAVE_COST} groove)`;
  }

  paintHud(groove: number, rules: TourRules): void {
    const shown = Math.ceil(groove);
    const fight = this.fight;
    const left = fight ? fight.boss.foes.length - fight.popped : 0;
    const key = `${shown}|${rules.shields}|${rules.claimedLane}|${left}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    this.app.dataset.tourLow = groove < 25 ? '1' : '0';
    this.hud.querySelector('.tour-num')!.textContent = `Groove ${shown}`;
    this.hud.querySelector('.tour-shields')!.innerHTML = '<i></i>'.repeat(rules.shields);
    if (fight) this.hud.querySelector('.tour-foes')!.textContent = left ? `${left} to pop` : 'Signal restored';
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
    this.fight = null;
    this.hud.hidden = true;
    this.procEl.classList.remove('show');
    for (const pad of this.pads) delete pad.dataset.tourLane;
    const quit = document.querySelector('#pause-quit span');
    if (quit) quit.textContent = '✕ Quit to Song Select';
  }
}
