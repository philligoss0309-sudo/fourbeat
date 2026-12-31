/** The "Back up progress" card: save a file or copy a code here, then open either on another device. */
import './backup.css';
import { SongShelf } from '../own/songs';
import { BackupError, codesWork, collectSaves, describe, megabytes, mergeSaves, packCode, packFile, readCode, readFile, restoreSongs, writeSaves, type Backup } from './backup';

const LAST = 'fourbeat-backup-v1';
/** Carries one line over the reload that follows a restore. */
const AFTER = 'fourbeat-backup-done';

export interface BackupPanelDeps {
  toast: (text: string) => void;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const dayOf = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const spoken = (iso: string): string => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
};
const why = (error: unknown): string => (error instanceof BackupError ? error.message : 'That didn’t work. Please try again.');

const HTML = `
  <div class="visuals-card" role="dialog" aria-modal="true" aria-labelledby="backup-title">
    <div class="visuals-head"><h2 id="backup-title">Back up progress</h2></div>
    <div class="visuals-body">
      <p class="bk-text">Your progress is kept only in this browser. Save a copy, or take it to another device.</p>
      <section class="bk-part" data-part="save">
        <h3>Save from here</h3>
        <ul class="bk-list" id="backup-here"></ul>
        <label class="bk-check" id="backup-music-row" hidden><input type="checkbox" id="backup-music" checked /><span id="backup-music-text"></span></label>
        <button type="button" class="bk-main" id="backup-save" disabled>Save backup file</button>
        <button type="button" class="bk-side" id="backup-copy" disabled>Copy a code instead</button>
        <textarea id="backup-made-code" readonly rows="3" aria-label="Your code" hidden></textarea>
        <small class="vis-subnote">The file holds everything. The code leaves out ghost runs and your own songs.</small>
        <small class="vis-subnote">Keep both to yourself: whoever has one can post scores and charts under your arcade name.</small>
        <small class="vis-subnote" id="backup-last"></small>
      </section>
      <section class="bk-part" data-part="load">
        <h3>Bring it here</h3>
        <button type="button" class="bk-side" id="backup-open">Open backup file</button>
        <div class="bk-code"><input id="backup-code" type="text" placeholder="Or paste a code" aria-label="Paste a code" autocomplete="off" autocapitalize="off" spellcheck="false" /><button type="button" class="bk-side" id="backup-read">Use code</button></div>
        <p class="bk-text bk-bad" id="backup-error" role="alert" hidden></p>
        <small class="vis-subnote">Your better scores and unlocks here are kept. Settings come from the backup, but sound timing and touch layout stay as they are on this device.</small>
      </section>
      <section class="bk-part" data-part="check" hidden>
        <h3 id="backup-found" tabindex="-1"></h3>
        <ul class="bk-list" id="backup-inside"></ul>
        <button type="button" class="bk-main" id="backup-restore">Add it to this device</button>
        <button type="button" class="bk-side" id="backup-cancel">Not now</button>
      </section>
    </div>
    <div class="visuals-foot"><span>Nothing is sent to a server</span><button id="backup-close" type="button">Done</button></div>
  </div>`;

export class BackupPanel {
  readonly root = document.createElement('div');
  private shelf = new SongShelf();
  private picker = document.createElement('input');
  /** Made ready when the card opens: a phone only lets a tap share or copy what is there at once. */
  private ready: Backup | null = null;
  private code = '';
  private found: Backup | null = null;
  private turn = 0;
  private busy = false;

  constructor(host: HTMLElement, private deps: BackupPanelDeps) {
    this.root.id = 'backup-modal';
    this.root.className = 'visuals-modal';
    this.root.hidden = true;
    this.root.innerHTML = HTML;
    host.append(this.root);
    this.picker.type = 'file'; // no type filter: phones grey out endings they don't know
    this.picker.id = 'backup-file';
    this.picker.hidden = true;
    document.body.append(this.picker);
    this.picker.addEventListener('change', () => {
      const file = this.picker.files?.[0];
      this.picker.value = '';
      if (file) void this.look(() => readFile(file));
    });
    this.on('backup-close', () => this.close());
    this.on('backup-save', () => void this.save());
    this.on('backup-copy', () => void this.copy());
    this.on('backup-open', () => this.picker.click());
    this.on('backup-read', () => void this.look(() => readCode(this.el<HTMLInputElement>('backup-code').value)));
    this.on('backup-restore', () => void this.restore());
    this.on('backup-cancel', () => this.show(null));
    this.el('backup-code').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.el('backup-read').click();
    });
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) this.close();
    });
    const news = this.takeNews();
    if (news) window.setTimeout(() => deps.toast(news), 600);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.root.hidden = false;
    this.show(null);
    this.root.querySelector('.visuals-body')?.scrollTo(0, 0);
    void this.prepare();
  }

  close(): void {
    if (this.busy) return; // songs are being written
    this.turn += 1;
    this.root.hidden = true;
    this.ready = null;
    this.found = null;
    this.code = '';
    this.el<HTMLInputElement>('backup-code').value = '';
    this.el('backup-made-code').hidden = true;
  }

  private el<T extends HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  private on(id: string, run: () => void): void {
    this.el(id).addEventListener('click', run);
  }

  // ---- out ---------------------------------------------------------------------------------

  private async prepare(): Promise<void> {
    const turn = ++this.turn;
    const save = this.el<HTMLButtonElement>('backup-save');
    const copy = this.el<HTMLButtonElement>('backup-copy');
    save.disabled = copy.disabled = true;
    copy.hidden = !codesWork();
    this.list('backup-here', ['Gathering your progress']);
    const last = spoken(this.read(LAST) ?? '');
    this.el('backup-last').textContent = last ? `Last backup from here: ${last}` : 'No backup made from here yet';
    const backup: Backup = { made: new Date().toISOString(), saves: {}, songs: [], music: new Map() };
    let missed = false;
    try {
      backup.saves = collectSaves(localStorage);
    } catch {
      missed = true;
    }
    try {
      backup.songs = await this.shelf.all();
      for (const song of backup.songs) {
        const file = song.base ? null : await this.shelf.file(song.id);
        if (file) backup.music.set(song.id, file);
      }
    } catch {
      missed ||= backup.songs.length > 0; // private windows have no song shelf at all
    }
    const code = codesWork() ? await packCode(backup).catch(() => '') : '';
    if (turn !== this.turn) return;
    this.ready = backup;
    this.code = code;
    const size = [...backup.music.values()].reduce((sum, b) => sum + b.size, 0);
    this.el('backup-music-row').hidden = !size;
    this.el('backup-music-text').textContent = `Include my music files (${megabytes(size)})`;
    this.list('backup-here', missed ? ['Some of your progress could not be read'] : describe(backup), 'Nothing played here yet');
    save.disabled = false;
    copy.disabled = !code;
  }

  private file(): File | null {
    if (!this.ready) return null;
    const music = this.el<HTMLInputElement>('backup-music').checked ? this.ready.music : new Map();
    return new File([packFile({ ...this.ready, music })], `Fourbeat backup ${dayOf(new Date())}.fourbeat`, { type: 'application/octet-stream' });
  }

  private async save(): Promise<void> {
    const file = this.file();
    if (!file) return;
    // An iPhone app on the home screen has no downloads, but its share sheet saves to Files.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        this.made();
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    this.made();
    this.deps.toast('Backup file saved');
  }

  private async copy(): Promise<void> {
    if (!this.code) return;
    try {
      await navigator.clipboard.writeText(this.code);
      this.made();
      this.deps.toast('Code copied. Paste it on your other device');
    } catch {
      const box = this.el<HTMLTextAreaElement>('backup-made-code');
      box.value = this.code;
      box.hidden = false;
      box.focus();
      box.select();
      this.deps.toast('Copy the code from the box');
    }
  }

  private made(): void {
    const now = new Date().toISOString();
    try {
      localStorage.setItem(LAST, JSON.stringify(now));
    } catch {
      /* only a note of the date */
    }
    this.el('backup-last').textContent = `Last backup from here: ${spoken(now)}`;
  }

  private read(key: string): string | null {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') as string | null;
    } catch {
      return null;
    }
  }

  // ---- in ----------------------------------------------------------------------------------

  private async look(read: () => Promise<Backup>): Promise<void> {
    this.fail('');
    try {
      const backup = await read();
      if (this.isOpen) this.show(backup);
    } catch (error) {
      this.fail(why(error));
    }
  }

  /** The backup waiting for a yes, or the first page. */
  private show(backup: Backup | null): void {
    this.found = backup;
    this.fail('');
    for (const part of this.root.querySelectorAll<HTMLElement>('.bk-part')) part.hidden = (part.dataset.part === 'check') !== Boolean(backup);
    if (!backup) return;
    const day = spoken(backup.made);
    const title = this.el('backup-found');
    title.textContent = day ? `Backup from ${day}` : 'Backup found';
    this.list('backup-inside', describe(backup), 'Settings only');
    title.focus();
  }

  private async restore(): Promise<void> {
    const backup = this.found;
    if (!backup || this.busy) return;
    const button = this.el<HTMLButtonElement>('backup-restore');
    this.busy = true;
    button.disabled = true;
    button.textContent = 'Adding it now';
    try {
      const values = mergeSaves(localStorage, backup.saves);
      const failed = await restoreSongs(this.shelf, backup);
      writeSaves(localStorage, values);
      const news = failed ? `Progress is here, but ${failed} of your songs did not fit` : 'Your progress is here';
      try {
        sessionStorage.setItem(AFTER, news);
      } catch {
        /* the game still opens with everything in it */
      }
      // Every part of the game reads its saves when it starts.
      location.reload();
    } catch (error) {
      this.busy = false;
      button.disabled = false;
      button.textContent = 'Add it to this device';
      this.show(null);
      this.fail(why(error));
    }
  }

  private takeNews(): string {
    try {
      const news = sessionStorage.getItem(AFTER) ?? '';
      sessionStorage.removeItem(AFTER);
      return news;
    } catch {
      return '';
    }
  }

  private fail(text: string): void {
    const line = this.el('backup-error');
    line.textContent = text;
    line.hidden = !text;
  }

  private list(id: string, lines: string[], empty = ''): void {
    this.el(id).replaceChildren(...(lines.length ? lines : [empty]).map((text) => Object.assign(document.createElement('li'), { textContent: text })));
  }
}
