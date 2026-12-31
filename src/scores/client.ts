/** The game's side of the leaderboards: who this player is, sending runs, and keeping one for later when there is no connection. */
import { CHARTS, type Board, type Posted, type ScoreError } from './board';
import { isName, makeName } from './names';

const SAVE = 'fourbeat-scores-v1';

/** A finished run, ready to send. */
export interface FinishedRun {
  board: string;
  dancer: string;
  score: number;
  log: string;
}

interface Saved {
  /** Secret: whoever has it posts as this player. */
  key: string;
  name: string;
  /** Has chosen to post. Until then nothing is sent. */
  joined: boolean;
  /** Public id, known once a run was posted. */
  id: string;
  /** Best run for each board that did not get through. */
  waiting: Record<string, FinishedRun>;
}

/** Restoring a backup: the player from it posts from here too, unless someone already posts from this device. */
export function carryPlayer(here: Pick<Storage, 'getItem'>, from: Pick<Storage, 'getItem'>): Saved | null {
  if (readSaved(here).joined) return null;
  const theirs = readSaved(from);
  return theirs.joined ? theirs : null;
}

export class ScoreFailure extends Error {
  constructor(readonly why: ScoreError | 'offline') {
    super(why);
  }
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The save, checked. A new player when there is none. */
function readSaved(store: Pick<Storage, 'getItem'> | null): Saved {
  let old: Partial<Saved> = {};
  try {
    old = (JSON.parse(store?.getItem(SAVE) ?? '{}') ?? {}) as Partial<Saved>;
  } catch {
    /* start fresh */
  }
  const key = /^[0-9a-f]{32}$/.test(old.key ?? '') ? old.key! : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const waiting = Object.fromEntries(Object.entries(old.waiting ?? {}).filter(([board, run]) => board.endsWith(`:${CHARTS}`) && typeof run?.log === 'string'));
  return { key, name: isName(old.name) ? old.name : makeName(), joined: old.joined === true, id: typeof old.id === 'string' ? old.id : '', waiting };
}

export class Scores {
  private saved: Saved;
  private url: string;

  constructor(relay: string, private store: Store | null) {
    this.url = `${relay.replace(/^ws/, 'http').replace(/\/+$/, '')}/scores`;
    this.saved = readSaved(store);
  }

  private save(): void {
    try {
      this.store?.setItem(SAVE, JSON.stringify(this.saved));
    } catch {
      /* no room or no storage: this visit still works */
    }
  }

  get name(): string {
    return this.saved.name;
  }

  get joined(): boolean {
    return this.saved.joined;
  }

  private async ask<T>(path: string, body?: object): Promise<T> {
    let response: Response;
    let answer: { error?: ScoreError };
    try {
      response = await fetch(this.url + path, {
        signal: AbortSignal.timeout(8000),
        ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new ScoreFailure('offline');
    }
    try {
      answer = (await response.json()) as { error?: ScoreError };
    } catch {
      throw new ScoreFailure('off'); // a server from before the leaderboards
    }
    if (!response.ok) throw new ScoreFailure(answer.error ?? 'off');
    return answer as T;
  }

  async board(board: string): Promise<Board> {
    await this.sendWaiting();
    return this.ask<Board>(`?board=${encodeURIComponent(board)}&me=${this.saved.id}`);
  }

  private async send(run: FinishedRun): Promise<Posted> {
    const posted = await this.ask<Posted>('', { key: this.saved.key, name: this.saved.name, board: run.board, dancer: run.dancer, log: run.log });
    this.saved.id = posted.id;
    return posted;
  }

  /** Joins the boards if need be and posts. A run that can't get through now is kept for later. */
  async post(run: FinishedRun): Promise<Posted> {
    this.saved.joined = true;
    const kept = this.saved.waiting[run.board];
    const best = kept && kept.score > run.score ? kept : run;
    this.saved.waiting[run.board] = best;
    this.save();
    try {
      const posted = await this.send(best);
      this.done(best);
      void this.sendWaiting();
      return posted;
    } catch (error) {
      if (!this.later(error)) this.done(best);
      throw error;
    }
  }

  private later(error: unknown): boolean {
    return error instanceof ScoreFailure && ['offline', 'off', 'slow-down'].includes(error.why);
  }

  private done(run: FinishedRun): void {
    if (this.saved.waiting[run.board] === run) delete this.saved.waiting[run.board];
    this.save();
  }

  private sending: Promise<void> | null = null;
  /** Posts what was kept, and stops at the first that can't get through. */
  private sendWaiting(): Promise<void> {
    this.sending ??= (async () => {
      for (const run of Object.values(this.saved.waiting)) {
        if (!this.saved.joined) return;
        try {
          await this.send(run);
        } catch (error) {
          if (this.later(error)) return;
        }
        this.done(run);
      }
    })().finally(() => { this.sending = null; });
    return this.sending;
  }

  /** Another made-up name. The server is told when there is a score to rename. */
  async rename(): Promise<void> {
    const before = this.saved.name;
    let name = makeName();
    while (name === before) name = makeName();
    if (this.saved.id) await this.ask('/name', { key: this.saved.key, name });
    this.saved.name = name;
    this.save();
  }

  /** Takes every score off the boards and stops posting. */
  async leave(): Promise<void> {
    await this.ask('/leave', { key: this.saved.key });
    this.saved = { ...this.saved, joined: false, id: '', waiting: {} };
    this.save();
  }
}
