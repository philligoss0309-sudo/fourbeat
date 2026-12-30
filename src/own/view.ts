/** The "Your songs" screen: add music, check that the beat sits right, play it. */
import './own.css';
import type { Track } from '../tracks';
import { chartFromAccents } from '../chart';
import type { TrackId } from '../types';
import { envelopes, OWN_BPM_MAX, OWN_BPM_MIN, readEnvelopes, settleTempo, type Envelopes, type Pinned, type SongReading } from './tempo';
import { asTrack, MAX_SECONDS, MIN_SECONDS, nameFromFile, packHits, readTag, SongShelf, unpackHits, type OwnId, type OwnSong } from './songs';

export interface OwnSongsDeps {
  /** Song sound for checking the beat. */
  play: (url: string, from: number) => void;
  stop: () => void;
  songTime: () => number;
  click: (songSec: number, strong: boolean) => void;
  unlock: () => void;
  setTracks: (tracks: Track[]) => void;
  /** Makes this the picked song and shows it on the menu. */
  pick: (id: TrackId) => void;
  start: (id: TrackId) => void;
  /** The picked song was removed. */
  dropped: (id: TrackId) => void;
  closed: () => void;
  toast: (text: string) => void;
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

interface Heard {
  id: string;
  envelopes: Envelopes;
  duration: number;
}

export class OwnSongs {
  private shelf = new SongShelf();
  private songs: OwnSong[] = [];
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
  isOpen = false;
  ready: Promise<void>;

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
    return this.songs.find((s) => s.id === id);
  }

  private async load(): Promise<void> {
    try {
      const songs = await this.shelf.all();
      for (const song of songs) {
        const file = await this.shelf.file(song.id);
        if (!file) continue;
        this.urls.set(song.id, URL.createObjectURL(file));
        this.songs.push(song);
      }
    } catch {
      /* private browsing without storage: the screen says so when a song is added */
    }
    this.share();
  }

  private share(): void {
    this.deps.setTracks(this.songs.map((s) => asTrack(s, this.urls.get(s.id) ?? '')));
  }

  // ---- open and close ----------------------------------------------------------------------

  open(id?: string): void {
    this.isOpen = true;
    this.root.hidden = false;
    this.detail = id && this.get(id) ? (id as OwnId) : null;
    this.sure = null;
    this.paint();
    this.root.scrollTop = 0;
    this.root.querySelector<HTMLElement>('h2')?.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.stopCheck();
    this.isOpen = false;
    this.root.hidden = true;
    this.root.innerHTML = '';
    this.deps.closed();
  }

  /** Escape or the back button: one step out. Returns false when there was nothing to leave. */
  back(): boolean {
    if (!this.isOpen) return false;
    if (this.detail && this.songs.length > 1) this.toList();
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

  private async addOne(file: File, count: string): Promise<OwnSong> {
    const bytes = await file.arrayBuffer();
    const tag = readTag(bytes);
    const named = nameFromFile(file.name);
    const { samples, rate } = await decode(bytes);
    const duration = samples.length / rate;
    if (duration > MAX_SECONDS) throw new Error('long');
    if (duration < MIN_SECONDS) throw new Error('short');
    const say = async (share: number): Promise<void> => { this.setBusy(`${count}Finding the beat`, share); await rest(); };
    const env = await envelopes(samples, rate, (d) => say(d * 0.7));
    const reading = await readEnvelopes(env, duration, {}, (d) => say(0.7 + d * 0.3));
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
    try {
      await this.shelf.add(song, copy);
    } catch {
      this.deps.toast('This browser has no room to keep the song. It will be gone when you close the game.');
    }
    void navigator.storage?.persist?.().catch(() => false);
    this.heard = { id: song.id, envelopes: env, duration };
    this.urls.set(song.id, URL.createObjectURL(copy));
    this.songs.push(song);
    this.share();
    return song;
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
  private async retime(id: OwnId, pinned: Pinned, tapped?: number): Promise<void> {
    const song = this.get(id);
    if (!song) return;
    const turn = ++this.redo;
    // Show and sound the new numbers at once. The notes follow a moment later.
    const quick: OwnSong = { ...song, bpm: pinned.bpm ?? song.bpm, offset: pinned.offset ?? song.offset };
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
    if (!this.isOpen) return;
    const song = this.detail && this.get(this.detail);
    this.root.innerHTML = `<div class="own-page">${
      this.busy ? this.busyHtml() : song ? this.songHtml(song) : this.listHtml()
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
      ${rows ? `<ul class="own-list">${rows}</ul>` : ''}`;
  }

  private songHtml(s: OwnSong): string {
    return `
      ${this.head('Song setup', this.songs.length > 1 ? 'Your songs' : 'Back to menu', this.songs.length > 1 ? 'list' : 'close')}
      <div class="own-names">
        <label>Title<input id="own-title" maxlength="80" autocomplete="off" value="${esc(s.title)}"></label>
        <label>Artist<input id="own-artist" maxlength="80" autocomplete="off" value="${esc(s.artist)}"></label>
      </div>
      <section class="own-beat" aria-label="Beat">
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
      </section>
      <div class="own-actions">
        <button type="button" class="own-go" data-own="start" data-id="${s.id}">Play</button>
        <button type="button" class="own-quiet own-remove" data-own="remove">Remove song</button>
      </div>`;
  }

  private paintBeat(): void {
    const s = this.detail && this.get(this.detail);
    const box = this.root.querySelector<HTMLInputElement>('#own-bpm');
    if (!s || !box) return;
    box.value = tempo(s.bpm);
    this.root.querySelector('#own-offset')!.textContent = `${s.offset.toFixed(2)} s`;
    this.root.querySelector('[data-own="check"]')!.textContent = this.checking ? 'Stop' : 'Hear it with clicks';
    const count = (['chill', 'normal', 'hard'] as const).map((d) => s.charts?.[d]?.length ?? chartFromAccents(unpackHits(s.hits), d, `synth:${s.id}`, s.bpm).length);
    this.root.querySelector('#own-note')!.textContent = s.steadiness < 0.12
      ? 'This song’s beat is hard to follow. Check that the clicks land on it before you play.'
      : `The clicks should land on the drums. Notes: ${count[0]} on Chill, ${count[1]} on Normal, ${count[2]} on Hard.`;
    if (!this.checking) this.root.querySelectorAll('.own-lights i').forEach((el) => el.removeAttribute('data-on'));
  }

  // ---- input -------------------------------------------------------------------------------

  private setTempo(song: OwnSong, bpm: number): void {
    const fit = Math.round(Math.max(OWN_BPM_MIN / 2, Math.min(OWN_BPM_MAX, bpm)) * 100) / 100;
    if (Number.isFinite(fit) && fit !== song.bpm) void this.retime(song.id, { bpm: fit, offset: song.offset });
    else this.paintBeat();
  }

  private onChange = (event: Event): void => {
    const el = event.target as HTMLInputElement;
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
      case 'add': this.deps.unlock(); this.picker.click(); return;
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
        void this.retime(song.id, { bpm: song.bpm, offset });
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
    if (url) URL.revokeObjectURL(url);
    this.toList();
  }
}
