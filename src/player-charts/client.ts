/** The game's side of the charts players post. The player is the one from the leaderboards: same key, same arcade name. */
import type { SharedChart } from '../own/chart';
import { decodeChart } from '../own/chart';
import { askServer, ScoreFailure, serverUrl, type Scores } from '../scores/client';
import { cleanChart, type ChartList, type ChartNotes, type ChartPosted, type ChartRow, type Sort } from './board';

/** Ids and numbers go into the page as they are, so a row with anything else in their place is left out. */
const isRow = (row: ChartRow): boolean =>
  /^[0-9a-z]{12}$/.test(row.id) && Number.isFinite(row.likes) && Array.isArray(row.notes) && row.notes.every(Number.isFinite) && typeof row.name === 'string';

export class PlayerCharts {
  private url: string;

  constructor(relay: string, private player: Scores) {
    this.url = `${serverUrl(relay)}/charts`;
  }

  get name(): string {
    return this.player.name;
  }

  async list(track: string, sort: Sort, from: number): Promise<ChartList> {
    const { charts, more } = await askServer<ChartList>(`${this.url}?${new URLSearchParams({ track, sort, from: String(from), me: this.player.id })}`);
    return { charts: charts.filter(isRow), more };
  }

  /** The notes, or a failure when this version of the game can't read them. */
  async notes(id: string): Promise<{ chart: SharedChart; at: number }> {
    const { code, at } = await askServer<ChartNotes>(`${this.url}/notes?id=${encodeURIComponent(id)}`);
    const chart = decodeChart(code);
    if (!chart) throw new ScoreFailure('old-game');
    return { chart, at };
  }

  async post(chart: SharedChart): Promise<boolean> {
    const clean = cleanChart(chart);
    if (!clean) throw new ScoreFailure('bad-chart');
    const { player, replaced } = await askServer<ChartPosted>(this.url, { key: this.player.key, name: this.player.name, code: clean.code });
    this.player.known(player, true);
    return replaced;
  }

  async like(row: Pick<ChartRow, 'id'>, on: boolean): Promise<number> {
    const { player, likes } = await askServer<{ player: string; likes: number }>(`${this.url}/like`, { key: this.player.key, id: row.id, on });
    this.player.known(player);
    return likes;
  }

  async report(row: Pick<ChartRow, 'id'>): Promise<void> {
    const { player } = await askServer<{ player: string }>(`${this.url}/report`, { key: this.player.key, id: row.id });
    this.player.known(player);
  }

  async remove(row: Pick<ChartRow, 'id'>): Promise<void> {
    await askServer(`${this.url}/remove`, { key: this.player.key, id: row.id });
  }
}
