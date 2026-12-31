/** Online versus flow: lobby, synchronised start, live panels, results. */
import { reducedMotion } from '../stage/motion';
import './online.css';
import { characterTierFrameSrcs, FRAME_TIERS, victoryFrameSrcs } from '../dancers/characters';
import type { CharacterId } from '../dancers/characters';
import type { Splash, VersusEffects, VersusPlayer } from '../effects/versus';
import type { Scene } from '../stage/backdrop';
import type { Room } from '../sound/room-music';
import type { TrackId } from '../rules/types';
import { trackMeta } from '../songs/tracks';
import { inviteText, inviteUrl } from './invite';
import { phoneDancersHtml, phoneEntryHtml, phoneFaceHtml, phoneJoiningHtml, phonePickerHtml, phoneResultsHtml, phoneRoomHtml, phoneSized } from './phone';
import { faceOffMs } from '../menu/face-off';
import { cleanCodeInput, CODE_LENGTH, makeGuestName } from './codes';
import { Hud, type LivePlayer } from './hud';
import type { OnlineBattle } from '../battle/mode';
import { emoteOf, Emotes } from './emotes';
import type { BattleWire, ClientMessage, MatchInfo, MatchSettings, PlayerStats, RelayFeature, ResultRow, RoomState, ServerMessage } from './protocol';
import { INVITE_HOLD_MS, FINISH_GRACE_MS, LOAD_TIMEOUT_MS, START_DELAY_MS } from './room';
import { LOBBY_SILENCE_MS, MATCH_SILENCE_MS, roomUrl, WebSocketTransport } from './transport';
import { asset, BATTLE_TRACK, canShow, DIFFICULTY_LABEL, dancerMenuHtml, entryHtml, faceHtml, isOnlineTrack, lossSrc, needs, onOldRelay, ownContent, movesNote, paintCodeBoxes, pickerHtml, resultsHtml, settleMatch, roomHtml, roomStartable } from './view';
import { VERSUS_DICE_REVEAL_MS } from '../sound/versus-callouts';

/** What the game itself has to provide. */
export interface OnlineGameHost {
  selection(): MatchSettings;
  character(): CharacterId;
  setCharacter(id: CharacterId): void;
  /** Load the song and chart, and switch off assists, ghost and duo for the match. */
  prepare(settings: MatchSettings): Promise<void>;
  start(): void;
  /** Swipes, Slams and Glides are switched on here. */
  moves(): boolean;
  stats(): PlayerStats;
  beat(): number;
  /** Leave the play screen and give the player their own settings back. */
  restore(): void;
  /** Speak the result line for a dancer, after delayMs. */
  callout(id: CharacterId, result: 'win' | 'loss', delayMs: number): void;
  stopCallout(): void;
  /** Say these dancers' names, one after the other. */
  names(ids: CharacterId[]): void;
  /** Fade out the lobby music. */
  leaveRoom(): void;
  /** Speak "Ready to start?" as the lobby becomes startable. */
  readyLine(): void;
  /** Cut it off if it is still speaking. */
  stopReadyLine(): void;
  toast(message: string): void;
  /** Focus mode is on, and the keys that play the lanes. */
  focus(): boolean;
  laneKeys(): readonly string[];
  /** Plays a match of turns and attacks in place of the usual one. */
  battle: {
    prepare(settings: MatchSettings): Promise<void>;
    start(match: OnlineBattle): void;
    hear(events: readonly BattleWire[]): void;
    hearScore(score: number): void;
    retell(): void;
    rivalAway(away: boolean): void;
    rivalLeft(): void;
    stepHidden(): void;
    stats(): PlayerStats;
    /** Off the screen. */
    close(): void;
  };
  /** Splash, streaks, lead changes, last count and the result stamp. */
  fx?: VersusEffects;
}

type View = 'closed' | 'entry' | 'room' | 'match' | 'results';

const LOSS_TIMING = [800, 800, 900, 1100, 900, 1800];
const PROGRESS_MS = 150;
/** The face-off of three or four players: the same for everyone, and long enough for any one name. */
const CROWD_FACE_MS = 3300;
/** Still loading after this long: say that the others will not wait much longer. */
const SLOW_LOAD_MS = 10_000;
/** After losing the connection, keep trying to get the seat back for this long. */
export const RESUME_WINDOW_MS = 60_000;
/** A reconnect that opens but gets no answer in this time is tried again. */
const RESUME_REPLY_MS = 8_000;
const RESUME_RETRY_MS = [500, 1000, 2000, 3000];

/** The clipboard API only exists on https and localhost, so a plain-http LAN page needs the old way. */
async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* refused; try the fallback */
    }
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    /* not supported */
  }
  field.remove();
  return copied;
}

export class OnlineVersus {
  private view: View = 'closed';
  private transport: WebSocketTransport | null = null;
  /** A socket that is still connecting. */
  private opening: WebSocketTransport | null = null;
  /** Bumped whenever the player backs out, so a late connection is thrown away. */
  private session = 0;
  private songReady = false;
  /** When the relay started a match without waiting for this player, or 0. */
  private startedWithoutMe = 0;
  /** Whole seconds this player started behind the others, or 0. */
  private lateBy = 0;
  private loadNote = '';
  private loadTimer = 0;
  private resultNote = '';
  private room: RoomState | null = null;
  private me = '';
  private name = '';
  private code = '';
  private error = '';
  /** The room an invite link is opening, or ''. */
  private invited = '';
  private phone = false;
  private awake: WakeLockSentinel | null = null;
  private waking = false;
  private notice = '';
  /** The relay settles whether a match has Swipes, Slams and Glides. Older ones don't, so everyone plays plain notes. */
  private busy = false;
  /** The relay we are in a room on only accepts the first four dancers and their songs. */
  private oldRelay = false;
  /** What else the relay of this room can do. Null outside a room. */
  private can: readonly RelayFeature[] | null = null;
  /** The song to go back to when the host turns Battle off again. */
  private duelTrack = '';
  private battling = false;
  /** When the match this player came back to was started, or 0. */
  private runningSince = 0;
  /** The create or join request waiting for an answer. */
  private asked: ClientMessage | null = null;
  private settings!: MatchSettings;
  private originalCharacter: CharacterId = 'neon';
  private match: MatchInfo | null = null;
  private prepared: Promise<void> | null = null;
  private live = new Map<string, LivePlayer>();
  private rows: ResultRow[] = [];
  /** Match whose result line has been spoken, so a resent result stays quiet. */
  private calledOut = '';
  private finished = false;
  /** "Ready to start?" was spoken for the current startable spell of the lobby. */
  private readyHeard = false;
  private popup: 'picker' | 'dancer' | null = null;
  private ticker = 0;
  /** The face-off on screen while the song loads, and when every name has been said. */
  private face: { matchNo: number; until: number } | null = null;
  private faceTimer = 0;
  /** The drawn opening, for two players. Three or four keep the plain columns. */
  private splash: Splash | null = null;
  private animations: number[] = [];
  private goTimer = 0;
  private hud = new Hud();
  private root = document.createElement('div');
  private canvas = document.createElement('div');
  private waiting = document.createElement('div');
  private late = document.createElement('div');
  private offline = document.createElement('div');
  /** Opens our seat again after a lost connection, or '' on a relay that cannot hold one. */
  private token = '';
  private reconnecting = false;
  private retryTimer = 0;
  private replyTimer = 0;
  private giveUpTimer = 0;
  private host: OnlineGameHost;
  private emotes: Emotes;
  private url: string;

  constructor(host: OnlineGameHost, url: string) {
    this.host = host;
    this.url = url;
    this.emotes = new Emotes({
      send: (id) => {
        this.send({ type: 'emote', emote: id });
        this.showEmote(this.me, id);
      },
      sound: (side) => host.fx?.show.host.sound('emote', side),
      focus: () => host.focus(),
      laneKeys: () => host.laneKeys(),
    });
    this.root.id = 'online-root';
    this.root.hidden = true;
    this.canvas.className = 'ov-canvas';
    this.root.appendChild(this.canvas);
    this.waiting.className = 'ov-waiting';
    this.waiting.hidden = true;
    this.waiting.textContent = 'TRACK COMPLETE · WAITING FOR THE OTHERS…';
    this.late.className = 'ov-late';
    this.late.hidden = true;
    this.late.setAttribute('role', 'alert');
    this.offline.className = 'ov-late';
    this.offline.hidden = true;
    this.offline.setAttribute('role', 'alert');
    this.offline.textContent = 'CONNECTION LOST · RECONNECTING…';
    document.body.append(this.root, this.waiting, this.late, this.offline);
    // Closing the tab is leaving: do not have the others wait for a held seat.
    window.addEventListener('pagehide', (event) => {
      if (!event.persisted) this.send({ type: 'leave' });
    });
    this.root.addEventListener('click', (event) => {
      const el = (event.target as Element).closest<HTMLButtonElement>('[data-act]');
      if (el && !el.disabled) void this.act(el.dataset.act!);
    });
    this.root.addEventListener('input', (event) => this.onCodeInput(event.target as HTMLInputElement));
    this.root.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.target as HTMLElement).dataset.ref === 'code') void this.act('join');
    });
    for (const type of ['focusin', 'focusout']) this.root.addEventListener(type, () => this.paintCode());
    window.addEventListener('resize', () => this.fit());
    document.addEventListener('visibilitychange', () => void this.stayAwake());
  }

  /** True while the game's own menu and pause shortcuts must stay out of the way. */
  get active(): boolean {
    return this.view !== 'closed';
  }

  /** True from Start until this player's results are up. */
  /** Everyone in this match plays with Swipes, Slams and Glides. */
  get moves(): boolean {
    return this.match?.moves === true;
  }

  get inMatch(): boolean {
    return this.view === 'match';
  }

  private settledFor: ResultRow[] | null = null;
  private settledRows: ResultRow[] = [];
  /** The results in their final order, worked out once per set of rows. */
  private get ranked(): ResultRow[] {
    if (this.settledFor !== this.rows && this.room && this.match) {
      this.settledFor = this.rows;
      this.settledRows = settleMatch({ rows: this.rows, code: this.room.code, matchNo: this.match.matchNo, settings: this.match.settings }).rows;
    }
    return this.settledRows;
  }

  /** Tops of the opponent panels beside the stage. */
  get panelTops(): readonly [number | null, number | null] {
    return this.hud.tops;
  }

  /** The lights behind the lobby and results: this player's dancer on the left, a rival's on the right. */
  get scene(): Scene | null {
    if (this.root.hidden) return null;
    const base = { root: this.root, board: null, wide: true };
    if (this.view === 'results' && this.rows.length && this.room && this.match) {
      const rows = this.ranked;
      return { ...base, who: rows[0]!.character, other: rows[1]?.character, venue: rows[0]!.character };
    }
    const who = this.host.character();
    const rival = this.room?.players.find((p) => p.id !== this.me)?.character;
    return { ...base, who, other: rival, venue: who };
  }

  /** The room's song, for the screens before and after a match. */
  roomMusic(picked: TrackId): Room | null {
    if (this.view === 'match' || this.view === 'closed' || this.face) return null;
    const id = this.room ? this.room.settings.trackId : this.settings.trackId;
    return { track: isOnlineTrack(id) ? (id as TrackId) : picked, place: 'lobby' };
  }

  open(): void {
    this.settings = this.host.selection();
    if (!isOnlineTrack(this.settings.trackId)) this.settings = { ...this.settings, trackId: 'neon-01' };
    this.originalCharacter = this.host.character();
    this.name = makeGuestName();
    this.code = this.error = '';
    this.show('entry');
  }

  /** Open the screens straight into a friend's room, from an invite link. */
  openInvite(code: string): void {
    if (this.view === 'match' || this.room?.code === code) return;
    if (this.view === 'closed') this.open();
    else if (this.room) this.leave();
    this.invited = this.code = code;
    void this.act('join').finally(() => {
      if (!this.error) return;
      this.invited = '';
      this.render();
    });
  }

  private fit(): void {
    const phone = phoneSized(window.innerWidth, window.innerHeight);
    if (phone !== this.phone) {
      this.phone = phone;
      this.canvas.className = phone ? 'ov-phone' : 'ov-canvas';
      if (this.view !== 'closed') this.render();
    }
    if (this.view === 'match') this.placeEmotes();
    this.canvas.style.transform = phone ? '' : `translate(-50%, -50%) scale(${Math.min(window.innerWidth / 1280, window.innerHeight / 800)})`;
  }

  private show(view: View): void {
    if (this.view === 'results' && view !== 'results') this.host.stopCallout();
    this.view = view;
    if (view !== 'match') this.endBattle();
    if (view !== 'room') this.endFace();
    this.popup = null;
    this.stopAnimations();
    this.root.hidden = view === 'closed' || view === 'match';
    this.root.dataset.view = view;
    if (view !== 'match') {
      this.host.fx?.end();
      this.hud.hide();
      this.waiting.hidden = true;
      this.late.hidden = true;
    }
    this.fit();
    this.render();
    void this.stayAwake();
  }

  /** A phone that sleeps in the lobby loses its room, so keep the screen on until the player leaves. */
  private async stayAwake(): Promise<void> {
    const wanted = (): boolean => Boolean(this.room) && !document.hidden;
    if (!wanted()) {
      void this.awake?.release().catch(() => {});
      this.awake = null;
      return;
    }
    if (this.awake || this.waking || !navigator.wakeLock) return;
    this.waking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => {
        if (this.awake === lock) this.awake = null;
      });
      if (wanted()) this.awake = lock;
      else void lock.release().catch(() => {});
    } catch {
      /* battery saver or an older browser: the screen may sleep */
    }
    this.waking = false;
  }

  /** Once on this device each time the lobby it is showing becomes startable. */
  private checkReady(): void {
    if (!this.room || !roomStartable(this.room)) this.readyHeard = false;
    else if (this.view === 'room' && !this.readyHeard && !this.reconnecting) {
      this.readyHeard = true;
      this.host.readyLine();
    }
  }

  private placeEmotes(): void {
    const on = this.room && !this.face && !this.popup && this.can?.includes('emote');
    this.emotes.update(!on ? 'off' : this.view === 'match' ? (this.battling ? 'battle' : 'match') : this.view === 'room' || this.view === 'results' ? 'page' : 'off', this.phone);
  }

  private showEmote(id: string, emote: string): void {
    const player = this.room?.players.find((p) => p.id === id);
    if (player && emoteOf(emote)) this.emotes.show(emote, player.character, player.name, id === this.me);
  }

  private endBattle(): void {
    if (!this.battling) return;
    this.battling = false;
    this.host.battle.close();
  }

  private render(): void {
    this.checkReady();
    this.placeEmotes();
    const scrolled = [...this.canvas.querySelectorAll('.ph-body, [data-ref="songs"]')].map((el) => [el.className, el.getAttribute('data-ref'), el.scrollTop] as const);
    this.paint();
    for (const [name, ref, top] of scrolled) {
      const el = [...this.canvas.querySelectorAll('.ph-body, [data-ref="songs"]')].find((e) => e.className === name && e.getAttribute('data-ref') === ref);
      if (el) el.scrollTop = top;
    }
  }

  private paint(): void {
    const { phone } = this;
    if (this.room?.phase === 'lobby') this.endFace();
    if (this.face && this.room && this.match) return this.paintFace();
    const picking = this.view === 'entry' ? this.settings : this.room?.settings;
    const picker = this.popup === 'picker' && picking;
    // On a computer a picker is a page of its own; on a phone it slides up over the page.
    if (picker && !phone) {
      this.canvas.innerHTML = pickerHtml(picking, this.view === 'room' && this.oldRelay, this.can);
      return;
    }
    if (this.popup === 'dancer' && !phone) {
      this.canvas.innerHTML = dancerMenuHtml(this.oldRelay, this.host.character());
      return;
    }
    if (this.view === 'entry' && this.invited && phone) {
      this.canvas.innerHTML = phoneJoiningHtml(this.invited);
    } else if (this.view === 'entry') {
      const hadFocus = document.activeElement?.getAttribute('data-ref') === 'code';
      this.canvas.innerHTML = (phone ? phoneEntryHtml : entryHtml)({ name: this.name, code: this.code, settings: this.settings, busy: this.busy, error: this.error });
      if (hadFocus) this.codeInput()?.focus();
      this.paintCode();
    } else if (this.view === 'room' && this.room) {
      this.canvas.innerHTML = (phone ? phoneRoomHtml : roomHtml)({ room: this.room, me: this.me, notice: this.notice, moves: this.can?.includes('moves') ? movesNote(this.room, this.me) : '', loading: this.room.phase !== 'lobby', loadNote: this.loadNote });
    } else if (this.view === 'results' && this.room) {
      this.stopAnimations();
      this.canvas.innerHTML = (phone ? phoneResultsHtml : resultsHtml)({ rows: this.rows, me: this.me, host: this.room.hostId === this.me, code: this.room.code, settings: this.match!.settings, matchNo: this.match!.matchNo, notice: this.notice || this.resultNote });
      this.startAnimations();
    } else {
      this.canvas.innerHTML = '';
    }
    if (picker) this.canvas.insertAdjacentHTML('beforeend', phonePickerHtml(picking, this.view === 'room' && this.oldRelay, this.can));
    if (this.popup === 'dancer') this.canvas.insertAdjacentHTML('beforeend', phoneDancersHtml(this.host.character(), this.oldRelay));
  }

  /** Everyone's dancer and name, up while the song loads. Drawn once, so its entrance plays once. */
  private paintFace(): void {
    const { match, face } = this;
    if (!match || !face) return;
    if (!this.canvas.querySelector(`[data-face="${face.matchNo}"]`)) this.canvas.innerHTML = (this.phone ? phoneFaceHtml : faceHtml)(match, this.me);
    if (!this.splash) this.startSplash(match);
    const note = this.canvas.querySelector<HTMLElement>('[data-ref="face-note"]')!;
    const waiting = performance.now() >= face.until;
    note.textContent = this.loadNote || (!waiting ? '' : this.songReady ? 'Waiting for the others to load…' : 'Loading the track…');
  }

  private startSplash(match: MatchInfo): void {
    const { fx } = this.host;
    const me = match.players.find((p) => p.id === this.me);
    const rival = match.players.find((p) => p.id !== this.me);
    if (!fx || !me || !rival || match.players.length !== 2) return;
    const song = trackMeta(match.settings.trackId as TrackId);
    this.splash = fx.splash(this.root, {
      you: me.character,
      rival: rival.character,
      tags: [`${me.name} · You`, rival.name],
      tape: `${song.title}   ${Math.round(song.bpm)} BPM   ${DIFFICULTY_LABEL[match.settings.difficulty]}${match.settings.mode === 'battle' ? '   BATTLE' : ''}`,
      spoken: [...new Set([me.character, rival.character])],
      foot: this.phone ? 36 : window.innerHeight * 0.09,
      under: true,
    });
  }

  private endFace(): void {
    window.clearTimeout(this.faceTimer);
    this.splash?.stop();
    this.splash = null;
    this.face = null;
  }

  private codeInput(): HTMLInputElement | null {
    return this.canvas.querySelector<HTMLInputElement>('[data-ref="code"]');
  }

  private paintCode(): void {
    if (this.view === 'entry') paintCodeBoxes(this.canvas, this.code, document.activeElement === this.codeInput());
  }

  private onCodeInput(el: HTMLInputElement): void {
    if (el.dataset.ref !== 'code') return;
    this.code = cleanCodeInput(el.value);
    el.value = this.code;
    this.paintCode();
  }

  private send(message: ClientMessage): void {
    this.transport?.send(message);
  }

  private async connect(code: string | null, session: number): Promise<boolean> {
    // A connection left over from a refused join belongs to that code, so start a new one.
    const old = this.transport;
    this.transport = null;
    old?.close();
    const transport = new WebSocketTransport(roomUrl(this.url, code));
    transport.onMessage = (m) => this.onMessage(m);
    transport.onClose = () => {
      if (this.transport !== transport) return;
      if (this.token && this.room) this.reconnect();
      else this.disconnected();
    };
    this.opening = transport;
    try {
      await transport.connect();
    } catch {
      return false;
    }
    if (session !== this.session) {
      transport.close();
      return false;
    }
    this.opening = null;
    this.transport = transport;
    return true;
  }

  private disconnected(): void {
    this.endSession();
    this.error = 'Lost connection to the room.';
    this.show('entry');
  }

  /** The relay holds the seat for a while. The song keeps playing while we try to take it back. */
  private reconnect(): void {
    this.transport = null;
    // A dropped player leaves the lobby not ready to start, so returning to it speaks again.
    this.readyHeard = false;
    if (!this.reconnecting) {
      this.reconnecting = true;
      this.offline.hidden = false;
      this.giveUpTimer = window.setTimeout(() => this.disconnected(), this.room?.players.length === 1 ? INVITE_HOLD_MS : RESUME_WINDOW_MS);
    }
    this.retryResume(0);
  }

  private retryResume(attempt: number): void {
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.replyTimer);
    const delay = RESUME_RETRY_MS[Math.min(attempt, RESUME_RETRY_MS.length - 1)];
    this.retryTimer = window.setTimeout(() => void this.tryResume(attempt + 1), delay);
  }

  private async tryResume(attempt: number): Promise<void> {
    const code = this.room?.code;
    if (!code || !this.reconnecting) return;
    const session = this.session;
    const transport = new WebSocketTransport(roomUrl(this.url, code));
    const again = (): void => {
      if (session !== this.session || this.transport !== transport) return;
      if (!this.reconnecting) return this.reconnect();
      this.transport = null;
      transport.close();
      this.retryResume(attempt);
    };
    transport.onMessage = (m) => {
      if (this.transport === transport) this.onMessage(m);
    };
    transport.onClose = again;
    this.opening = transport;
    try {
      await transport.connect();
    } catch {
      if (session === this.session) this.retryResume(attempt);
      return;
    }
    if (session !== this.session) return transport.close();
    this.opening = null;
    this.transport = transport;
    this.send({ type: 'resume', code, token: this.token });
    this.replyTimer = window.setTimeout(again, RESUME_REPLY_MS);
  }

  private stopReconnecting(): void {
    this.reconnecting = false;
    this.offline.hidden = true;
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.replyTimer);
    window.clearTimeout(this.giveUpTimer);
  }

  /** Back in our seat: catch up with whatever happened while the connection was down. */
  private resumed(m: Extract<ServerMessage, { type: 'resumed' }>): void {
    this.stopReconnecting();
    this.room = m.room;
    this.notice = '';
    this.watchPhase();
    this.markAway();
    const phase = m.room.phase;
    const missed = m.results && this.match && m.results.matchNo === this.match.matchNo ? m.results.rows : null;
    if (this.view === 'results') return this.render();
    if (phase === 'lobby') {
      // The match this player was loading or playing ended without them.
      if (this.match && missed) return this.showResults(missed);
      if (this.view === 'match') {
        window.clearInterval(this.ticker);
        this.host.restore();
        this.notice = 'The match ended while you were reconnecting.';
        return this.show('room');
      }
      return this.render();
    }
    if (!m.match) return this.render();
    if (this.view === 'match' && this.match?.matchNo === m.match.matchNo) {
      // Sent into a dead connection, perhaps: say again that we are done.
      if (this.battling) this.host.battle.retell();
      if (this.finished) this.send({ type: 'finish', stats: this.live.get(this.me)?.stats ?? this.stats() });
      return;
    }
    if (this.match?.matchNo !== m.match.matchNo) {
      if (this.view === 'match') this.host.restore();
      this.beginLoad(m.match, phase === 'playing');
    }
    else {
      if (m.match.runningMs) this.runningSince = performance.now() - m.match.runningMs;
      if (this.songReady) this.send({ type: 'loaded' });
    }
    // The go was sent while we were away.
    if (phase === 'playing') this.onMessage({ type: 'go', delayMs: START_DELAY_MS });
    this.render();
  }

  private markAway(): void {
    for (const p of this.room?.players ?? []) {
      const live = this.live.get(p.id);
      if (!live) continue;
      const before = Boolean(live.player.away);
      live.player = { ...live.player, away: p.away };
      if (!this.battling || p.id === this.me || before === Boolean(p.away)) continue;
      this.host.battle.rivalAway(!before);
      if (before) this.host.battle.retell(); // whatever was said meanwhile never reached them
    }
  }

  private async enter(message: ClientMessage): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.asked = message;
    this.render();
    const session = this.session;
    const ok = await this.connect(message.type === 'join' ? message.code : null, session);
    if (session !== this.session) return;
    this.busy = false;
    if (ok) this.send(message);
    else this.error = 'Could not reach the room server.';
    this.render();
  }

  private async act(action: string): Promise<void> {
    const [verb, arg] = action.split(':');
    switch (verb) {
      case 'shuffle':
        this.name = makeGuestName();
        break;
      case 'create':
        return this.enter({ type: 'create', name: this.name, character: this.host.character(), settings: this.settings, content: ownContent(), resume: true, moves: this.host.moves() });
      case 'join':
        if (this.code.length < CODE_LENGTH) {
          this.error = 'Type all 4 characters.';
          break;
        }
        return this.enter({ type: 'join', code: this.code, name: this.name, character: this.host.character(), content: ownContent(), resume: true, moves: this.host.moves() });
      case 'close':
        this.endSession();
        this.host.setCharacter(this.originalCharacter);
        return this.show('closed');
      case 'leave':
        this.leave();
        return;
      case 'copy':
        const code = this.room?.code ?? '';
        void copyText(code).then((ok) => this.host.toast(ok ? 'Room code copied' : `Could not copy. Room code: ${code}`));
        return;
      case 'invite':
      case 'copy-link': {
        if (!this.room) return;
        const url = inviteUrl(window.location, this.room.code);
        const song = isOnlineTrack(this.room.settings.trackId) ? trackMeta(this.room.settings.trackId as TrackId).title : 'Fourbeat';
        if (verb === 'invite' && typeof navigator.share === 'function') {
          try {
            await navigator.share({ title: 'Fourbeat', text: inviteText(song), url });
            return;
          } catch (error) {
            if ((error as Error).name === 'AbortError') return; // closed the share sheet
          }
        }
        this.host.toast((await copyText(url)) ? 'Invite link copied' : `Could not copy. Room code: ${this.room?.code ?? ''}`);
        return;
      }
      case 'picker':
        this.popup = 'picker';
        break;
      case 'picker-done':
        this.popup = null;
        break;
      case 'mode':
      case 'track':
      case 'diff': {
        const base = this.view === 'room' && this.room ? this.room.settings : this.settings;
        if (verb === 'mode' && arg === (base.mode ?? 'duel')) break;
        if (verb === 'track' && this.view === 'room' && this.oldRelay && !onOldRelay('tracks', arg)) {
          this.popup = null;
          this.notice = 'The online server needs an update before it can use that song.';
          break;
        }
        let next: MatchSettings;
        if (verb === 'track') next = { ...base, trackId: arg };
        else if (verb === 'diff') next = { ...base, difficulty: arg as MatchSettings['difficulty'] };
        else if (arg === 'battle') {
          this.duelTrack = base.trackId;
          next = { ...base, trackId: BATTLE_TRACK, mode: 'battle' };
        } else next = { trackId: this.duelTrack || base.trackId, difficulty: base.difficulty };
        const need = needs(next);
        if (need && this.can && !this.can.includes(need) && verb !== 'track') {
          this.popup = null;
          this.notice = `The online server needs an update before it can use ${need === 'battle' ? 'Battle' : 'Expert'}.`;
          break;
        }
        this.settings = next;
        if (this.view === 'room' && this.room) {
          this.room = { ...this.room, settings: this.settings };
          this.send({ type: 'settings', settings: this.settings });
        }
        break;
      }
      case 'dancer':
        this.popup = this.popup === 'dancer' ? null : 'dancer';
        break;
      case 'pick-dancer':
        this.popup = null;
        if (this.oldRelay && !onOldRelay('characters', arg)) {
          this.notice = 'The online server needs an update before it can use that dancer.';
          break;
        }
        this.notice = '';
        this.host.setCharacter(arg as CharacterId);
        this.host.names([arg as CharacterId]);
        this.send({ type: 'character', character: arg as CharacterId });
        break;
      case 'ready':
        this.notice = '';
        this.send({ type: 'ready', ready: !this.room?.players.find((p) => p.id === this.me)?.ready });
        return;
      case 'start':
        this.notice = '';
        this.send({ type: 'start' });
        return;
      case 'rematch': {
        if (this.room?.hostId !== this.me) return;
        // The relay lets a rematch skip Ready. That is for people who just played; anyone new must ready up.
        const played = new Set(this.rows.map((r) => r.id));
        const newcomer = this.room.players.find((p) => p.id !== this.me && !p.ready && !played.has(p.id));
        this.notice = newcomer ? `${newcomer.name} is new and not ready yet.` : '';
        if (newcomer) break;
        this.send({ type: 'start', rematch: true });
        return;
      }
      case 'back':
        this.notice = '';
        this.host.restore();
        return this.show('room');
    }
    this.render();
  }

  /** Leave the room, from the lobby or mid-match. */
  leave(): void {
    this.endSession();
    this.code = this.error = '';
    this.show('entry');
  }

  private endSession(): void {
    this.invited = '';
    this.session += 1;
    this.stopReconnecting();
    this.opening?.close();
    this.opening = null;
    this.clearLate();
    this.send({ type: 'leave' });
    const transport = this.transport;
    this.transport = null;
    transport?.close();
    window.clearInterval(this.ticker);
    window.clearTimeout(this.goTimer);
    this.room = null;
    this.token = '';
    this.can = null;
    this.endBattle();
    this.match = null;
    this.prepared = null;
    this.busy = false;
    this.notice = '';
    this.endFace();
    this.host.fx?.clear();
    this.host.restore();
  }

  private onMessage(m: ServerMessage): void {
    switch (m.type) {
      case 'joined':
        if (!this.canShowRoom(m.room.players, m.room.settings)) return this.rejectRoom();
        this.oldRelay = !m.openRoster;
        this.can = m.can ?? [];
        this.me = m.you;
        this.token = m.token ?? '';
        this.room = m.room;
        this.invited = '';
        this.notice = '';
        this.watchPhase();
        this.name = m.room.players.find((p) => p.id === m.you)?.name ?? this.name;
        this.show('room');
        this.settleOldRelay();
        break;
      case 'room': {
        if (!this.canShowRoom(m.room.players, m.room.settings)) return this.rejectRoom();
        const hostChanged = this.room?.hostId !== m.room.hostId;
        this.room = m.room;
        this.notice = '';
        this.watchPhase();
        this.markAway();
        // The results screen does not redraw for this, but the lobby can still stop being startable.
        this.checkReady();
        if (this.view === 'room' || (this.view === 'results' && hostChanged)) this.render();
        break;
      }
      case 'resumed':
        this.resumed(m);
        break;
      case 'error':
        // The seat was given up before we got back to it.
        if (m.code === 'expired') {
          this.disconnected();
          this.error = 'Your room closed while you were away. Start a new one and send the new link.';
          return this.render();
        }
        if (this.view === 'entry') {
          this.error = this.invited && m.code === 'bad-code' ? 'That room has closed. Ask for a new link, or start your own.' : this.explain(m);
          this.invited = '';
        }
        else {
          this.notice = this.explain(m);
          // A refused dancer change: go back to the one the room still shows.
          const mine = this.room?.players.find((p) => p.id === this.me)?.character;
          if (m.code === 'content' && mine) this.host.setCharacter(mine as CharacterId);
        }
        this.render();
        break;
      case 'load':
        if (!this.canShowRoom(m.match.players, m.match.settings)) return this.rejectRoom();
        this.beginLoad(m.match);
        break;
      case 'go': {
        // The relay only says go before this player has loaded when it has stopped waiting for them.
        if (!this.songReady) {
          this.startedWithoutMe = Date.now() + m.delayMs;
          this.loadNote = 'Others have started. Your song is still loading.';
          this.render();
        }
        const match = this.match;
        window.clearTimeout(this.goTimer);
        void this.prepared?.then(() => {
          // Too late: the results are already up, or a newer match replaced this one.
          if (this.match !== match || this.view !== 'room') return;
          window.clearTimeout(this.goTimer);
          // The face-off starts together everywhere too, so waiting for its end keeps the players in step.
          const faceLeft = this.face ? this.face.until - performance.now() : 0;
          this.goTimer = window.setTimeout(() => this.beginMatch(), Math.max(m.delayMs, faceLeft));
        });
        break;
      }
      case 'progress': {
        const p = this.live.get(m.id);
        if (p) p.stats = m.stats;
        if (this.battling) this.host.battle.hearScore(m.stats.score);
        break;
      }
      case 'battle':
        if (this.battling && m.id !== this.me) this.host.battle.hear(m.events);
        break;
      case 'emote':
        this.showEmote(m.id, m.emote);
        break;
      case 'cancelled':
        this.cancelled(m.message);
        break;
      case 'gone': {
        const p = this.live.get(m.id);
        if (p) p.gone = true;
        if (this.battling) this.host.battle.rivalLeft();
        break;
      }
      case 'results':
        this.showResults(m.rows);
        break;
    }
  }

  /** Never stand in another dancer or song for one this game does not have. */
  private canShowRoom(players: { character: string }[], settings: MatchSettings): boolean {
    return canShow(players.map((p) => p.character), settings.trackId, settings.mode);
  }

  /** A relay from before Battle and Expert drops the one and can't keep older games out of the other. */
  private settleOldRelay(): void {
    const { room } = this;
    if (!room || room.hostId !== this.me) return;
    const wanted = needs(this.settings);
    if (!wanted || this.can?.includes(wanted)) return;
    if (room.settings.difficulty === 'expert') this.send({ type: 'settings', settings: { ...room.settings, difficulty: 'hard' } });
    this.host.toast(`The online server needs an update before it can use ${wanted === 'battle' ? 'Battle' : 'Expert'}.`);
  }

  /** The match was called off before it began. */
  private cancelled(message: string): void {
    window.clearTimeout(this.goTimer);
    this.clearLate();
    this.match = null;
    this.prepared = null;
    this.endFace();
    this.host.battle.close();
    this.host.restore();
    this.show('room');
    this.notice = message;
    this.render();
  }

  private stats(): PlayerStats {
    return this.battling ? this.host.battle.stats() : this.host.stats();
  }

  private rejectRoom(): void {
    this.leave();
    this.error = 'This room uses a dancer or song your game does not have. Reload the game and join again.';
    this.render();
  }

  /** An old relay only says "Bad request" for a dancer or song it does not know. */
  private explain(m: { code: string; message: string }): string {
    const asked = this.asked;
    if (this.view !== 'entry' || m.code !== 'bad-request' || (asked?.type !== 'create' && asked?.type !== 'join')) return m.message;
    const dancer = !onOldRelay('characters', asked.character);
    const song = asked.type === 'create' && !onOldRelay('tracks', asked.settings.trackId);
    if (!dancer && !song) return m.message;
    return `The online server needs an update before it can use that ${dancer ? 'dancer' : 'song'}. Choose another and try again.`;
  }

  private beginLoad(match: MatchInfo, running = false): void {
    this.match = match;
    this.runningSince = running && match.runningMs !== undefined ? performance.now() - match.runningMs : 0;
    this.finished = false;
    this.host.stopReadyLine();
    this.clearLate();
    this.loadTimer = window.setTimeout(() => {
      if (this.songReady || this.startedWithoutMe) return;
      this.loadNote = `Slow download. Others start without you at ${LOAD_TIMEOUT_MS / 1000} s.`;
      this.render();
    }, SLOW_LOAD_MS);
    this.live = new Map(match.players.map((p) => [p.id, { player: { ...p }, stats: { score: 0, accuracy: 0, combo: 0, maxCombo: 0, groove: 60 }, gone: false }]));
    if (this.view === 'results') this.host.restore();
    // Warm the panel dancers so frame changes do not blink.
    for (const player of match.players) {
      for (const tier of FRAME_TIERS) characterTierFrameSrcs(player.character, tier).forEach((src) => (new Image().src = asset(src)));
    }
    const transport = this.transport;
    const prepared = match.settings.mode === 'battle' ? this.host.battle.prepare(match.settings) : this.host.prepare(match.settings);
    this.prepared = prepared;
    this.endFace();
    // Nobody waits for a player who comes back to a song that is already running.
    if (!running) {
      // All the names of three or four dancers would take too long, so each player hears only their own.
      const crowd = match.players.length > 2;
      const mine = match.players.find((p) => p.id === this.me)?.character ?? this.host.character();
      const cast = crowd ? [mine] : [...new Set(match.players.map((p) => p.character))];
      const time = crowd ? CROWD_FACE_MS : faceOffMs(cast);
      this.face = { matchNo: match.matchNo, until: performance.now() + time };
      this.faceTimer = window.setTimeout(() => this.render(), time + 50);
      this.host.leaveRoom();
      this.host.names(cast);
    }
    this.show('room');
    prepared.then(
      () => {
        if (this.transport !== transport || this.match !== match) return;
        this.songReady = true;
        this.send({ type: 'loaded' });
        if (this.face) this.paintFace();
      },
      () => {
        if (this.transport !== transport) return;
        this.leave();
        this.error = 'Could not load that track, so you left the room.';
        this.render();
      },
    );
  }

  private beginMatch(): void {
    // A connection lost just before the start comes back during the song, so start with the others.
    if (!this.match || (!this.transport && !this.reconnecting)) return;
    window.clearTimeout(this.loadTimer);
    this.splash?.part(document.body);
    this.splash = null;
    this.battling = this.match.settings.mode === 'battle';
    this.show('match');
    this.warnIfLate();
    if (this.battling) this.startBattle(this.match);
    else this.host.start();
    if (!this.battling) this.host.fx?.begin(document.body, () => {
      const stage = document.getElementById('stage');
      return stage ? [stage.getBoundingClientRect()] : [];
    }, false);
    window.clearInterval(this.ticker);
    this.ticker = window.setInterval(() => this.tick(), PROGRESS_MS);
    this.tick();
  }

  private startBattle(match: MatchInfo): void {
    const { players } = match;
    const you = players.find((p) => p.id === this.me)!;
    const rival = players.find((p) => p.id !== this.me)!;
    this.host.battle.start({
      level: match.settings.difficulty,
      you: you.character,
      rival: rival.character,
      rivalName: rival.name,
      // Turns about, so a rematch swaps who goes first.
      first: players[(match.matchNo - 1) % players.length] === you,
      late: this.runningSince ? (performance.now() - this.runningSince) / 1000 : 0,
      send: (events) => this.send({ type: 'battle', events }),
      over: () => this.localFinished(),
      leave: () => this.leave(),
    });
    this.placeEmotes(); // the board it sits on is up now
    if (this.live.get(rival.id)?.player.away) this.host.battle.rivalAway(true);
    if (this.live.get(rival.id)?.gone) this.host.battle.rivalLeft();
  }

  private tick(): void {
    if (!this.match || !this.room) return;
    if (this.battling) this.host.battle.stepHidden();
    const self = this.live.get(this.me);
    if (self && !this.finished) {
      self.stats = this.stats();
      this.send({ type: 'progress', stats: self.stats });
    }
    if (this.battling) return;
    this.hud.update([...this.live.values()], this.me, this.room.code, this.host.beat());
    if (this.phone) this.placeEmotes();
    const { fx } = this.host;
    if (!fx || !self) return;
    const seen = (p: LivePlayer): VersusPlayer => ({ who: p.player.character, score: p.stats.score, combo: p.stats.combo, accuracy: p.stats.accuracy, gone: p.gone });
    fx.show.floors = this.hud.tops;
    fx.update([seen(self), ...[...this.live.values()].filter((p) => p !== self).map(seen)]);
  }

  localFinished(): void {
    if (this.finished || !this.inMatch) return;
    this.finished = true;
    const stats = this.stats();
    const self = this.live.get(this.me);
    if (self) self.stats = stats;
    this.waiting.hidden = false;
    this.send({ type: 'finish', stats });
  }

  private showResults(rows: ResultRow[]): void {
    window.clearInterval(this.ticker);
    window.clearTimeout(this.goTimer);
    // The room closed the match before this player finished: stop their run.
    this.endBattle();
    if (!this.finished) this.host.restore();
    window.clearTimeout(this.loadTimer);
    this.rows = rows;
    this.notice = '';
    const cutOff = rows.find((r) => r.id === this.me)?.dnf === 'timeout' && (this.lateBy > 0 || !this.songReady);
    this.resultNote = cutOff ? 'YOUR SONG LOADED TOO LATE · THE MATCH ENDED BEFORE YOU FINISHED' : '';
    this.show('results');
    this.speakResult();
  }

  /** The line follows this client's own row: first place wins, anyone else (shared places too) did not. */
  private speakResult(): void {
    if (!this.room || !this.match || this.view !== 'results') return;
    const key = `${this.room.code}|${this.match.matchNo}`;
    if (this.calledOut === key) return;
    const settled = settleMatch({ rows: this.rows, code: this.room.code, matchNo: this.match.matchNo, settings: this.match.settings });
    const mine = settled.rows.find((r) => r.id === this.me);
    // Alone on the screen there is no winner or loser to call.
    if (!mine || settled.rows.length < 2) return;
    this.calledOut = key;
    const result = settled.rows[0]!.id === this.me ? 'win' : 'loss';
    this.host.callout(mine.character, result, settled.dice ? VERSUS_DICE_REVEAL_MS : this.stamp(settled.rows));
  }

  /** The winner takes the screen before the results page. A full tie leaves the news to the dice. Returns how long the line should wait. */
  private stamp(rows: readonly ResultRow[]): number {
    const [first] = rows;
    const last = rows[rows.length - 1]!;
    const place = rows.findIndex((r) => r.id === this.me);
    if (!first || !this.host.fx) return 0;
    const landed = this.host.fx.result(this.root, {
      win: place === 0,
      winner: first.character,
      loser: last.dnf ? null : last.character,
      rows: rows.map((r, i) => ({ label: `${r.name}${r.id === this.me ? ' · You' : ''}`, value: r.stats.score, who: r.character, first: i === 0 })),
      stamp: place === 0 ? 'YOU WIN' : rows.length === 2 ? 'YOU LOSE' : `${['1ST', '2ND', '3RD', '4TH'][place]} PLACE`,
    });
    return landed && landed * 1000 + 600;
  }

  private watchPhase(): void {
    if (this.transport && this.room) this.transport.silenceLimitMs = this.room.phase === 'lobby' ? LOBBY_SILENCE_MS : MATCH_SILENCE_MS;
  }

  private clearLate(): void {
    window.clearTimeout(this.loadTimer);
    this.songReady = false;
    this.startedWithoutMe = this.lateBy = 0;
    this.loadNote = this.resultNote = '';
    this.late.hidden = true;
  }

  /** The others finish first, and the relay ends the match a fixed time after the first one does. */
  private warnIfLate(): void {
    if (!this.startedWithoutMe) return;
    this.lateBy = Math.round((Date.now() - this.startedWithoutMe) / 1000);
    if (this.lateBy < 1) return;
    this.late.textContent =
      this.lateBy < FINISH_GRACE_MS / 1000
        ? `SLOW LOAD · YOU STARTED ${this.lateBy} S BEHIND`
        : `YOU STARTED ${this.lateBy} S LATE · THE MATCH MAY END BEFORE YOUR SONG DOES`;
    this.late.hidden = false;
  }

  private stopAnimations(): void {
    for (const id of this.animations) window.clearTimeout(id);
    this.animations = [];
  }

  private startAnimations(): void {
    if (reducedMotion()) return;
    const run = (el: HTMLImageElement, sources: string[], delays: number[]): void => {
      for (const src of sources) new Image().src = src;
      const slot = this.animations.length;
      let frame = 0;
      const step = (): void => {
        el.src = sources[frame];
        this.animations[slot] = window.setTimeout(step, delays[frame % delays.length]);
        frame = (frame + 1) % sources.length;
      };
      step();
    };
    this.canvas.querySelectorAll<HTMLImageElement>('[data-victory]').forEach((el) => run(el, victoryFrameSrcs(el.dataset.victory as CharacterId).map(asset), [125]));
    this.canvas.querySelectorAll<HTMLImageElement>('[data-loss]').forEach((el) => run(el, LOSS_TIMING.map((_, i) => lossSrc(el.dataset.loss as CharacterId, i + 1)), LOSS_TIMING));
  }
}
