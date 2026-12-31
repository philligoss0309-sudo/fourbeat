
// BPM suggestion panel controller (staged review).
// State + DOM rendering. The BPM only changes inside confirm(), which runs
// only from a player tap on a "Use ..." button. Lookups never apply anything.

import {
  BPM_MAX,
  BPM_MIN,
  bpmSearchUrl,
  parseImportedSong,
  tempoChoices,
  type BpmCandidate,
  type BpmLookupProvider,
  type LookupQuery,
  type LookupResult,
  type LookupSource,
  type TempoChoices,
} from './bpm-lookup';

export interface ImportedSong {
  source: LookupSource;
  key: string;
  /** Raw title as shown by the player. */
  title: string;
  artistHint?: string;
  isrc?: string;
  durationSec?: number;
  /** BPM the player already saved for this song, if any. */
  savedBpm?: number | null;
}

export type PanelPhase = 'idle' | 'loading' | 'found' | 'no-match' | 'error' | 'applied';

export interface PanelState {
  phase: PanelPhase;
  song: ImportedSong | null;
  result: LookupResult | null;
  choices: TempoChoices | null;
  appliedBpm: number | null;
  message: string;
}

export interface BpmPanelDeps {
  provider: BpmLookupProvider;
  getSong(): ImportedSong | null;
  getCurrentBpm(): number;
  /** The game's existing BPM setter (applyBpm). Called only from confirm(). */
  applyBpm(bpm: number): void;
}

export const PRIVACY_LINE = 'Looking up sends the artist and song title to ReccoBeats.';

export function noMatchText(result: LookupResult | null): string {
  if (!result) return 'No BPM found.';
  if (result.status === 'error') return 'Lookup unavailable right now (' + result.message + '). Use search or enter the BPM yourself.';
  if (result.status !== 'no-match') return '';
  switch (result.reason) {
    case 'empty-title':
      return 'No song title yet. Load a YouTube or SoundCloud song first.';
    case 'no-results':
      return 'No match found for this artist and title.';
    case 'no-bpm':
      return 'Found the song, but no BPM is listed for it.';
  }
}

const ROUTE_LABEL: Record<string, string> = {
  saved: 'saved for this song',
  isrc: 'matched by ISRC',
  'title-search': 'title search',
  'artist-route': 'artist catalog',
};

export class BpmSuggestionPanel {
  state: PanelState = { phase: 'idle', song: null, result: null, choices: null, appliedBpm: null, message: '' };
  artistField = '';
  titleField = '';
  private token = 0;
  private applied = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: BpmPanelDeps,
  ) {
    root.addEventListener('click', (ev) => this.onClick(ev));
    root.addEventListener('input', (ev) => this.onInput(ev));
  }

  /** Test/QA visibility: how many times confirm() forwarded a BPM to the game. */
  get applyCalls(): number {
    return this.applied;
  }

  private resetFields(song: ImportedSong | null): void {
    if (!song) {
      this.artistField = '';
      this.titleField = '';
      return;
    }
    const parsed = parseImportedSong(song.title, song.source, { artist: song.artistHint });
    this.artistField = parsed.artist;
    this.titleField = parsed.title;
  }

  open(): void {
    this.root.hidden = false;
    const song = this.deps.getSong();
    this.state = { phase: 'idle', song, result: null, choices: null, appliedBpm: null, message: '' };
    this.resetFields(song);
    this.render();
  }

  close(): void {
    this.token++;
    this.root.hidden = true;
  }

  /** Called when the imported song changes; drops any stale suggestion. */
  songChanged(): void {
    const song = this.deps.getSong();
    if (this.state.song && song && this.state.song.key === song.key && this.state.song.source === song.source) return;
    this.token++;
    this.state = { phase: 'idle', song, result: null, choices: null, appliedBpm: null, message: '' };
    this.resetFields(song);
    if (!this.root.hidden) this.render();
  }

  private fieldsEdited(song: ImportedSong): boolean {
    const parsed = parseImportedSong(song.title, song.source, { artist: song.artistHint });
    return this.artistField.trim() !== parsed.artist.trim() || this.titleField.trim() !== parsed.title.trim();
  }

  private readFields(): void {
    const a = this.root.querySelector<HTMLInputElement>('[data-bpm-artist]');
    const t = this.root.querySelector<HTMLInputElement>('[data-bpm-title]');
    if (a) this.artistField = a.value;
    if (t) this.titleField = t.value;
  }

  /**
   * Run the lookup. ignoreSaved is used by "Search again", where the player
   * explicitly asks for an online lookup even though a saved BPM exists.
   */
  async suggest(ignoreSaved = false): Promise<void> {
    this.readFields();
    const song = this.deps.getSong();
    const my = ++this.token;
    this.state = { ...this.state, phase: 'loading', song, result: null, choices: null, appliedBpm: null, message: '' };
    this.render();
    const title = this.titleField.trim();
    if (!song || (!title && !song.title.trim())) {
      this.state = {
        ...this.state,
        phase: 'no-match',
        result: { status: 'no-match', query: '', reason: 'empty-title', source: this.deps.provider.name },
      };
      this.render();
      return;
    }
    const query: LookupQuery = {
      source: song.source,
      rawTitle: song.title,
      artist: this.artistField.trim(),
      title: title || song.title.trim(),
      // The ISRC belongs to the loaded recording; if the player edited the artist or
      // title, look up what they typed instead.
      isrc: this.fieldsEdited(song) ? undefined : song.isrc,
      durationSec: song.durationSec,
      savedBpm: ignoreSaved ? null : song.savedBpm ?? null,
    };
    const result = await this.deps.provider.lookup(query);
    if (my !== this.token) return; // song changed or panel closed meanwhile
    this.showResult(result);
  }

  /** Show a result without a network call (used by tests and review captures). */
  showResult(result: LookupResult): void {
    const base = { ...this.state, result, appliedBpm: null, message: '' };
    if (result.status === 'found') {
      this.state = { ...base, phase: 'found', choices: tempoChoices(result.candidate.bpm) };
    } else {
      this.state = { ...base, phase: result.status === 'error' ? 'error' : 'no-match', choices: null };
    }
    this.render();
  }

  /**
   * The only path that changes the BPM. value comes from a tapped choice or
   * the manual field; it is clamped to the 60-220 slider range.
   */
  confirm(value: number): boolean {
    if (!Number.isFinite(value) || value <= 0) {
      this.state = { ...this.state, message: 'Enter a BPM between 60 and 220.' };
      this.render();
      return false;
    }
    const bpm = Math.round(Math.min(BPM_MAX, Math.max(BPM_MIN, value)));
    this.applied++;
    this.deps.applyBpm(bpm);
    this.state = { ...this.state, phase: 'applied', appliedBpm: bpm, message: '' };
    this.render();
    return true;
  }

  private onInput(ev: Event): void {
    const t = ev.target as HTMLInputElement | null;
    if (!t || typeof t.hasAttribute !== 'function') return;
    if (t.hasAttribute('data-bpm-artist')) this.artistField = t.value;
    else if (t.hasAttribute('data-bpm-title')) this.titleField = t.value;
    else return;
    const link = this.root.querySelector<HTMLAnchorElement>('[data-bpm-search]');
    if (link) {
      link.href = bpmSearchUrl(this.artistField, this.titleField);
      link.textContent = this.searchLabel();
    }
  }

  private onClick(ev: Event): void {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-bpm-action]');
    if (!target || !this.root.contains(target)) return;
    const action = target.dataset.bpmAction;
    if (action === 'suggest') void this.suggest(false);
    else if (action === 'search-again') void this.suggest(true);
    else if (action === 'close') this.close();
    else if (action === 'use') this.confirm(Number(target.dataset.bpm));
    else if (action === 'manual') {
      const input = this.root.querySelector<HTMLInputElement>('[data-bpm-manual]');
      this.confirm(input && input.value.trim() !== '' ? Number(input.value) : NaN);
    }
  }

  private esc(s: string): string {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return s.replace(/[&<>"']/g, (c) => map[c]);
  }

  private searchLabel(): string {
    const q = [this.artistField, this.titleField].map((s) => s.trim()).filter(Boolean).join(' ');
    return 'Search Google for "' + (q || 'this song') + ' bpm" (opens a new tab)';
  }

  private candidateLabel(c: BpmCandidate): string {
    return this.esc(c.artist ? c.artist + ' - ' + c.title : c.title);
  }

  private fieldsHtml(): string {
    return (
      '<div class="bpm-suggest-fields">' +
      '<label>Artist <input data-bpm-artist type="text" value="' + this.esc(this.artistField) + '" placeholder="Artist" aria-label="Artist for BPM lookup" autocomplete="off" /></label>' +
      '<label>Title <input data-bpm-title type="text" value="' + this.esc(this.titleField) + '" placeholder="Song title" aria-label="Title for BPM lookup" autocomplete="off" /></label>' +
      '</div>'
    );
  }

  private fallbackHtml(): string {
    const href = this.esc(bpmSearchUrl(this.artistField, this.titleField));
    return (
      '<div class="bpm-suggest-fallback">' +
      '<a class="bpm-suggest-search" data-bpm-search href="' + href + '" target="_blank" rel="noopener noreferrer">' + this.esc(this.searchLabel()) + '</a>' +
      '<div class="bpm-suggest-manual"><label>Enter BPM <input data-bpm-manual type="number" inputmode="numeric" min="' + BPM_MIN + '" max="' + BPM_MAX +
      '" step="1" placeholder="60-220" aria-label="Manual BPM" /></label>' +
      '<button type="button" data-bpm-action="manual">Use entered BPM</button></div>' +
      '<p class="bpm-suggest-note">Or use Tap tempo above.</p></div>'
    );
  }

  private privacyHtml(): string {
    return '<p class="bpm-suggest-privacy" data-bpm-privacy>' + PRIVACY_LINE + '</p>';
  }

  render(): void {
    const s = this.state;
    const song = s.song;
    const rawTitle = song?.title?.trim() || '';
    const sourceName = song?.source === 'soundcloud' ? 'SoundCloud' : 'YouTube';
    const current = this.deps.getCurrentBpm();
    const saved = song?.savedBpm ?? null;
    let body = '';
    const head =
      '<div class="bpm-suggest-head"><strong>BPM suggestion</strong><button type="button" class="ghost bpm-suggest-close" data-bpm-action="close" aria-label="Close BPM suggestion">&#10005;</button></div>' +
      '<p class="bpm-suggest-song">' + (rawTitle ? sourceName + ': <b>' + this.esc(rawTitle) + '</b>' : 'No imported song loaded yet.') + '</p>' +
      '<p class="bpm-suggest-current">Current BPM: <b data-bpm-current>' + current + '</b>' +
      (saved !== null ? ' &middot; <span data-bpm-saved>saved for this song: ' + saved + '</span>' : '') + '</p>';

    const searchAgain = '<button type="button" class="ghost" data-bpm-action="search-again">Search again</button>';

    if (s.phase === 'idle') {
      body =
        this.fieldsHtml() +
        '<p class="bpm-suggest-note">Check the artist and title, then look up. Nothing changes until you confirm.</p>' +
        (saved !== null ? '<p class="bpm-suggest-note" data-bpm-saved-note>You already saved ' + saved + ' BPM for this song. Your saved BPM stays unless you tap a choice.</p>' : '') +
        '<button type="button" class="bpm-suggest-primary" data-bpm-action="suggest"' + (rawTitle ? '' : ' disabled') + '>Suggest BPM</button>' +
        this.fallbackHtml() + this.privacyHtml();
    } else if (s.phase === 'loading') {
      body = '<p class="bpm-suggest-note" role="status">Looking up "' + this.esc([this.artistField, this.titleField].filter(Boolean).join(' - ')) + '"...</p>';
    } else if (s.phase === 'found' && s.result?.status === 'found' && s.choices) {
      const c = s.choices;
      const res = s.result;
      const cand = res.candidate;
      const isSaved = res.route === 'saved';
      const shown = isSaved ? cand.bpm : c.suggested;
      let chips = '';
      if (!isSaved && c.ambiguous) {
        chips =
          '<div class="bpm-suggest-flag" data-bpm-flag>Possible half / double tempo. Beat trackers often report half or double the felt tempo, so pick the one that matches the beat.</div>' +
          '<div class="bpm-suggest-choices" data-bpm-choices>' +
          (c.half !== null ? '<button type="button" data-bpm-action="use" data-bpm="' + c.half + '">Use &frac12;&times; &middot; ' + c.half + '</button>' : '') +
          (c.double !== null ? '<button type="button" data-bpm-action="use" data-bpm="' + c.double + '">Use 2&times; &middot; ' + c.double + '</button>' : '') +
          '</div>';
      }
      const rawNote = !isSaved && c.defaultChanged
        ? '<small data-bpm-raw>Source says ' + c.raw + '; ' + (c.raw < 90 ? 'doubled' : 'halved') + ' as the default suggestion.</small>'
        : '';
      const others = isSaved ? [] : res.alternates.filter((a) => Math.round(a.bpm) !== Math.round(cand.bpm)).slice(0, 2);
      body =
        '<div class="bpm-suggest-result" data-bpm-suggestion="' + shown + '" data-bpm-route="' + res.route + '"><span>' + (isSaved ? 'Saved BPM' : 'Suggested BPM') + '</span><b>' +
        shown + '</b>' + rawNote +
        '<small>' + (isSaved ? 'Already saved for this song' : 'Matched: ' + this.candidateLabel(cand) + ' &middot; ' + this.esc(res.source) + ' (' + ROUTE_LABEL[res.route] + ')') + '</small></div>' +
        '<button type="button" class="bpm-suggest-primary" data-bpm-action="use" data-bpm="' + shown + '">Use ' + shown + ' BPM</button>' +
        chips +
        (others.length
          ? '<p class="bpm-suggest-note">Other editions: ' +
            others.map((o) => '<button type="button" class="ghost" data-bpm-action="use" data-bpm="' + Math.round(o.bpm) + '">' + this.candidateLabel(o) + ' &middot; ' + Math.round(o.bpm) + '</button>').join(' ') +
            '</p>'
          : '') +
        '<p class="bpm-suggest-note">Your BPM stays at ' + current + ' until you tap a choice.</p>' +
        this.fieldsHtml() + searchAgain +
        this.fallbackHtml() + (isSaved ? '' : this.privacyHtml());
    } else if (s.phase === 'no-match' || s.phase === 'error') {
      body =
        '<div class="bpm-suggest-nomatch" data-bpm-nomatch role="status">' + this.esc(noMatchText(s.result)) + '</div>' +
        '<p class="bpm-suggest-note">Your BPM is unchanged at ' + current + '. Edit the artist or title and search again, search the web, enter a BPM, or use Tap tempo.</p>' +
        this.fieldsHtml() + searchAgain +
        this.fallbackHtml() + this.privacyHtml();
    } else if (s.phase === 'applied') {
      body =
        '<div class="bpm-suggest-applied" data-bpm-applied role="status">BPM set to <b>' + s.appliedBpm + '</b>.</div>' +
        '<button type="button" class="ghost" data-bpm-action="close">Done</button>';
    }
    const msg = s.message ? '<p class="bpm-suggest-msg" role="alert">' + this.esc(s.message) + '</p>' : '';
    this.root.innerHTML = head + body + msg;
  }
}
