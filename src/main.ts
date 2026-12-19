import { SynthEngine } from './audio';
import { chartFromAccents, clampDuration, generateYoutubeChart } from './chart';
import { accuracyOf, describeOffset, gradeLabel, judgedCount, letterGrade } from './grade';
import { Run, type JudgeEvent } from './game';
import { Input } from './input';
import { DEFAULT_PLAYLIST_URL, parseYouTubeInput, type YtTarget } from './parseUrl';
import { Renderer } from './render';
import { TRACK_LIST, buildTrack, trackMeta } from './tracks';
import { APPROACH, type Difficulty, type Mode, type TrackId } from './types';
import { chordCountForLane } from './dancer';
import { VoiceBarks, characterBark } from './barks';
import {
  CHARACTER_LIST,
  DEFAULT_CHARACTER,
  characterMeta,
  isCharacterId,
  type CharacterId,
} from './characters';
import { visualTier } from './visual';
import { YouTubePlayer } from './youtube';
import { mountFriendActions } from './pwa';
import { installZoomGuard } from './zoom';
import { IDOL_PROFILES } from './profiles';

type Screen = 'menu' | 'play' | 'results';
type Arm = 'restart' | 'begin' | null;

const DIFF_COPY: Record<Difficulty, string> = {
  chill: 'Quarter-note pulse. One note at a time.',
  normal: 'The full groove, with a few doubles.',
  hard: 'Hats, fills, and more two-note hits.',
};

const app = must<HTMLElement>('app');
const playBtn = must<HTMLButtonElement>('play-btn');
const pauseBtn = must<HTMLButtonElement>('pause-btn');
const quitBtn = must<HTMLButtonElement>('quit-btn');
const resumeBtn = must<HTMLButtonElement>('resume-btn');
const pauseQuit = must<HTMLButtonElement>('pause-quit');
const retryBtn = must<HTMLButtonElement>('retry-btn');
const menuBtn = must<HTMLButtonElement>('menu-btn');
const resultsNext = must<HTMLButtonElement>('results-next');
const results = must<HTMLElement>('results');
const pauseLayer = must<HTMLElement>('pause-layer');
const scoreEl = must<HTMLElement>('score');
const comboEl = must<HTMLElement>('combo');
const grooveFill = must<HTMLElement>('groove-fill');
const accEl = must<HTMLElement>('acc');
const gradeEl = must<HTMLElement>('grade');
const gradeLabelEl = must<HTMLElement>('grade-label');
const resultsTitle = must<HTMLElement>('results-title');
const resultsScore = must<HTMLElement>('results-score');
const resultsAcc = must<HTMLElement>('results-acc');
const resultsCombo = must<HTMLElement>('results-combo');
const resultsDetail = must<HTMLElement>('results-detail');
const judgeEl = must<HTMLElement>('judge');
const countEl = must<HTMLElement>('count');
const floatCombo = must<HTMLElement>('float-combo');
const stage = must<HTMLElement>('stage');
const canvas = must<HTMLCanvasElement>('game');
const pads = [...document.querySelectorAll<HTMLElement>('.pad')];
const ytCard = must<HTMLElement>('yt-card');
const ytError = must<HTMLElement>('yt-error');
const nowPlaying = must<HTMLElement>('now-playing');
const ytUrl = must<HTMLInputElement>('yt-url');
const ytLoad = must<HTMLButtonElement>('yt-load');
const ytPrev = must<HTMLButtonElement>('yt-prev');
const ytPlay = must<HTMLButtonElement>('yt-play');
const ytNext = must<HTMLButtonElement>('yt-next');
const syncToggle = must<HTMLButtonElement>('sync-toggle');
const syncHome = must<HTMLElement>('sync-home');
const syncControls = must<HTMLElement>('sync-controls');
const syncDrawer = must<HTMLElement>('sync-drawer');
const tapTempo = must<HTMLButtonElement>('tap-tempo');
const tapLabel = must<HTMLElement>('tap-label');
const bpmReadout = must<HTMLElement>('bpm-readout');
const bpmSlider = must<HTMLInputElement>('bpm-slider');
const bpmSliderValue = must<HTMLElement>('bpm-slider-value');
const offsetSlider = must<HTMLInputElement>('offset');
const offsetReadout = must<HTMLElement>('offset-readout');
const tickBtn = must<HTMLButtonElement>('tick-toggle');
const voiceBtn = must<HTMLButtonElement>('voice-toggle');
const charToggle = must<HTMLButtonElement>('char-toggle');
const charCurrent = must<HTMLElement>('char-current');
const charGrid = must<HTMLElement>('char-grid');
const diffBlurb = must<HTMLElement>('diff-blurb');
const toastEl = must<HTMLElement>('toast');
const modeSynth = must<HTMLButtonElement>('mode-synth');
const modeYt = must<HTMLButtonElement>('mode-yt');
const presets = [...document.querySelectorAll<HTMLButtonElement>('.preset')];

const engine = new SynthEngine();
const yt = new YouTubePlayer();
const game = new Run();
const input = new Input();
const renderer = new Renderer(canvas);
const barks = new VoiceBarks();

let screen: Screen = 'menu';
let mode: Mode = 'synth';
let trackId: TrackId = 'atrial';
let difficulty: Difficulty = 'normal';
let bpm = 120;
let offsetMs = 0;
let tickOn = true;
let voiceOn = true;
let characterId: CharacterId = DEFAULT_CHARACTER;
let chartVideoId = '';
let playedVideoId = '';
let playedIndex = 0;
let queuedId = '';
let builtDuration = 0;
let arm: Arm = null;
let waitingForId = false;
let roundStartedAt = 0;
let shownAt = -1;
let toastTimer = 0;
let looping = false;
let raf = 0;
let lastNow = 0;
const taps: number[] = [];

game.onFinish = () => {
  if (mode === 'synth') engine.latch();
  else yt.latchPause();
  showResults();
};

yt.onErrorMessage = (message) => {
  ytError.hidden = message.length === 0;
  ytError.textContent = message;
};

yt.onSeek = (time) => {
  if (mode !== 'youtube' || game.status !== 'playing') return;
  if (performance.now() - roundStartedAt < 900) return;
  game.seek(time + offsetMs / 1000);
  toast('Seeked — score reset');
};

yt.onVideo = (id, title) => {
  nowPlaying.textContent = title || 'YouTube track';
  if (screen === 'menu' && game.status === 'idle') return;
  if (id === chartVideoId && game.notes.length > 0 && arm === null && !waitingForId) return;

  if (arm === 'restart' || arm === 'begin' || waitingForId || (game.status === 'playing' && !chartVideoId)) {
    const nextArm = arm;
    arm = null;
    waitingForId = false;
    queuedId = '';
    beginChart(id);
    if (nextArm === 'begin') {
      results.hidden = true;
      yt.unlatch();
      yt.play();
      setScreen('play');
    }
    return;
  }

  if (game.status === 'playing' || game.status === 'results') {
    queuedId = id;
    if (game.status === 'playing') {
      game.finish(currentChartTime());
      yt.pause();
    }
  }
};

input.attach(pads);
input.onDown = (lane) => {
  if (game.status !== 'playing') return;
  if (!game.tryHit(lane, currentChartTime())) game.whiff(lane, currentChartTime());
  syncFeedback();
};

modeSynth.addEventListener('click', () => setMode('synth'));
modeYt.addEventListener('click', () => setMode('youtube'));
for (const id of TRACK_LIST) {
  must<HTMLButtonElement>(`track-${id}`).addEventListener('click', () => selectTrack(id));
}
for (const name of ['chill', 'normal', 'hard'] as const) {
  must<HTMLButtonElement>(`diff-${name}`).addEventListener('click', () => setDifficulty(name));
}
tickBtn.addEventListener('click', () => setTick(!tickOn));
voiceBtn.addEventListener('click', () => setVoice(!voiceOn));
must<HTMLButtonElement>('profile-toggle').addEventListener('click', () => {
  const panel = must<HTMLElement>('idol-profile');
  const open = panel.hidden;
  panel.hidden = !open;
  const btn = must<HTMLButtonElement>('profile-toggle');
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? 'Profile \u25b4' : 'Profile \u25be';
});
charToggle.addEventListener('click', () => {
  barks.unlock();
  const open = charGrid.hidden;
  charGrid.hidden = !open;
  charToggle.setAttribute('aria-expanded', String(open));
  if (open) barks.play('menu-open');
});
for (const id of CHARACTER_LIST) {
  must<HTMLButtonElement>(`char-${id}`).addEventListener('click', () => {
    barks.unlock();
    const same = characterId === id;
    selectCharacter(id, false);
    barks.play(same ? 'equipped' : characterBark(id));
  });
}
installZoomGuard();
document.addEventListener(
  'pointerdown',
  () => {
    engine.unlock();
    barks.unlock();
    if (mode === 'synth') preloadTracks();
  },
  { capture: true },
);
playBtn.addEventListener('pointerdown', () => engine.unlock());
playBtn.addEventListener('click', () => void onPlay());
pauseBtn.addEventListener('click', () => (game.status === 'playing' ? pauseRun() : resumeRun()));
resumeBtn.addEventListener('click', () => resumeRun());
quitBtn.addEventListener('click', () => quitToMenu());
pauseQuit.addEventListener('click', () => quitToMenu());
menuBtn.addEventListener('click', () => quitToMenu());
retryBtn.addEventListener('click', () => retry());
resultsNext.addEventListener('click', () => nextFromResults());
ytLoad.addEventListener('click', () => void loadFromInput());
ytUrl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  void loadFromInput();
});
ytPrev.addEventListener('click', () => skip(-1));
ytNext.addEventListener('click', () => skip(1));
ytPlay.addEventListener('click', () => {
  engine.resume();
  if (game.status === 'playing') pauseRun();
  else if (game.status === 'paused') resumeRun();
  else if (yt.isPlaying()) yt.pause();
  else yt.play();
});
syncToggle.addEventListener('click', () => {
  const open = !syncDrawer.classList.contains('open');
  syncDrawer.classList.toggle('open', open);
  if (open) syncDrawer.appendChild(syncControls);
  else syncHome.appendChild(syncControls);
  syncToggle.setAttribute('aria-expanded', String(open));
  requestAnimationFrame(() => renderer.resize());
});
tapTempo.addEventListener('click', onTapTempo);
bpmSlider.addEventListener('input', () => {
  bpmReadout.textContent = bpmSlider.value;
  bpmSliderValue.textContent = bpmSlider.value;
  highlightPresets(Number(bpmSlider.value));
});
bpmSlider.addEventListener('change', () => applyBpm(Number(bpmSlider.value), true));
for (const preset of presets) {
  preset.addEventListener('click', () => applyBpm(Number(preset.dataset.bpm), true));
}
offsetSlider.addEventListener('input', () => applyOffset(Number(offsetSlider.value)));

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.key === 'Escape' && (game.status === 'playing' || game.status === 'paused')) {
    event.preventDefault();
    if (game.status === 'playing') pauseRun();
    else resumeRun();
    return;
  }
  if ((event.key === ' ' || event.key.toLowerCase() === 'p') && (game.status === 'playing' || game.status === 'paused')) {
    event.preventDefault();
    if (event.repeat) return;
    if (game.status === 'playing') pauseRun();
    else resumeRun();
  }
});

stage.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
must<HTMLElement>('pads').addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
for (const surface of [stage, canvas, ...pads]) {
  surface.addEventListener('contextmenu', (event) => event.preventDefault());
}
mountFriendActions({
  installBtn: must<HTMLButtonElement>('install-btn'),
  shareBtn: must<HTMLButtonElement>('share-btn'),
  tip: must<HTMLElement>('install-tip'),
  tipClose: must<HTMLButtonElement>('install-tip-close'),
  toast,
});

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

function currentChartTime(): number {
  if (mode === 'youtube') return yt.displayTime() + offsetMs / 1000;
  return engine.songTime();
}

function currentTarget(): YtTarget | null {
  return parseYouTubeInput(ytUrl.value);
}

function toast(message: string): void {
  toastEl.hidden = false;
  toastEl.textContent = message;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 1700);
}

function save(): void {
  const prefs = {
    mode,
    track: trackId,
    difficulty,
    tick: tickOn,
    voice: voiceOn,
    character: characterId,
    bpm,
    offsetMs,
    ytUrl: ytUrl.value,
  };
  try {
    localStorage.setItem('fourbeat-prefs-v1', JSON.stringify(prefs));
  } catch {
    /* private mode */
  }
}

function setScreen(next: Screen): void {
  screen = next;
  app.dataset.screen = next;
  if (next === 'menu') stopLoop();
  else startLoop();
  requestAnimationFrame(() => renderer.resize());
}

function setMode(next: Mode): void {
  mode = next;
  app.dataset.mode = next;
  modeSynth.setAttribute('aria-pressed', String(next === 'synth'));
  modeYt.setAttribute('aria-pressed', String(next === 'youtube'));
  updatePlayLabel();
  save();
  if (next !== 'youtube') return;
  ytCard.hidden = false;
  const target = currentTarget();
  if (!target) return;
  requestAnimationFrame(() => {
    void yt.ensure(target).catch(() => {
      /* banner already explains how to recover */
    });
  });
}

function selectTrack(id: TrackId): void {
  trackId = id;
  engine.preloadFile(resolveAsset(trackMeta(id).audioSrc));
  for (const track of TRACK_LIST) {
    must<HTMLButtonElement>(`track-${track}`).setAttribute('aria-pressed', String(track === id));
  }
  updatePlayLabel();
  save();
}

function setDifficulty(next: Difficulty): void {
  difficulty = next;
  app.dataset.diff = next;
  for (const name of ['chill', 'normal', 'hard'] as const) {
    must<HTMLButtonElement>(`diff-${name}`).setAttribute('aria-checked', String(name === next));
  }
  diffBlurb.textContent = DIFF_COPY[next];
  save();
}

function setTick(on: boolean): void {
  tickOn = on;
  engine.tickEnabled = on;
  tickBtn.setAttribute('aria-pressed', String(on));
  tickBtn.textContent = on ? 'Hit ticks on' : 'Hit ticks off';
  save();
}

function setVoice(on: boolean): void {
  voiceOn = on;
  barks.enabled = on;
  if (!on) barks.stop();
  voiceBtn.setAttribute('aria-pressed', String(on));
  voiceBtn.textContent = on ? 'Menu voice on' : 'Menu voice off';
  save();
}

function selectCharacter(id: CharacterId, silent = true): void {
  characterId = id;
  app.dataset.character = id;
  charCurrent.textContent = characterMeta(id).name;
  for (const item of CHARACTER_LIST) {
    const card = must<HTMLButtonElement>(`char-${item}`);
    card.setAttribute('aria-checked', String(item === id));
    const badge = card.querySelector('.char-badge');
    if (badge) badge.textContent = item === id ? 'EQUIPPED' : 'READY';
  }
  paintIdolSpotlight(id);
  renderer.setCharacter(id);
  save();
  if (!silent) barks.play(characterBark(id));
}

function paintIdolSpotlight(id: CharacterId): void {
  const profile = IDOL_PROFILES[id];
  const meta = characterMeta(id);
  const spot = must<HTMLElement>('idol-spotlight');
  spot.style.setProperty('--char-primary', meta.primary);
  spot.style.setProperty('--char-secondary', meta.secondary);
  spot.style.setProperty('--char-accent', meta.accent);
  const img = must<HTMLImageElement>('idol-portrait');
  img.src = profile.portrait;
  img.alt = meta.name + ' bust portrait';
  must<HTMLElement>('idol-name').textContent = meta.name;
  must<HTMLElement>('idol-role').textContent = profile.role;
  must<HTMLElement>('idol-quote').textContent = '\u201c' + profile.quote + '\u201d';
  must<HTMLElement>('idol-food').textContent = profile.food;
  must<HTMLElement>('idol-blood').textContent = profile.blood;
  must<HTMLElement>('idol-likes').textContent = profile.likes;
  must<HTMLElement>('idol-dislikes').textContent = profile.dislikes;
  must<HTMLElement>('idol-crew').textContent = profile.crew;
  must<HTMLElement>('idol-summary').textContent = profile.summary;
}

function updatePlayLabel(): void {
  const label = document.getElementById('play-label');
  (label ?? playBtn).textContent = mode === 'synth' ? `Play ${trackMeta(trackId).title}` : 'Play with YouTube';
}

function highlightPresets(value: number): void {
  for (const preset of presets) preset.setAttribute('aria-pressed', String(Number(preset.dataset.bpm) === value));
}

function applyBpm(next: number, rebuild: boolean): boolean {
  if (!Number.isFinite(next)) return false;
  bpm = Math.round(Math.min(220, Math.max(60, next)));
  bpmSlider.value = String(bpm);
  bpmReadout.textContent = String(bpm);
  bpmSliderValue.textContent = String(bpm);
  highlightPresets(bpm);
  save();
  if (rebuild && mode === 'youtube' && (game.status === 'playing' || game.status === 'paused')) {
    const paused = game.status === 'paused';
    rebuildChart();
    if (paused) game.status = 'paused';
    toast(`Chart rebuilt at ${bpm} BPM — score reset`);
    return true;
  }
  return false;
}

function applyOffset(next: number): void {
  if (!Number.isFinite(next)) return;
  offsetMs = Math.max(-200, Math.min(200, Math.round(next)));
  offsetSlider.value = String(offsetMs);
  offsetReadout.textContent = describeOffset(offsetMs);
  save();
}

function onTapTempo(): void {
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 4) taps.shift();
  tapLabel.textContent = taps.length < 4 ? `Tap ${taps.length}/4` : 'Locked';
  if (taps.length < 4) return;
  let sum = 0;
  for (let i = 1; i < taps.length; i++) sum += taps[i] - taps[i - 1];
  const interval = sum / (taps.length - 1);
  if (interval < 40) return;
  const detected = Math.round(60000 / interval);
  const rebuilt = applyBpm(detected, true);
  if (!rebuilt) toast(`Tempo ${bpm} BPM`);
}

async function loadFromInput(): Promise<void> {
  const target = currentTarget();
  if (!target) {
    toast('Paste a YouTube or YouTube Music video or playlist link.');
    return;
  }
  ytCard.hidden = false;
  ytError.hidden = true;
  save();
  try {
    await yt.ensure(target);
    toast(target.kind === 'playlist' ? 'Playlist ready' : 'Video ready');
  } catch {
    /* friendly banner is already visible */
  }
}

async function onPlay(): Promise<void> {
  engine.resume();
  barks.unlock();
  barks.play('start');
  if (mode === 'synth') {
    startSynth();
    return;
  }
  const target = currentTarget();
  if (!target) {
    toast('Paste a YouTube or YouTube Music video or playlist link.');
    return;
  }
  ytCard.hidden = false;
  try {
    if (!yt.sameTarget(target)) await yt.ensure(target);
  } catch {
    return;
  }
  waitingForId = !yt.videoId;
  chartVideoId = '';
  shownAt = -1;
  roundStartedAt = performance.now();
  results.hidden = true;
  pauseLayer.hidden = true;
  setScreen('play');
  if (yt.displayTime() > 0.4) yt.seekZero();
  yt.play();
  window.setTimeout(() => {
    if (mode === 'youtube' && game.status === 'playing' && !yt.isPlaying()) yt.play();
  }, 450);
  if (yt.videoId) beginChart(yt.videoId);
  blurFocus();
}

function resolveAsset(src: string): string {
  const base = import.meta.env.BASE_URL || './';
  return new URL(src, new URL(base, window.location.href)).href;
}

function preloadTracks(): void {
  for (const id of TRACK_LIST) engine.preloadFile(resolveAsset(trackMeta(id).audioSrc));
}

function startSynth(): void {
  const track = buildTrack(trackId);
  const notes = chartFromAccents(track.accents, difficulty, `synth:${track.id}`, track.bpm);
  roundStartedAt = performance.now();
  shownAt = -1;
  chartVideoId = '';
  engine.playFile(resolveAsset(track.audioSrc));
  game.load(notes, { bpm: track.bpm, duration: track.duration, difficulty, mode: 'synth' });
  pauseLayer.hidden = true;
  results.hidden = true;
  setScreen('play');
  blurFocus();
}

function beginChart(videoId: string): void {
  const reported = yt.duration();
  const duration = clampDuration(reported || 120);
  builtDuration = reported || 0;
  const notes = generateYoutubeChart(videoId, bpm, difficulty, duration);
  chartVideoId = videoId;
  playedVideoId = videoId;
  playedIndex = yt.playlistIndex();
  queuedId = '';
  waitingForId = false;
  shownAt = -1;
  roundStartedAt = performance.now();
  game.load(notes, { bpm, duration, difficulty, mode: 'youtube' });
}

function rebuildChart(): void {
  if (!chartVideoId) return;
  const time = currentChartTime();
  beginChart(chartVideoId);
  game.seek(time);
}

function maybeUpgradeDuration(): void {
  if (mode !== 'youtube' || game.status !== 'playing') return;
  const reported = yt.duration();
  if (reported < 1 || Math.abs(reported - builtDuration) < 1.5) return;
  if (judgedCount(game.score) > 0) return;
  rebuildChart();
}

function pauseRun(): void {
  if (game.status !== 'playing') return;
  game.status = 'paused';
  if (mode === 'synth') engine.pause();
  else yt.pause();
  pauseLayer.hidden = false;
  pauseBtn.textContent = 'Resume';
}

function resumeRun(): void {
  if (game.status !== 'paused') return;
  game.status = 'playing';
  engine.resume();
  if (mode === 'synth') engine.resumePlayback();
  else yt.play();
  pauseLayer.hidden = true;
  pauseBtn.textContent = 'Pause';
}

function quitToMenu(): void {
  game.status = 'idle';
  game.notes = [];
  chartVideoId = '';
  waitingForId = false;
  arm = null;
  if (mode === 'synth') engine.stop();
  else yt.pause();
  pauseLayer.hidden = true;
  results.hidden = true;
  pauseBtn.textContent = 'Pause';
  syncDrawer.classList.remove('open');
  syncToggle.setAttribute('aria-expanded', 'false');
  syncHome.appendChild(syncControls);
  countEl.textContent = '';
  judgeEl.className = 'judge';
  floatCombo.textContent = '';
  setScreen('menu');
  paintHud();
}

function retry(): void {
  results.hidden = true;
  shownAt = -1;
  if (mode === 'synth') {
    startSynth();
    return;
  }
  engine.resume();
  yt.unlatch();
  if (yt.isPlaylist) yt.playAt(playedIndex);
  yt.seekZero();
  yt.play();
  if (playedVideoId) beginChart(playedVideoId);
  else waitingForId = true;
  setScreen('play');
}

function skip(direction: 1 | -1): void {
  if (!yt.isPlaylist) return;
  arm = game.status === 'playing' || game.status === 'paused' ? 'restart' : null;
  if (direction > 0) yt.next();
  else yt.previous();
}

function nextFromResults(): void {
  if (!yt.isPlaylist) return;
  if (queuedId && queuedId === yt.videoId) {
    const id = queuedId;
    queuedId = '';
    results.hidden = true;
    yt.unlatch();
    yt.play();
    beginChart(id);
    setScreen('play');
    return;
  }
  queuedId = '';
  arm = 'begin';
  yt.unlatch();
  yt.next();
}

function showResults(): void {
  const total = judgedCount(game.score);
  const accuracy = accuracyOf(game.score);
  const letter = total > 0 ? letterGrade(accuracy) : null;
  gradeEl.textContent = letter ?? '—';
  gradeEl.dataset.grade = letter ?? 'D';
  gradeLabelEl.textContent = letter ? gradeLabel(letter) : 'No notes judged';
  resultsTitle.textContent = mode === 'synth' ? trackMeta(trackId).title : yt.title || 'YouTube track';
  resultsScore.textContent = game.score.score.toLocaleString('en-US');
  resultsAcc.textContent = total > 0 ? `${accuracy.toFixed(1)}%` : '—';
  resultsCombo.textContent = String(game.score.maxCombo);
  resultsDetail.textContent = `Perfect ${game.score.perfect} · Great ${game.score.great} · Good ${game.score.good} · Miss ${game.score.miss}`;
  resultsNext.hidden = !(mode === 'youtube' && yt.isPlaylist);
  results.hidden = false;
  pauseLayer.hidden = true;
  setScreen('results');
}

function syncFeedback(): void {
  const event = game.lastJudge;
  if (!event || event.at === shownAt) return;
  shownAt = event.at;
  paintJudge(event);
  renderer.impact(event.lane, event.name, event.groove);
  const chords = event.name === 'miss' ? 1 : chordCountForLane(game.notes, event.lane);
  renderer.strike(event.name, event.lane, chords, event.at);
  renderer.noteResult(event.name, event.broken, event.at);
  if (event.name === 'miss') renderer.reactBreak(event.at);
  if (event.name === 'miss') engine.accent('miss', event.lane, event.empty);
  else engine.accent(event.name, event.lane, false);
}

function paintJudge(event: JudgeEvent): void {
  const callout = event.broken > 0 ? 'break' : event.empty ? 'offbeat' : event.name;
  judgeEl.textContent = callout;
  judgeEl.className = `judge ${callout}`;
  void judgeEl.offsetWidth;
  judgeEl.classList.add('show');
  comboEl.classList.remove('shatter');
  if (event.name === 'miss') {
    stage.classList.add('miss-flash');
    window.setTimeout(() => stage.classList.remove('miss-flash'), 180);
    if (event.broken > 0) {
      floatCombo.textContent = String(event.broken);
      floatCombo.className = 'break';
      void comboEl.offsetWidth;
      comboEl.classList.add('shatter');
    } else {
      floatCombo.textContent = '';
      floatCombo.className = '';
    }
    return;
  }
  if (event.combo >= 2 || event.milestone > 0) {
    floatCombo.className = '';
    floatCombo.textContent = event.milestone > 0 ? String(event.milestone) : String(event.combo);
    void floatCombo.offsetWidth;
    floatCombo.className = event.milestone > 0 ? 'mile pop' : 'pop';
  } else {
    floatCombo.textContent = '';
    floatCombo.className = '';
  }
}

function paintHud(): void {
  const score = game.score.score.toLocaleString('en-US');
  const combo = String(game.score.combo);
  const total = judgedCount(game.score);
  const acc = total > 0 ? `${accuracyOf(game.score).toFixed(1)}%` : '—';
  if (scoreEl.textContent !== score) scoreEl.textContent = score;
  if (comboEl.textContent !== combo) comboEl.textContent = combo;
  if (accEl.textContent !== acc) accEl.textContent = acc;
  const groove = String(game.score.groove / 100);
  if (grooveFill.dataset.scale !== groove) {
    grooveFill.dataset.scale = groove;
    grooveFill.style.transform = `scaleX(${groove})`;
  }
  const tier = visualTier(game.score.groove);
  if (app.dataset.tier !== tier) app.dataset.tier = tier;
  const fever = tier === 'peak' ? '1' : '0';
  if (app.dataset.fever !== fever) app.dataset.fever = fever;
  const playing = yt.isPlaying();
  const transport = playing ? 'Pause' : 'Play';
  if (ytPlay.textContent !== transport) ytPlay.textContent = transport;
  const locked = !yt.isPlaylist;
  ytPrev.disabled = locked;
  ytNext.disabled = locked;
}

function paintCountdown(): void {
  let text = '';
  if (game.status === 'playing') {
    const chartTime = currentChartTime();
    if (mode === 'youtube' && yt.error && !yt.isPlaying()) text = '';
    else if (mode === 'youtube' && !yt.isPlaying() && chartTime < 0.35) text = 'Waiting for video';
    else {
      const first = game.notes.find((note) => !note.skipped);
      if (first && chartTime < first.time - APPROACH[difficulty] * 0.82) {
        const beats = Math.ceil((first.time - Math.max(0, chartTime)) / (60 / Math.max(1, game.bpm)));
        if (beats >= 1 && beats <= 4) text = String(beats);
      }
    }
  }
  countEl.classList.toggle('wordy', text.length > 2);
  if (countEl.textContent !== text) countEl.textContent = text;
}

function paintPads(): void {
  pads.forEach((pad, lane) => {
    const hot = input.pressed[lane] ? '1' : '0';
    if (pad.dataset.hot !== hot) pad.dataset.hot = hot;
  });
}

function blurFocus(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function frame(now: number): void {
  if (!looping) return;
  const dt = Math.min(0.05, lastNow ? (now - lastNow) / 1000 : 0.016);
  lastNow = now;
  if (mode === 'youtube') yt.poll();
  const chartTime = currentChartTime();
  if (game.status === 'playing') {
    maybeUpgradeDuration();
    game.update(chartTime);
    if (mode === 'youtube' && yt.consumeEnded() && game.status === 'playing') game.finish(chartTime);
  }
  syncFeedback();
  renderer.render({
    chartTime,
    bpm: game.status === 'idle' ? bpm : game.bpm,
    notes: game.notes,
    pressed: input.pressed,
    difficulty,
    now,
    dt,
    groove: game.score.groove,
  });
  paintHud();
  paintCountdown();
  paintPads();
  const videoOn = mode === 'youtube' && yt.isPlaying() ? 'true' : 'false';
  if (app.dataset.playing !== videoOn) app.dataset.playing = videoOn;
  raf = requestAnimationFrame(frame);
}

function startLoop(): void {
  if (looping) return;
  looping = true;
  lastNow = 0;
  raf = requestAnimationFrame(frame);
}

function stopLoop(): void {
  looping = false;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

function loadPrefs(): void {
  let prefs: Partial<{
    mode: Mode;
    track: TrackId;
    difficulty: Difficulty;
    tick: boolean;
    voice: boolean;
    character: CharacterId;
    bpm: number;
    offsetMs: number;
    ytUrl: string;
  }> = {};
  try {
    const raw = localStorage.getItem('fourbeat-prefs-v1');
    if (raw) prefs = JSON.parse(raw) as typeof prefs;
  } catch {
    prefs = {};
  }
  if (prefs.track && TRACK_LIST.includes(prefs.track)) selectTrack(prefs.track);
  else selectTrack('atrial');
  if (prefs.difficulty === 'chill' || prefs.difficulty === 'normal' || prefs.difficulty === 'hard') setDifficulty(prefs.difficulty);
  else setDifficulty('normal');
  setTick(prefs.tick !== false);
  setVoice(prefs.voice !== false);
  selectCharacter(isCharacterId(prefs.character) ? prefs.character : DEFAULT_CHARACTER, true);
  applyBpm(typeof prefs.bpm === 'number' ? prefs.bpm : 120, false);
  applyOffset(typeof prefs.offsetMs === 'number' ? prefs.offsetMs : 0);
  ytUrl.value = typeof prefs.ytUrl === 'string' && prefs.ytUrl.trim() ? prefs.ytUrl : DEFAULT_PLAYLIST_URL;
  setMode(prefs.mode === 'youtube' ? 'youtube' : 'synth');
}

const debug = {
  get status() {
    return game.status;
  },
  get mode() {
    return mode;
  },
  get pressed() {
    return input.pressed.slice();
  },
  get score() {
    return { ...game.score, accuracy: accuracyOf(game.score) };
  },
  get songTime() {
    return mode === 'synth' ? engine.songTime() : yt.displayTime();
  },
  get chartTime() {
    return currentChartTime();
  },
  get noteCount() {
    return game.notes.length;
  },
  get track() {
    return trackId;
  },
  get trackTitle() {
    return trackMeta(trackId).title;
  },
  get musicPlayback() {
    return engine.filePlayback();
  },
  get notes() {
    return game.notes.map((note) => ({ time: note.time, lane: note.lane }));
  },
  get ytCode() {
    return yt.errorCode;
  },
  get audio() {
    return engine.ctx?.state ?? 'none';
  },
  get bpm() {
    return mode === 'synth' && game.status !== 'idle' ? game.bpm : bpm;
  },
  get tier() {
    return visualTier(game.score.groove);
  },
  get energy() {
    return renderer.energyShown;
  },
  get fireworks() {
    return renderer.fireworkCount();
  },
  get character() {
    return characterId;
  },
  setCharacter(id: CharacterId) {
    if (isCharacterId(id)) selectCharacter(id, true);
  },
  get voiceOn() {
    return voiceOn;
  },
  get crowdDensity() {
    return renderer.crowdDensity;
  },
  get dancerReady() {
    return renderer.readyDancers();
  },
  get dancerPose() {
    return renderer.poseName;
  },
  get dancerStep() {
    return renderer.stepName;
  },
  get dancerPop() {
    return renderer.popAmp;
  },
  get dancerLean() {
    return renderer.leanAmp;
  },
  get dancerDrop() {
    return renderer.dropAmp;
  },
  get perfectStreak() {
    return renderer.streak;
  },
  get cheer() {
    return renderer.cheerName;
  },
  showCheer(kind: 'none' | 'wink' | 'jump') {
    renderer.showCheer(kind);
  },
  strike(name: 'perfect' | 'great' | 'good' | 'miss', lane: number, chords: number) {
    renderer.strike(name, lane, chords, performance.now());
  },
  holdDancer(held: boolean) {
    renderer.holdDancer(held);
  },
  nextNote(lane?: number) {
    const time = currentChartTime();
    const note = game.notes.find(
      (item) => !item.judged && !item.skipped && item.time >= time - 0.05 && (lane === undefined || item.lane === lane),
    );
    return note ? { time: note.time, lane: note.lane } : null;
  },
};

(window as unknown as { __fourbeat: typeof debug }).__fourbeat = debug;

loadPrefs();
renderer.resize();
registerShell();

function registerShell(): void {
  if (!('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL || './';
  const url = new URL('sw.js', new URL(base, window.location.href)).href;
  void navigator.serviceWorker.register(url).catch(() => undefined);
}
