/** The "Your songs" screen: add music, check that the beat sits right, play it. */
import './own.css';
import { TRACK_LIST, trackMeta, type Track } from '../songs/tracks';
import { enough, MIN_NOTES } from '../player-charts/board';
import { DIFFICULTY_NAME, type Difficulty, type Flick, type TrackId } from '../rules/types';
import { countNotes, decodeChart, encodeChart, LEVELS, moveGrid, tickTime, type DrawnNote, type SharedChart } from './chart';
import { ChartEditor } from './editor';
import { envelopes, findShift, OWN_BPM_MAX, OWN_BPM_MIN, readEnvelopes, settleTempo, type Envelopes, type Pinned, type SongReading } from './tempo';
import { asTrack, madeChart, MAX_SECONDS, MIN_SECONDS, nameFromFile, packHits, readTag, SongShelf, type OwnId, type OwnSong } from './songs';

export interface OwnSongsDeps {
  /** Song sound for checking the beat. */
  play: (url: string, from: number, rate?: number) => void;
  stop: () => void;
  songTime: () => number;
  click: (songSec: number, strong: boolean) => void;
  tick: (lane: number) => void;
  /** The sound of a swipe or a slam, for the chart editor. */
  flick: (flick: Flick) => void;
  unlock: () => void;
  lanes: () => readonly [string, string, string, string];
  keys: () => readonly [string, string, string, string];
  late: () => number;
  level: () => Difficulty;
  /** Address of one of the game's own songs. */
  shipped: (id: TrackId) => string;
  /** Plays the song from a moment, then comes back here. */
  test: (id: TrackId, level: Difficulty, from: number) => void;
  /** The notes of this level changed, so an old best no longer counts. */
  changed: (id: TrackId, level: Difficulty) => void;
  setTracks: (tracks: Track[]) => void;
  /** Makes this the picked song and shows it on the menu. */
  pick: (id: TrackId) => void;
  start: (id: TrackId) => void;
  /** The picked song was removed. */
  dropped: (id: TrackId) => void;
  closed: () => void;
  toast: (text: string) => void;
  /** Puts a chart for one of the game's songs up for everyone. Null when there is no server. `send` gives back what to say. */
  post: { name: () => string; send: (chart: SharedChart) => Promise<string> } | null;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const tempo = (bpm: number): string => String(Math.round(bpm * 100) / 100);
const rest = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Decodes to a small mono copy. Asking the browser for a low rate keeps a long song from filling a phone's memory. */
async function decode(bytes: ArrayBuffer): Promise<{ samples: Float32Array; rate: number }> {
  let last: unknown;
  for (const rate of [11025, 22050, 44100]) {
    let ctx: OfflineAudioContext;
    try {
      ctx = new OfflineAudioContext(1, 1, rate);
    } catch (error) {
      last = error;
      continue;
    }
    const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
      // The callback form works on older iPhones too. The copy is needed because decoding empties the original.
      const job = ctx.decodeAudioData(bytes.slice(0), resolve, reject) as Promise<AudioBuffer> | undefined;
      job?.then(resolve, reject);
    });
    const every = Math.max(1, Math.round(buffer.sampleRate / 11025));
    const sides = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    const samples = new Float32Array(Math.floor(buffer.length / every));
    for (let i = 0; i < samples.length; i++) {
      let sum = 0;
      for (const side of sides) for (let k = 0; k < every; k++) sum += side[i * every + k];
      samples[i] = sum / (every * sides.length);
    }
    return { samples, rate: buffer.sampleRate / every };
  }
  throw last ?? new Error('no decoder');
}

/** A chart for a shipped song follows that song's timing, also when a later version of the game corrects it. */
function onSongGrid(song: OwnSong, base: TrackId): OwnSong {
  const { bpm, firstBeatOffset: offset } = trackMeta(base);
  const by = offset - song.offset;
  if (bpm === song.bpm && Math.abs(by) < 0.0005) return song;
  return { ...song, bpm, offset, hits: song.hits.map(([time, kind, strong]) => [time + by, kind, strong]) };
}

interface Heard {
  id: string;
  envelopes: Envelopes;
  duration: number;
}

export class OwnSongs {
  private shelf = new SongShelf();
  private songs: OwnSong[] = [];
  /** Songs from a backup that came without their music. They return once the same file is added. */
  private waiting: OwnSong[] = [];
  private urls = new Map<string, string>();
  private heard: Heard | null = null;
  private detail: OwnId | null = null;
  private busy = '';
  private sure: OwnId | null = null;
  private checking = 0;
  private taps: number[] = [];
  private clicked = -1;
  private redo = 0;
  private picker = document.createElement('input');
  private editor: ChartEditor | null = null;
  private saving = 0;
  /** A chart from a link, waiting for the player to add it. */
  private offered: SharedChart | null = null;
  /** The song whose chart is about to be posted, while the player is asked. */
  private posting: OwnId | null = null;
  /** Another player's chart, being played. It is not kept and not on any list. */
  private guest: OwnSong | null = null;
  isOpen = false;
  ready: Promise<void>;

  get editing(): boolean {
    return this.editor !== null;
  }

  constructor(private root: HTMLElement, private deps: OwnSongsDeps) {
    this.picker.type = 'file';
    this.picker.multiple = true;
    this.picker.accept = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac';
    this.picker.hidden = true;
    this.picker.id = 'own-files';
    document.body.append(this.picker);
    this.picker.addEventListener('change', () => {
      const files = [...(this.picker.files ?? [])];
      this.picker.value = '';
      void this.addFiles(files);
    });
    root.addEventListener('click', this.onClick);
    root.addEventListener('change', this.onChange);
    root.addEventListener('pointerdown', (event) => {
      if ((event.target as Element).closest('[data-own="tap"]')) this.tap();
    });
    this.ready = this.load();
  }

  list(): OwnSong[] {
    return this.songs;
  }

  get(id: string): OwnSong | undefined {
    return this.guest?.id === id ? this.guest : this.songs.find((s) => s.id === id);
  }

  /** Makes another player's chart playable until the next one, or until null. */
  host(song: OwnSong | null): void {
    this.guest = song;
    this.share();
  }

  private async load(): Promise<void> {
    try {
      const songs = await this.shelf.all();
      for (const song of songs) {
        const file = song.base ? null : await this.shelf.file(song.id);
        if (!file && !song.base) {
          this.waiting.push(song);
          continue;
        }
        this.urls.set(song.id, file ? URL.createObjectURL(file) : this.deps.shipped(song.base!));
        this.songs.push(song.base ? onSongGrid(song, song.base) : song);
      }
    } catch {
      /* private browsing without storage: the screen says so when a song is added */
    }
    this.share();
  }

  private share(): void {
    this.deps.setTracks([
      ...this.songs.map((s) => asTrack(s, this.urls.get(s.id) ?? '')),
      ...(this.guest?.base ? [asTrack(this.guest, this.deps.shipped(this.guest.base))] : []),
    ]);
  }

  // ---- open and close ----------------------------------------------------------------------

  open(id?: string): void {
    this.isOpen = true;
    this.root.hidden = false;
    this.posting = null;
    this.detail = id && this.get(id) ? (id as OwnId) : null;
    this.sure = null;
    this.paint();
    this.root.scrollTop = 0;
    this.root.querySelector<HTMLElement>('h2')?.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.stopCheck();
    this.closeEditor();
    this.offered = null;
    this.isOpen = false;
    this.root.hidden = true;
    this.root.innerHTML = '';
    this.deps.closed();
  }

  /** Escape or the back button: one step out. Returns false when there was nothing to leave. */
  back(): boolean {
    if (!this.isOpen) return false;
    if (this.editor) {
      if (!this.editor.escape()) this.leaveEditor();
    } else if (this.detail && this.songs.length > 1) this.toList();
    else this.close();
    return true;
  }

  private toList(): void {
    this.stopCheck();
    this.detail = null;
    this.sure = null;
    this.paint();
  }

  // ---- adding ------------------------------------------------------------------------------

  async addFiles(files: File[]): Promise<void> {
    if (!files.length || this.busy) return;
    if (!this.isOpen) this.open();
    this.stopCheck();
    this.closeEditor();
    if (this.offered) {
      await this.takeOffer(files[0]);
      return;
    }
    let last: OwnSong | null = null;
    let added = 0;
    for (const [i, file] of files.entries()) {
      const count = files.length > 1 ? `${i + 1} of ${files.length}: ` : '';
      const twin = this.songs.find((s) => s.file === file.name && s.size === file.size);
      if (twin) {
        last = twin;
        this.deps.toast(`${twin.title} is already here.`);
        continue;
      }
      const known = this.waiting.find((s) => s.file === file.name && s.size === file.size);
      if (known) {
        last = known;
        added += 1;
        this.waiting = this.waiting.filter((s) => s !== known);
        await this.keep(known, new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' }));
        continue;
      }
      this.detail = null;
      this.setBusy(`${count}Reading ${file.name}`, 0);
      try {
        last = await this.addOne(file, count);
        added += 1;
      } catch (error) {
        const why = error instanceof Error ? error.message : '';
        this.deps.toast(
          why === 'long' ? `${file.name} is too long. Songs can be up to ${MAX_SECONDS / 60} minutes.`
          : why === 'short' ? `${file.name} is too short to play.`
          : `${file.name} can’t be read here. MP3, M4A and WAV work best.`,
        );
      }
    }
    this.busy = '';
    if (!last) { this.paint(); return; }
    this.deps.pick(last.id as unknown as TrackId);
    if (added > 1) this.toList();
    else {
      this.detail = last.id;
      this.paint();
    }
  }

  private async addOne(file: File, count: string, pinned: (e: Envelopes, duration: number) => Pinned = () => ({})): Promise<OwnSong> {
    const bytes = await file.arrayBuffer();
    const tag = readTag(bytes);
    const named = nameFromFile(file.name);
    const { samples, rate } = await decode(bytes);
    const duration = samples.length / rate;
    if (duration > MAX_SECONDS) throw new Error('long');
    if (duration < MIN_SECONDS) throw new Error('short');
    const say = async (share: number): Promise<void> => { this.setBusy(`${count}Finding the beat`, share); await rest(); };
    const env = await envelopes(samples, rate, (d) => say(d * 0.7));
    const reading = await readEnvelopes(env, duration, pinned(env, duration), (d) => say(0.7 + d * 0.3));
    const song: OwnSong = {
      v: 1,
      id: `own:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      title: (tag.title || named.title).slice(0, 80),
      artist: (tag.artist || named.artist).slice(0, 80),
      file: file.name,
      size: file.size,
      duration,
      bpm: reading.bpm,
      offset: reading.offset,
      steadiness: reading.steadiness,
      preview: reading.preview,
      hits: packHits(reading.accents),
      added: Date.now(),
    };
    // A plain copy of the bytes: a file picked on a phone can stop being readable later.
    const copy = new Blob([bytes], { type: file.type || 'audio/mpeg' });
    await this.keep(song, copy, env);
    return song;
  }

  private async keep(song: OwnSong, copy: Blob | null, env?: Envelopes): Promise<void> {
    try {
      if (copy) await this.shelf.add(song, copy);
      else await this.shelf.save(song);
    } catch {
      this.deps.toast('This browser has no room to keep the song. It will be gone when you close the game.');
    }
    void navigator.storage?.persist?.().catch(() => false);
    if (env) this.heard = { id: song.id, envelopes: env, duration: song.duration };
    this.urls.set(song.id, copy ? URL.createObjectURL(copy) : this.deps.shipped(song.base!));
    this.songs.push(song);
    this.share();
  }

  private setBusy(label: string, share: number): void {
    const first = !this.busy;
    this.busy = label;
    if (first) this.paint();
    const line = this.root.querySelector('.own-busy p');
    if (line) line.textContent = label;
    this.root.querySelector<HTMLElement>('.own-busy i')?.style.setProperty('transform', `scaleX(${Math.max(0.02, share)})`);
  }

  // ---- changing a song ---------------------------------------------------------------------

  private async store(song: OwnSong): Promise<void> {
    this.songs = this.songs.map((s) => (s.id === song.id ? song : s));
    this.share();
    try {
      await this.shelf.save(song);
    } catch {
      this.deps.toast('That change could not be saved.');
    }
  }

  private async listen(song: OwnSong): Promise<Heard> {
    if (this.heard?.id === song.id) return this.heard;
    const bytes = await (await fetch(this.urls.get(song.id)!)).arrayBuffer();
    const { samples, rate } = await decode(bytes);
    this.heard = { id: song.id, envelopes: await envelopes(samples, rate, rest), duration: samples.length / rate };
    return this.heard;
  }

  /** Works the notes out again around a new tempo or first beat. */
  private async retime(id: OwnId, pinned: Pinned, tapped?: number, hold = false): Promise<void> {
    const song = this.get(id);
    if (!song) return;
    const turn = ++this.redo;
    // Show and sound the new numbers at once. The notes follow a moment later.
    const quick: OwnSong = { ...song, bpm: pinned.bpm ?? song.bpm, offset: pinned.offset ?? song.offset };
    // Drawn notes ride along with a small nudge, but stay on the music when the beat is only counted differently.
    if (hold) quick.charts = moveGrid(song.charts, song, quick);
    this.songs = this.songs.map((s) => (s.id === id ? quick : s));
    this.paintBeat();
    try {
      const heard = await this.listen(song);
      if (turn !== this.redo) return;
      const settled = tapped ? { bpm: settleTempo(heard.envelopes, tapped) } : pinned;
      const reading: SongReading = await readEnvelopes(heard.envelopes, heard.duration, settled, rest);
      if (turn !== this.redo || !this.get(id)) return;
      const now = this.get(id)!;
      await this.store({ ...now, bpm: reading.bpm, offset: reading.offset, steadiness: reading.steadiness, preview: reading.preview, hits: packHits(reading.accents) });
      this.paintBeat();
    } catch {
      this.deps.toast('The song file could not be read.');
    }
  }

  private tap(): void {
    const song = this.detail && this.get(this.detail);
    if (!song) return;
    const now = performance.now();
    if (this.taps.length && now - this.taps[this.taps.length - 1] > 2000) this.taps = [];
    this.taps.push(now);
    const n = this.taps.length;
    const say = this.root.querySelector('[data-own="tap"]');
    if (n < 8) {
      if (say) say.textContent = `Keep tapping, ${8 - n} more`;
      return;
    }
    if (say) say.textContent = 'Tap the beat';
    const bpm = (60000 * (n - 1)) / (now - this.taps[0]);
    this.taps = [];
    if (bpm >= OWN_BPM_MIN && bpm <= OWN_BPM_MAX) void this.retime(song.id, { bpm }, bpm);
  }

  // ---- hearing the beat --------------------------------------------------------------------

  private startCheck(song: OwnSong): void {
    this.deps.unlock();
    this.clicked = -1;
    this.deps.play(this.urls.get(song.id)!, Math.max(0, song.preview[0]));
    this.checking = requestAnimationFrame(this.check);
    this.paintBeat();
  }

  private stopCheck(): void {
    if (!this.checking) return;
    cancelAnimationFrame(this.checking);
    this.checking = 0;
    this.deps.stop();
    this.paintBeat();
  }

  private check = (): void => {
    const song = this.detail && this.get(this.detail);
    if (!song) { this.stopCheck(); return; }
    this.checking = requestAnimationFrame(this.check);
    const at = this.deps.songTime();
    if (at > song.duration - 0.5) { this.stopCheck(); return; }
    const gap = 60 / song.bpm;
    // Clicks are placed on the audio clock a little ahead, so a slow frame never makes one late.
    const next = Math.ceil((at + 0.02 - song.offset) / gap);
    const when = song.offset + next * gap;
    if (when - at < 0.12 && Math.abs(when - this.clicked) > gap * 0.4) {
      this.clicked = when;
      if (next >= 0) this.deps.click(when, ((next % 4) + 4) % 4 === 0);
    }
    const now = Math.floor((at - song.offset) / gap);
    this.root.querySelectorAll('.own-lights i').forEach((el, i) => el.toggleAttribute('data-on', i === ((now % 4) + 4) % 4));
  };

  // ---- drawing -----------------------------------------------------------------------------

  private paint(): void {
    if (!this.isOpen || this.editor) return;
    const song = this.detail && this.get(this.detail);
    this.root.innerHTML = `<div class="own-page">${
      this.busy ? this.busyHtml() : this.offered ? this.offerHtml(this.offered) : song ? this.songHtml(song) : this.listHtml()
    }</div>`;
    if (song && !this.busy) this.paintBeat();
  }

  private head(title: string, back: string, act: string): string {
    return `<header><h2 tabindex="-1">${title}</h2><button type="button" class="own-quiet" data-own="${act}">${back}</button></header>`;
  }

  private busyHtml(): string {
    return `${this.head('Your songs', 'Back to menu', 'close')}<div class="own-busy" role="status"><p>${esc(this.busy)}</p><div><i></i></div></div>`;
  }

  private listHtml(): string {
    const rows = this.songs.map((s) => `
      <li><button type="button" class="own-song" data-own="open" data-id="${s.id}"><b>${Math.round(s.bpm)}</b><span><strong>${esc(s.title)}</strong><small>${esc(s.artist || 'Unknown artist')}, ${clock(s.duration)}</small></span></button>
      <button type="button" class="own-play" data-own="start" data-id="${s.id}" aria-label="Play ${esc(s.title)}">Play</button></li>`).join('');
    return `
      ${this.head('Your songs', 'Back to menu', 'close')}
      <p class="own-lede">Pick music files from this device. Fourbeat finds the beat and makes the notes. Files stay on this device and work offline.</p>
      <button type="button" class="own-go" data-own="add">Add songs</button>
      ${this.waiting.length ? `<p class="own-lede">Your backup came without the music for ${this.waiting.map((s) => esc(s.file || s.title)).join(', ')}. Add the same ${this.waiting.length === 1 ? 'file' : 'files'} again and your notes come back.</p>` : ''}
      ${rows ? `<ul class="own-list">${rows}</ul>` : ''}
      <label class="own-remix">Make your own chart for a Fourbeat song
        <select id="own-base"><option value="">Choose a song</option>${TRACK_LIST.map((id) => `<option value="${id}">${esc(trackMeta(id).title)}</option>`).join('')}</select>
      </label>`;
  }

  private songHtml(s: OwnSong): string {
    return `
      ${this.head('Song setup', this.songs.length > 1 ? 'Your songs' : 'Back to menu', this.songs.length > 1 ? 'list' : 'close')}
      <div class="own-names">
        <label>Title<input id="own-title" maxlength="80" autocomplete="off" value="${esc(s.title)}"></label>
        <label>Artist<input id="own-artist" maxlength="80" autocomplete="off" value="${esc(s.artist)}"></label>
      </div>
      <div class="own-draw"><button type="button" data-own="edit">Edit the notes</button><button type="button" data-own="share">${s.base && this.deps.post ? 'Share a link' : 'Share the chart'}</button>${s.base && this.deps.post && this.posting !== s.id ? '<button type="button" data-own="post">Post for everyone</button>' : ''}</div>
      ${s.base && this.deps.post && this.posting === s.id ? this.postHtml(s, this.deps.post.name()) : ''}
      ${s.base ? '' : `<section class="own-beat" aria-label="Beat">
        <div class="own-lights" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <button type="button" class="own-check" data-own="check"></button>
        <p id="own-note"></p>
        <h3>Tempo</h3>
        <div class="own-row">
          <button type="button" data-own="bpm" data-by="-0.5" aria-label="Slower by half a beat per minute">−</button>
          <label class="own-bpm"><input id="own-bpm" inputmode="decimal" autocomplete="off" aria-label="Beats per minute"><span>BPM</span></label>
          <button type="button" data-own="bpm" data-by="0.5" aria-label="Faster by half a beat per minute">+</button>
        </div>
        <div class="own-row">
          <button type="button" data-own="times" data-by="0.5">Half</button>
          <button type="button" data-own="times" data-by="2">Double</button>
          <button type="button" data-own="tap">Tap the beat</button>
        </div>
        <h3>First beat <span id="own-offset"></span></h3>
        <div class="own-row">
          <button type="button" data-own="move" data-by="-0.01">Earlier</button>
          <button type="button" data-own="move" data-by="0.01">Later</button>
          <button type="button" data-own="beat" data-by="0.5">Half a beat</button>
          <button type="button" data-own="beat" data-by="1">One beat</button>
        </div>
        <button type="button" class="own-quiet" data-own="auto">Find the beat again</button>
      </section>`}
      <div class="own-actions">
        <button type="button" class="own-go" data-own="start" data-id="${s.id}">Play</button>
        <button type="button" class="own-quiet own-remove" data-own="remove">Remove song</button>
      </div>`;
  }

  private postHtml(s: OwnSong, name: string): string {
    const ready = LEVELS.filter((level) => enough(s.charts?.[level])).map((level) => DIFFICULTY_NAME[level]);
    if (!ready.length) return `<section class="own-post" role="status"><p>Edit the notes on at least one level first. A level needs ${MIN_NOTES} notes or more.</p><div class="own-actions"><button type="button" class="own-quiet" data-own="post-no">OK</button></div></section>`;
    return `<section class="own-post" role="status"><p>Everyone can play this in <strong>Player charts</strong>. It goes up as <strong>${esc(name)}</strong> with your notes for ${ready.join(', ')}. The title you typed stays here.</p>
      <p>You can have one chart up for each song, so this replaces an earlier one for ${esc(trackMeta(s.base!).title)}.</p>
      <div class="own-actions"><button type="button" class="own-go" data-own="post-yes">Post it</button><button type="button" class="own-quiet" data-own="post-no">Not now</button></div></section>`;
  }

  private async post(song: OwnSong, button: HTMLButtonElement): Promise<void> {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Posting…';
    const charts = Object.fromEntries(LEVELS.filter((level) => enough(song.charts?.[level])).map((level) => [level, song.charts![level]!]));
    this.deps.toast(await this.deps.post!.send({ title: '', artist: '', bpm: song.bpm, offset: song.offset, duration: song.duration, base: song.base, charts }));
    this.posting = null;
    this.paint();
  }

  private paintBeat(): void {
    const s = this.detail && this.get(this.detail);
    const box = this.root.querySelector<HTMLInputElement>('#own-bpm');
    if (!s || !box) return;
    box.value = tempo(s.bpm);
    this.root.querySelector('#own-offset')!.textContent = `${s.offset.toFixed(2)} s`;
    this.root.querySelector('[data-own="check"]')!.textContent = this.checking ? 'Stop' : 'Hear it with clicks';
    const count = LEVELS.map((d) => countNotes(s.charts?.[d] ?? madeChart(s, d)));
    this.root.querySelector('#own-note')!.textContent = s.steadiness < 0.12
      ? 'This song’s beat is hard to follow. Check that the clicks land on it before you play.'
      : `The clicks should land on the drums. Notes: ${count[0]} on Chill, ${count[1]} on Normal, ${count[2]} on Hard, ${count[3]} on Expert.`;
    if (!this.checking) this.root.querySelectorAll('.own-lights i').forEach((el) => el.removeAttribute('data-on'));
  }

  // ---- input -------------------------------------------------------------------------------

  private setTempo(song: OwnSong, bpm: number): void {
    const fit = Math.round(Math.max(OWN_BPM_MIN / 2, Math.min(OWN_BPM_MAX, bpm)) * 100) / 100;
    if (Number.isFinite(fit) && fit !== song.bpm) void this.retime(song.id, { bpm: fit, offset: song.offset }, undefined, Math.abs(Math.log2(fit / song.bpm)) > 0.4);
    else this.paintBeat();
  }

  private onChange = (event: Event): void => {
    const el = event.target as HTMLInputElement;
    if (el.id === 'own-base' && el.value) {
      void this.remix(el.value as TrackId);
      return;
    }
    const song = this.detail && this.get(this.detail);
    if (!song) return;
    if (el.id === 'own-title') void this.store({ ...song, title: el.value.trim() || song.title });
    else if (el.id === 'own-artist') void this.store({ ...song, artist: el.value.trim() });
    else if (el.id === 'own-bpm') {
      const bpm = Number(el.value.replace(',', '.'));
      if (bpm > 0) this.setTempo(song, bpm);
      else this.paintBeat();
    }
  };

  private onClick = (event: Event): void => {
    const btn = (event.target as Element).closest<HTMLButtonElement>('[data-own]');
    if (!btn) return;
    const by = Number(btn.dataset.by);
    const id = btn.dataset.id;
    const song = this.detail ? this.get(this.detail) : undefined;
    switch (btn.dataset.own) {
      case 'close': this.close(); return;
      case 'list': this.toList(); return;
      case 'add': this.deps.unlock(); this.picker.multiple = !this.offered; this.picker.click(); return;
      case 'accept': void this.takeOffer(null); return;
      case 'decline': this.offered = null; this.paint(); return;
      case 'open':
        this.detail = id as OwnId;
        this.deps.pick(id as unknown as TrackId);
        this.paint();
        this.root.scrollTop = 0;
        return;
      case 'start':
        this.close();
        this.deps.start(id as unknown as TrackId);
        return;
    }
    if (!song) return;
    const gap = 60 / song.bpm;
    switch (btn.dataset.own) {
      case 'edit': this.edit(song.id); return;
      case 'share': void this.shareChart(song); return;
      case 'post': this.posting = song.id; this.paint(); return;
      case 'post-no': this.posting = null; this.paint(); return;
      case 'post-yes': void this.post(song, btn); return;
      case 'check':
        if (this.checking) this.stopCheck();
        else this.startCheck(song);
        return;
      case 'bpm': this.setTempo(song, song.bpm + by); return;
      case 'times': this.setTempo(song, song.bpm * by); return;
      case 'move':
      case 'beat': {
        const move = btn.dataset.own === 'beat' ? by * gap : by;
        // Any beat can be the first, so moving past the start wraps to the next bar.
        const bar = gap * 4;
        const offset = Math.round((((song.offset + move) % bar) + bar) % bar * 1000) / 1000;
        void this.retime(song.id, { bpm: song.bpm, offset }, undefined, btn.dataset.own === 'beat' || Math.abs(offset - song.offset - move) > 0.001);
        return;
      }
      case 'auto': void this.retime(song.id, {}); return;
      case 'remove':
        if (this.sure !== song.id) {
          this.sure = song.id;
          btn.textContent = 'Tap again to remove it';
          return;
        }
        void this.remove(song);
    }
  };

  // ---- charts ------------------------------------------------------------------------------

  edit(id: string, level: Difficulty = this.deps.level(), from = 0): void {
    const song = this.get(id);
    if (!song) return;
    if (!this.isOpen) this.open(id);
    this.stopCheck();
    this.closeEditor();
    this.detail = song.id;
    const track = song.id as unknown as TrackId;
    this.editor = new ChartEditor(this.root, song, {
      play: (at, rate) => this.deps.play(this.urls.get(song.id)!, at, rate),
      stop: this.deps.stop,
      songTime: this.deps.songTime,
      tick: this.deps.tick,
      flick: this.deps.flick,
      unlock: this.deps.unlock,
      lanes: this.deps.lanes,
      keys: this.deps.keys,
      late: this.deps.late,
      save: (at, chart) => this.draw(song.id, at, chart),
      test: (at, time) => {
        this.close();
        this.deps.test(track, at, time);
      },
      share: () => { const now = this.get(song.id); if (now) void this.shareChart(now); },
      back: () => this.leaveEditor(),
    }, level, from);
  }

  private closeEditor(): void {
    this.editor?.destroy();
    this.editor = null;
  }

  private leaveEditor(): void {
    this.closeEditor();
    this.paint();
    this.root.scrollTop = 0;
  }

  /** Every change is kept at once, and written down a moment after the last one. */
  private draw(id: OwnId, level: Difficulty, chart: DrawnNote[] | null): void {
    const song = this.get(id);
    if (!song) return;
    const charts = { ...song.charts };
    if (chart) charts[level] = chart;
    else delete charts[level];
    const next = { ...song, charts: Object.keys(charts).length ? charts : undefined };
    this.songs = this.songs.map((s) => (s.id === id ? next : s));
    this.deps.changed(id as unknown as TrackId, level);
    clearTimeout(this.saving);
    this.saving = window.setTimeout(() => { const now = this.get(id); if (now) void this.store(now); }, 300);
  }

  /** A new chart for a song that comes with the game. */
  private async remix(base: TrackId, shared?: SharedChart): Promise<void> {
    const meta = trackMeta(base);
    this.detail = null;
    this.setBusy(`Reading ${meta.title}`, 0);
    try {
      const response = await fetch(this.deps.shipped(base));
      if (!response.ok) throw new Error('offline');
      const { samples, rate } = await decode(await response.arrayBuffer());
      const duration = samples.length / rate;
      const env = await envelopes(samples, rate, async (d) => { this.setBusy(`Reading ${meta.title}`, d); await rest(); });
      const beat = { bpm: meta.bpm, offset: meta.firstBeatOffset };
      const reading = await readEnvelopes(env, duration, beat, rest);
      const song: OwnSong = {
        v: 1, id: `own:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        title: shared?.title || `${meta.title} (my chart)`, artist: shared?.artist || 'Fourbeat', file: '', size: 0, duration, ...beat,
        steadiness: 1, preview: reading.preview, hits: packHits(reading.accents), base, added: Date.now(),
        charts: shared?.charts, // same song, same beats: the ticks carry over as they are
      };
      await this.keep(song, null, env);
      this.busy = '';
      this.deps.pick(song.id as unknown as TrackId);
      this.detail = song.id;
      if (shared) this.paint();
      else this.edit(song.id);
    } catch {
      this.busy = '';
      this.deps.toast('That song could not be loaded. Check your connection and try again.');
      this.paint();
    }
  }

  private async shareChart(song: OwnSong): Promise<void> {
    const charts = Object.fromEntries(LEVELS.map((level) => [level, song.charts?.[level] ?? madeChart(song, level)]));
    const code = encodeChart({ title: song.title, artist: song.artist, bpm: song.bpm, offset: song.offset, duration: song.duration, base: song.base, charts });
    const url = `${location.origin}${location.pathname}#chart=${code}`;
    const text = song.base ? `Play my Fourbeat chart: ${song.title}` : `Play my Fourbeat chart for ${song.title}. You need your own copy of the song.`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Fourbeat chart', text, url });
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this.deps.toast(song.base ? 'Chart link copied.' : 'Chart link copied. The music is not in it, so your friend needs the song too.');
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  /** Opens a chart link. Returns false when the address holds none. */
  offer(hash: string): boolean {
    const code = /[#&]chart=([\w-]+)/.exec(hash)?.[1];
    if (!code) return false;
    this.offered = decodeChart(code);
    if (!this.offered) {
      this.deps.toast('That chart link is broken or was cut short.');
      return true;
    }
    this.closeEditor();
    this.stopCheck();
    this.open();
    return true;
  }

  private offerHtml(s: SharedChart): string {
    const shipped = s.base && (TRACK_LIST as string[]).includes(s.base);
    const levels = LEVELS.filter((l) => s.charts[l]?.length).map((l) => `${countNotes(s.charts[l]!)} notes on ${l[0].toUpperCase()}${l.slice(1)}`).join(', ');
    return `${this.head('Shared chart', 'Not now', 'decline')}
      <h3 class="own-offer">${esc(s.title)}</h3>
      <p class="own-lede">${esc(s.artist || 'Unknown artist')}, ${clock(s.duration)}, ${Math.round(s.bpm)} BPM. ${levels}.</p>
      ${shipped
        ? '<button type="button" class="own-go" data-own="accept">Add this chart</button>'
        : '<p class="own-lede">The link holds the notes, not the music. Pick your own copy of this song and the notes are lined up with it.</p><button type="button" class="own-go" data-own="add">Pick the song file</button>'}`;
  }

  private async takeOffer(file: File | null): Promise<void> {
    const shared = this.offered;
    if (!shared) return;
    this.offered = null;
    if (!file) {
      await this.remix(shared.base as TrackId, shared);
      return;
    }
    this.setBusy(`Reading ${file.name}`, 0);
    try {
      let off = 0;
      let charts = shared.charts;
      const song = await this.addOne(file, '', (env, duration) => {
        off = Math.abs(duration - shared.duration);
        // Another copy of the song can start a little earlier or later, so the notes are lined up with the music itself.
        const fullest = LEVELS.map((l) => shared.charts[l] ?? []).reduce((x, y) => (y.length > x.length ? y : x));
        const start = { bpm: shared.bpm, offset: shared.offset + findShift(env, fullest.map(([tick]) => tickTime(shared, tick))) };
        const pinned = { ...start };
        while (pinned.offset < 0) pinned.offset += 240 / shared.bpm; // cut before bar one: count from the next bar
        charts = moveGrid(charts, start, pinned) ?? charts;
        return pinned;
      });
      const next = { ...song, title: shared.title, artist: shared.artist, charts };
      await this.store(next);
      this.deps.pick(song.id as unknown as TrackId);
      this.detail = song.id;
      if (off > 2) this.deps.toast('This file’s length differs from the one the chart was made for. Check that the notes fit.');
    } catch {
      this.offered = shared;
      this.deps.toast(`${file.name} can’t be read here. MP3, M4A and WAV work best.`);
    }
    this.busy = '';
    this.paint();
  }

  private async remove(song: OwnSong): Promise<void> {
    this.stopCheck();
    try {
      await this.shelf.remove(song.id);
    } catch {
      this.deps.toast('That song could not be removed.');
      return;
    }
    this.songs = this.songs.filter((s) => s.id !== song.id);
    const url = this.urls.get(song.id);
    this.urls.delete(song.id);
    if (this.heard?.id === song.id) this.heard = null;
    this.share();
    this.deps.dropped(song.id as unknown as TrackId);
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    this.toList();
  }
}
