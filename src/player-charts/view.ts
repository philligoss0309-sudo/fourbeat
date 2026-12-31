/** The Player charts page, and the line about the maker on the results card. */
import '../own/own.css';
import '../scores/scores.css';
import './player-charts.css';
import { LEVELS, type SharedChart } from '../own/chart';
import { DIFFICULTY_NAME, type Difficulty, type TrackId } from '../rules/types';
import { ScoreFailure } from '../scores/client';
import { TRACK_LIST, trackMeta } from '../songs/tracks';
import { MIN_NOTES, type ChartRow, type Sort } from './board';
import type { PlayerCharts } from './client';

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const WHY: Partial<Record<ScoreFailure['why'], string>> = {
  offline: 'Can’t reach the player charts right now. Try again later.',
  off: 'Player charts aren’t available right now.',
  'slow-down': 'That was a lot at once. Try again in a minute.',
  'old-game': 'This chart needs a newer version of the game. Reload to update.',
  'bad-chart': `This chart can’t be posted. Each level needs at least ${MIN_NOTES} notes.`,
  copy: 'Someone else already posted these exact notes.',
  gone: 'That chart isn’t there any more.',
};
export const whyChart = (error: unknown): string => (error instanceof ScoreFailure && WHY[error.why]) || 'Something went wrong. Reload the game and try again.';

const DAY = 86_400_000;
export function ago(at: number, now = Date.now()): string {
  const days = Math.floor((now - at) / DAY);
  if (days < 1) return 'today';
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export interface PlayerChartsDeps {
  toast: (text: string) => void;
  /** Plays these notes, then comes back to this page. */
  play: (row: ChartRow, chart: SharedChart, at: number, level: Difficulty) => void;
  /** Grade of the best run on this version of a chart. */
  best: (row: ChartRow, level: Difficulty) => string;
  /** To Your songs, where charts are made. */
  make: () => void;
  closed: () => void;
}

export class PlayerChartsPage {
  isOpen = false;
  /** Empty for all songs. */
  private track: TrackId | '' = '';
  private sort: Sort = 'new';
  private rows: ChartRow[] = [];
  private more = false;
  private state: 'loading' | 'ready' | 'problem' = 'loading';
  private problem = '';
  private ticket = 0;
  /** The chart whose report or remove button was pressed once. */
  private sure = '';
  private busy = false;

  constructor(private root: HTMLElement, private charts: PlayerCharts, private deps: PlayerChartsDeps) {
    root.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-pc]');
      if (button) this.act(button.dataset.pc!, button.dataset.id ?? '', button.dataset.level as Difficulty);
    });
    root.addEventListener('change', (event) => {
      if ((event.target as Element).id !== 'pc-song') return;
      this.track = (event.target as HTMLSelectElement).value as TrackId | '';
      this.load();
    });
  }

  /** `again` keeps the list as it was before a chart was played. */
  open(again = false): void {
    this.isOpen = true;
    this.root.hidden = false;
    if (again && this.rows.length) this.paint();
    else {
      this.load();
      this.root.scrollTop = 0;
    }
    this.root.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  close(tell = true): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.ticket += 1;
    this.sure = '';
    this.root.hidden = true;
    if (tell) this.deps.closed();
  }

  private act(name: string, id: string, level: Difficulty): void {
    const row = this.rows.find((r) => r.id === id);
    if (name !== this.sure.split(' ')[0]) this.sure = '';
    if (name === 'close') return this.close();
    if (name === 'again') return this.load();
    if (name === 'more') return this.load(this.rows.length);
    if (name === 'make') {
      this.close(false);
      return this.deps.make();
    }
    if (name === 'new' || name === 'top') {
      this.sort = name;
      return this.load();
    }
    if (!row || this.busy) return;
    if (name === 'play') void this.play(row, level);
    else if (name === 'like') void this.like(row);
    else if (this.sure !== `${name} ${id}`) {
      this.sure = `${name} ${id}`;
      this.paint();
    } else if (name === 'report') void this.takeOff(row, () => this.charts.report(row), 'Thanks. You won’t see that chart again.');
    else if (name === 'remove') void this.takeOff(row, () => this.charts.remove(row), 'Your chart is off the list.');
  }

  private load(from = 0): void {
    const ticket = ++this.ticket;
    if (!from) {
      this.rows = [];
      this.state = 'loading';
    }
    this.more = false;
    this.sure = '';
    this.paint();
    this.charts.list(this.track, this.sort, from).then(
      ({ charts, more }) => {
        if (ticket !== this.ticket) return;
        const here = new Set(this.rows.map((r) => r.id));
        // A song this version of the game doesn't have can't be played here.
        this.rows = [...this.rows, ...charts.filter((r) => !here.has(r.id) && TRACK_LIST.includes(r.track as TrackId))];
        this.more = more && charts.length > 0;
        this.state = 'ready';
        this.paint();
      },
      (error: unknown) => {
        if (ticket !== this.ticket) return;
        if (from) {
          this.more = true;
          this.deps.toast(whyChart(error));
        } else {
          this.problem = whyChart(error);
          this.state = 'problem';
        }
        this.paint();
      },
    );
  }

  /** One thing at a time, and nothing happens to the page after it was closed. */
  private async work(job: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await job();
    } catch (error) {
      this.deps.toast(whyChart(error));
    }
    this.busy = false;
    if (this.isOpen) this.paint();
  }

  private play(row: ChartRow, level: Difficulty): Promise<void> {
    const ticket = this.ticket;
    return this.work(async () => {
      const { chart, at } = await this.charts.notes(row.id);
      if (ticket !== this.ticket || !this.isOpen) return;
      if (chart.base !== row.track || !chart.charts[level]?.length) throw new ScoreFailure('gone');
      this.close(false);
      this.deps.play(row, chart, at, level);
    });
  }

  private like(row: ChartRow): Promise<void> {
    return this.work(async () => { await toggleLike(this.charts, row); });
  }

  private takeOff(row: ChartRow, job: () => Promise<void>, done: string): Promise<void> {
    this.sure = '';
    return this.work(async () => {
      await job();
      this.forget(row.id);
      this.deps.toast(done);
    });
  }

  forget(id: string): void {
    this.rows = this.rows.filter((r) => r.id !== id);
  }

  private row(row: ChartRow): string {
    const song = esc(trackMeta(row.track as TrackId).title);
    const levels = LEVELS.map((level, i) => {
      if (!row.notes[i]) return '';
      const best = this.deps.best(row, level);
      return `<button type="button" data-pc="play" data-id="${row.id}" data-level="${level}" aria-label="Play ${song} on ${DIFFICULTY_NAME[level]}, ${row.notes[i]} notes${best ? `, best grade ${esc(best)}` : ''}"${row.hidden ? ' disabled' : ''}>
        <strong>${DIFFICULTY_NAME[level]}</strong><small>${row.notes[i]} notes${best ? ` · <b>${esc(best)}</b>` : ''}</small></button>`;
    }).join('');
    const off = row.mine ? 'remove' : 'report';
    const say = this.sure === `${off} ${row.id}` ? (row.mine ? 'Remove it?' : 'Report it?') : row.mine ? 'Remove' : 'Report';
    return `<li class="pc-row"${row.mine ? ' data-you' : ''}>
      <div class="pc-head"><span><strong>${song}</strong><small>${row.mine ? '<em>You</em> ' : 'by '}${esc(row.name)} · ${ago(row.at)}</small></span>
        <button type="button" class="pc-like" data-pc="like" data-id="${row.id}" aria-pressed="${row.liked}" aria-label="Like, ${row.likes} so far"${row.mine ? ' disabled' : ''}><i aria-hidden="true">♥</i> ${row.likes}</button></div>
      ${row.hidden ? '<p class="pc-hidden">Players reported this chart, so nobody else sees it until it has been checked.</p>' : ''}
      <div class="pc-foot"><div class="pc-levels">${levels}</div>
        <button type="button" class="pc-off" data-pc="${off}" data-id="${row.id}">${say}</button></div></li>`;
  }

  private list(): string {
    if (this.state === 'loading') return '<div class="sb-note"><p role="status">Loading charts…</p></div>';
    if (this.state === 'problem') return `<div class="sb-note"><p role="status">${esc(this.problem)}</p><button type="button" class="own-quiet" data-pc="again">Try again</button></div>`;
    if (!this.rows.length) return `<div class="sb-note"><p>No charts ${this.track ? 'for this song ' : ''}yet. Yours could be the first.</p><button type="button" class="own-quiet" data-pc="make">Make a chart</button></div>`;
    return `<ul class="pc-list">${this.rows.map((r) => this.row(r)).join('')}</ul>${this.more ? '<button type="button" class="own-quiet pc-more" data-pc="more">Show more</button>' : ''}`;
  }

  private paint(): void {
    const held = this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    const focus = held?.id ? `#${held.id}` : held?.dataset.pc ? `[data-pc="${held.dataset.pc}"]${held.dataset.id ? `[data-id="${held.dataset.id}"]` : ''}${held.dataset.level ? `[data-level="${held.dataset.level}"]` : ''}` : '';
    this.root.innerHTML = `<div class="own-page pc-page">
      <header><h2 tabindex="-1">Player charts</h2><button type="button" class="own-quiet" data-pc="close">Back to menu</button></header>
      <p class="own-lede">Notes other players made for Fourbeat’s songs. Pick a level to play it.</p>
      <div class="pc-pick"><select id="pc-song" aria-label="Song"><option value="">All songs</option>${TRACK_LIST.map((id) => `<option value="${id}"${id === this.track ? ' selected' : ''}>${esc(trackMeta(id).title)}</option>`).join('')}</select>
        <div class="sb-levels" role="group" aria-label="Order"><button type="button" data-pc="new" aria-pressed="${this.sort === 'new'}">Newest</button><button type="button" data-pc="top" aria-pressed="${this.sort === 'top'}">Most liked</button></div></div>
      <div class="pc-board">${this.list()}</div>
      ${this.state === 'ready' && this.rows.length ? '<section class="sb-me"><p>Made one yourself? In <strong>Your songs</strong>, make a chart for a Fourbeat song and press <strong>Post for everyone</strong>.</p><div class="own-actions"><button type="button" class="own-quiet" data-pc="make">Make a chart</button></div></section>' : ''}</div>`;
    if (focus) this.root.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }
}

async function toggleLike(charts: PlayerCharts, row: ChartRow): Promise<void> {
  row.likes = await charts.like(row, !row.liked);
  row.liked = !row.liked;
}

/** On the results card after another player's chart: who made it, a like and a report. Shares its place with the leaderboard line. */
export class MakerLine {
  private row: ChartRow | null = null;
  private sure = false;
  private busy = false;

  constructor(private el: HTMLElement, private charts: PlayerCharts, private deps: { toast: (text: string) => void; reported: (id: string) => void }) {
    el.addEventListener('click', (event) => {
      const what = (event.target as Element).closest<HTMLElement>('[data-maker]')?.dataset.maker;
      if (what && this.row && !this.busy) void this.act(what, this.row);
    });
  }

  show(row: ChartRow): void {
    this.row = row;
    this.sure = false;
    this.el.hidden = false;
    this.paint();
  }

  hide(): void {
    this.row = null;
  }

  private async act(what: string, row: ChartRow): Promise<void> {
    if (what === 'report' && !this.sure) {
      this.sure = true;
      return this.paint();
    }
    this.busy = true;
    try {
      if (what === 'like') await toggleLike(this.charts, row);
      else {
        await this.charts.report(row);
        this.deps.reported(row.id);
        if (this.row === row) this.row = null;
        this.el.innerHTML = '<span role="status">Reported. You won’t see that chart again.</span>';
      }
    } catch (error) {
      this.deps.toast(whyChart(error));
    }
    this.busy = false;
    if (this.row === row) this.paint();
  }

  private paint(): void {
    const row = this.row;
    if (!row) return;
    const name = `Chart by <strong>${esc(row.name)}</strong>`;
    this.el.innerHTML = row.mine
      ? `<span>${name} <strong>(you)</strong></span>`
      : `<span>${name}</span><button type="button" class="ghost" data-maker="like" aria-pressed="${row.liked}" aria-label="Like, ${row.likes} so far">♥ ${row.likes}</button>
        <button type="button" class="ghost" data-maker="report">${this.sure ? 'Report it?' : 'Report'}</button>`;
  }
}
