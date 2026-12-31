/** The leaderboards page, and the line about them on the results card. */
import '../own/own.css';
import './scores.css';
import { CHARACTER_LIST, characterMeta, isCharacterId } from '../dancers/characters';
import { DIFFICULTIES, DIFFICULTY_NAME, type Difficulty, type TrackId } from '../rules/types';
import { TRACK_LIST, trackMeta } from '../songs/tracks';
import { boardKey, type Board, type BoardRow } from './board';
import { ScoreFailure, type FinishedRun, type Scores } from './client';

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const points = (n: number): string => n.toLocaleString('en-US');

const WHY: Partial<Record<ScoreFailure['why'], string>> = {
  offline: 'Can’t reach the leaderboards right now. Try again later.',
  off: 'The leaderboards aren’t available right now.',
  'slow-down': 'That was a lot at once. Try again in a minute.',
  'old-game': 'These boards are for a newer version of the game. Reload to update.',
  'bad-request': 'Something went wrong. Reload the game and try again.',
  'bad-run': 'This run couldn’t be checked, so it isn’t on the board.',
};
const why = (error: unknown): string => (error instanceof ScoreFailure && WHY[error.why]) || WHY['bad-request']!;

export interface ScoresDeps {
  toast: (text: string) => void;
  bust: (id: string) => string;
  closed: () => void;
}

export class ScoresPage {
  isOpen = false;
  private track: TrackId = 'neon-01';
  private level: Difficulty = 'normal';
  private board: Board | null = null;
  private problem = '';
  private ticket = 0;
  private sure = false;
  private busy = false;

  constructor(private root: HTMLElement, private scores: Scores, private deps: ScoresDeps) {
    root.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-scores]');
      if (button) this.act(button.dataset.scores!);
    });
  }

  open(track: TrackId, level: Difficulty): void {
    this.isOpen = true;
    this.track = TRACK_LIST.includes(track) ? track : TRACK_LIST[0]!;
    this.level = level;
    this.root.hidden = false;
    this.load();
    this.root.scrollTop = 0;
    this.root.querySelector<HTMLElement>('h2')?.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.ticket += 1;
    this.root.hidden = true;
    this.root.innerHTML = '';
    this.deps.closed();
  }

  private act(name: string): void {
    if (name === 'close') return this.close();
    if (name === 'prev' || name === 'next') {
      const at = TRACK_LIST.indexOf(this.track) + (name === 'next' ? 1 : -1);
      this.track = TRACK_LIST[(at + TRACK_LIST.length) % TRACK_LIST.length]!;
      this.load();
    } else if (name === 'again') this.load();
    else if (name === 'rename') void this.change(() => this.scores.rename());
    else if (name === 'leave') {
      if (!this.sure) {
        this.sure = true;
        this.paint();
      } else void this.change(() => this.scores.leave(), 'Your scores are off the boards.');
    } else if ((DIFFICULTIES as readonly string[]).includes(name)) {
      this.level = name as Difficulty;
      this.load();
    }
  }

  private async change(work: () => Promise<void>, done = ''): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await work();
      if (done) this.deps.toast(done);
    } catch (error) {
      this.deps.toast(why(error));
    }
    this.busy = false;
    if (this.isOpen) this.load(true);
  }

  private load(keep = false): void {
    const ticket = ++this.ticket;
    if (!keep) this.board = null;
    this.problem = '';
    this.sure = false;
    this.paint();
    this.scores.board(boardKey(this.track, this.level)).then(
      (board) => { if (ticket === this.ticket) this.board = board; },
      (error: unknown) => { if (ticket === this.ticket) this.problem = why(error); },
    ).finally(() => { if (ticket === this.ticket) this.paint(); });
  }

  private row(row: BoardRow, rank: number, mine: boolean): string {
    const dancer = isCharacterId(row.dancer) ? row.dancer : CHARACTER_LIST[0]!;
    const clear = row.clear === 'ap' ? '<b class="sb-clear" data-clear="ap">All perfect</b>' : row.clear === 'fc' ? '<b class="sb-clear" data-clear="fc">Full combo</b>' : '';
    return `<li class="sb-row"${mine ? ' data-you' : ''}${rank <= 3 ? ` data-top="${rank}"` : ''} value="${rank}">
      <span class="sb-rank">${rank}</span><img src="${esc(this.deps.bust(dancer))}" alt="${esc(characterMeta(dancer).name)}" loading="lazy" />
      <span class="sb-who"><strong>${esc(row.name)}</strong><small>${mine ? '<em>You</em> ' : ''}${row.accuracy.toFixed(1)}% · ${points(row.combo)} combo</small></span>
      <span class="sb-score"><strong>${points(row.score)}</strong>${clear}</span></li>`;
  }

  private list(): string {
    if (this.problem) return `<div class="sb-note"><p>${esc(this.problem)}</p><button type="button" class="own-quiet" data-scores="again">Try again</button></div>`;
    if (!this.board) return '<div class="sb-note"><p>Loading scores…</p></div>';
    const { top, total, you } = this.board;
    if (!top.length) return '<div class="sb-note"><p>No scores here yet. The first run posted takes the top spot.</p></div>';
    const below = you && you.rank > top.length ? `<ol class="sb-list sb-below">${this.row(you, you.rank, true)}</ol>` : '';
    return `<ol class="sb-list">${top.map((row, i) => this.row(row, i + 1, you?.rank === i + 1)).join('')}</ol>${below}
      <p class="sb-total">${total === 1 ? '1 player' : `${points(total)} players`}</p>`;
  }

  private paint(): void {
    const focus = this.root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset?.scores : undefined;
    const { joined, name } = this.scores;
    const me = joined
      ? `<p>You play as <strong>${esc(name)}</strong>. Your best run on each song and level is posted when you finish it.</p>
        <div class="own-actions"><button type="button" class="own-quiet" data-scores="rename">New name</button>
        <button type="button" class="own-quiet" data-scores="leave">${this.sure ? 'Remove all my scores?' : 'Leave the boards'}</button></div>`
      : '<p>Want to be on here? Finish one of the game’s songs, then press <strong>Post to leaderboard</strong>. Practice speeds, Auto-Play, No-Fail and Roomier Timing don’t count.</p>';
    this.root.innerHTML = `<div class="own-page sb-page">
      <header><h2 tabindex="-1">Leaderboards</h2><button type="button" class="own-quiet" data-scores="close">Back to menu</button></header>
      <div class="sb-song"><button type="button" data-scores="prev" aria-label="Previous song">‹</button>
        <h3 aria-live="polite">${esc(trackMeta(this.track).title)}</h3><button type="button" data-scores="next" aria-label="Next song">›</button></div>
      <div class="sb-levels" role="group" aria-label="Level">${DIFFICULTIES.map((d) => `<button type="button" data-scores="${d}" aria-pressed="${d === this.level}">${DIFFICULTY_NAME[d]}</button>`).join('')}</div>
      <div class="sb-board">${this.list()}</div>
      <section class="sb-me">${me}</section></div>`;
    if (focus) this.root.querySelector<HTMLElement>(`[data-scores="${focus}"]`)?.focus();
  }
}

/** One line on the results card: post this run, or where it landed. */
export class ScoreLine {
  private run: FinishedRun | null = null;
  private ticket = 0;

  constructor(private el: HTMLElement, private scores: Scores, open: () => void) {
    el.addEventListener('click', (event) => {
      const what = (event.target as Element).closest<HTMLElement>('[data-line]')?.dataset.line;
      if (what === 'post') void this.post();
      else if (what === 'open') open();
    });
  }

  /** `run` is null when this run can't be on a board. */
  show(run: FinishedRun | null): void {
    this.ticket += 1;
    this.run = run;
    this.el.hidden = !run;
    if (!run) return;
    if (this.scores.joined) void this.post();
    else this.say(`As <strong>${esc(this.scores.name)}</strong>`, 'post', 'Post to leaderboard');
  }

  private say(html: string, action: 'post' | 'open', label: string): void {
    this.el.innerHTML = `<span role="status">${html}</span><button type="button" class="ghost" data-line="${action}">${label}</button>`;
  }

  private async post(): Promise<void> {
    if (!this.run) return;
    const ticket = this.ticket;
    this.say('Posting your score…', 'open', 'Leaderboard');
    let line: string;
    try {
      const { you, total, better } = await this.scores.post(this.run);
      line = !you ? 'Score posted.' : `${better ? '' : 'Your best is still '}<strong>#${points(you.rank)}</strong> of ${points(total)}`;
    } catch (error) {
      const kept = error instanceof ScoreFailure && ['offline', 'off', 'slow-down'].includes(error.why);
      line = kept ? 'Can’t post right now. Your score is saved and goes up later.' : esc(why(error));
    }
    if (ticket === this.ticket) this.say(line, 'open', 'Leaderboard');
  }
}
