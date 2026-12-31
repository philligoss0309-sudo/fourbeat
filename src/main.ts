import './app/site'; // first: decides where saves live
import { CardTabs, wireFold } from './menu/tabs';
import { syncRosterLayout } from './dancers/drifa';
import { BattleMode } from './battle/mode';
import { LocalSplit, type SplitChart, type SplitHost } from './local/split';
import { type Kickoff, countWord, pauseLoop, planKickoff, planRewind, REWIND_SOUND } from './rules/flow';
import { MenuFocus, MenuNavPoller, type NavScope } from './rules/gamepad-nav';
import { canVibrate, padButtonNames, shake, type InputDevice } from './rules/haptics';
import { TimingSetup, timingSetupSeen } from './rules/timing-setup';
import { SynthEngine } from './sound/audio';
import { defaultBpmProvider, type BpmLookupProvider, type LookupResult } from './songs/bpm-lookup';
import { BpmSuggestionPanel, type ImportedSong } from './songs/bpm-panel';
import { fitHolds, forThumbs, playsByTouch, shareThumbs, thinDoubles } from './rules/holds';
import { chartFromAccents, clampDuration, generateYoutubeChart } from './songs/chart';
import { builtInNotes } from './songs/charts';
import { accuracyOf, describeOffset, gradeLabel, judgedCount, letterGrade } from './rules/grade';
import { Run, type JudgeEvent } from './rules/game';
import { Input, isPauseOverlayTouch } from './rules/input';
import { DEFAULT_PLAYLIST_URL, parseYouTubeInput, type YtTarget } from './songs/parseUrl';
import { Renderer } from './stage/render';
import type { EffectHost } from './effects/show';
import { TourEffects } from './effects/tour';
import { VersusEffects } from './effects/versus';
import { songEnd } from './effects/watch';
import { CHART_VERSION, TRACK_LIST, buildTrack, normalizeTrackId, setOwnTracks, trackMeta } from './songs/tracks';
import { BackupPanel } from './app/backup-panel';
import { OwnSongs } from './own/view';
import { isOwnId, madeChart, packHits, type OwnSong } from './own/songs';
import { drawnNotes } from './own/chart';
import { MENU_COLORS } from './menu/menu-colors';
import { buddyLine, streakLine } from './looks/extras';
import { bandsOf, song as lookSong } from './looks/song';
import { cycle, songsOf, StageMenu } from './menu/stage-menu';
import { MenuCuts, wireCuts } from './menu/cuts';
import { APPROACH, DIFFICULTIES, isDifficulty, type Difficulty, type Mode, type Note, type TrackId } from './rules/types';
import { FEELS, isCenter, normalizeFeel, normalizeShake } from './stage/feel';
import { chordCountForLane, grooveHalfTime } from './dancers/dancer';
import { reducedMotion } from './stage/motion';
import { unlockArt, UnlockReveal } from './menu/unlocks';
import { Backdrop, type Scene } from './stage/backdrop';
import { danceTo } from './tour/figure';
import { OPEN_TONE, ROOM_SOUND, type Room } from './sound/room-music';
import { NAME_CALLOUT_SRCS, VoiceBarks, characterHypeVocal, characterNameVocal, characterPeakVocal, characterPickerHypeVocal, characterSelectionFollowUp, countdownVocal, voicePercentToGain } from './sound/barks';
import { GradeCalloutShuffle } from './sound/grade-callouts';
import { VersusCalloutShuffle, type VersusResult } from './sound/versus-callouts';
import {
  CALLOUT_LEAD_SEC,
  COUNTDOWN_STEPS,
  calloutAction,
  calloutDelaySec,
  planResumeCallouts,
  planIntroCallouts,
  introHoldTotalMs,
  introStepMs,
  resumeCountdownLabel as countdownLabelFor,
  planStartCallouts,
  resumeCountdownLabel,
  resumeCountdownTotalMs,
  type StartCallout,
} from './sound/callouts';
import { ALT_OUTFITS,
  CHARACTER_LIST,
  DEFAULT_CHARACTER,
  characterMeta,
  cutinStripCandidates,
  isCharacterId,
  portraitSrc,
  victoryFrameSrcs,
  type CharacterId,
 type OutfitId, } from './dancers/characters';
import { visualTier } from './rules/visual';
import { YouTubePlayer } from './songs/youtube';
import { SoundCloudPlayer } from './songs/soundcloud';
import {
  ComboCheerTracker,
  STORY_BEATS,
  ScSkipGuard,
  comboMeterStyleFor,
  detectExternalSource,
  effectivePracticeRate,
  hasUnseenStoryBeats,
  isRateModSupported,
  loadScTrackMeta,
  loadStoryProgress,
  markStoryBeatRead,
  markStoryBeatsSeen,
  normalizeShortSoundCloudUrl,
  parseSoundCloudAny,
  resolveSoundCloudViaOEmbed,
  recordLegitRunForStory,
  saveScTrackMeta,
  saveStoryProgress,
  storyBeatBadgeState,
  storyBeatsForCharacter,
  upsertScTrackMeta,
  type ComboCheerEvent,
  type ScTarget,
  type ScTrackMeta,
  type StoryBeat,
  type StoryProgressState,
} from './versions/v13_1';
import { mountFriendActions } from './app/pwa';
import { installZoomGuard } from './app/zoom';
import { OnlineVersus, type OnlineGameHost } from './online/controller';
import { inviteCode } from './online/invite';
import { relayUrl } from './online/transport';
import { boardKey } from './scores/board';
import { Scores } from './scores/client';
import { ScoreLine, ScoresPage } from './scores/view';
import { PlayerCharts } from './player-charts/client';
import type { ChartRow } from './player-charts/board';
import { MakerLine, PlayerChartsPage, whyChart } from './player-charts/view';
import { TourMode, type TourHost } from './tour/controller';
import {
  CHORUS_PREVIEWS,
  DEFAULT_KEYBINDS,
  YtSkipGuard,
  addSavedPlaylist,
  applyMirrorToNotes,
  clampLift,
  clampVolume,
  computeOffsetCalibration,
  formatKeyLabel,
  isHitsoundPreset,
  liveClearStatus,
  loadPersonalBests,
  loadSavedPlaylists,
  loadYtVideoMeta,
  pbKey,
  rebindLaneKey,
  recordPersonalBest,
  removeSavedPlaylist,
  savePersonalBests,
  saveSavedPlaylists,
  saveYtVideoMeta,
  shortYouTubeErrorReason,
  upsertYtVideoMeta,
  type PersonalBest,
  type SavedPlaylist,
  type ScrollDirection,
  type YtVideoMeta,
} from './versions/v11';
import { IDOL_PROFILES } from './dancers/profiles';
import { createStoryDialogue } from './dancers/story-dialogue';
import { menuLineVocal, storyLineVocal } from './sound/vocal-set';
import { clampDancerOpacity } from './rules/settings';
import { DUO_PAIRS, DUO_PAIR_LIST, activeDuoPair, clearDuoPick, duoIncludesCharacter, duoPickForCharacter, loadDuoPick, saveDuoPick, type DuoPairId } from './versions/v14';
import { duoBarColors, duoPickerHtml } from './dancers/duo-picker';
import { CutinCanvasRenderer } from './stage/cutin-canvas';
import { settleWithin } from './stage/fan-crowd';
import { judgeDisplayText } from './stage/judge-label';
import { LOOKS, type LookId } from './looks';
import './looks/looks.css';
import { PipWindow } from './effects/pip';
import { placePip, type PipSpot } from './effects/pip-place';
import { NeonCrew } from './stage/neon-crew';
import { VisualFeedback } from './stage/visual-feedback-view';
import { MenuEqualizers, menuTickerCopy } from './menu/menu-equalizers';
import {
  duoLinkUpBannerFor,
  parseVocalChartNotes,
  resultsVictoryQuip,
  shouldFireResultsPeakVocal,
  type VocalChartFileRaw,
} from './versions/v15';
import {
  COSMETIC_CATALOG,
  EMPTY_AB_LOOP,
  GamepadPoller,
  canSaveLegitProgress,
  clampPracticeRate,
  collectAutoPlayHits,
  computeTimingStats,
  cosmeticBadgeState,
  decodeGhostBlob,
  encodeGhostBlob,
  encodeYoutubeChartHash,
  equipCosmetic,
  equippedOutfitFor,
  evaluateCosmeticUnlocks,
  setCharacterOutfit,
  formatPracticeBadge,
  ghostPaceDelta,
  ghostStateAt,
  ghostStoreKey,
  hasUnseenCosmetics,
  isAbLoopActive,
  isPracticeActive,
  loadCosmetics,
  loadDailyStreak,
  loadGhostStore,
  localDateKey,
  markCosmeticsSeen,
  parseYoutubeChartHash,
  recordGhostReplay,
  recordLegitRunInStreak,
  saveCosmetics,
  saveDailyStreak,
  saveGhostStore,
  setLoopPointA,
  setLoopPointB,
  shouldPlayCharacterSting,
  shouldTriggerAbLoop,
  type AbLoop,
  type CosmeticsState,
  type DailyStreakState,
  type GhostReplay,
  type GhostSample,
  type GhostStore,
  type PracticeRate,
} from './versions/v12';
import {
  SyncGhostTracker,
  boardSkinIdFromCosmeticId,
} from './versions/v14';
import {
  DEFAULT_VISUAL_SETTINGS,
  clampLaneDim,
  clampOffsetMs,
  clampPadRaise,
  clampPadSize,
  clampScrollSpeed,
  formatTimeMMSS,
  drawnVisuals,
  normalizeVisualSettings,
  laneColors,
  scrollSpeedLabel,
  type BeatGridMode,
  type LanePaletteId,
  type MissFeedbackMode,
  type NoteStyle,
  type VisualSettings,
} from './rules/settings';

import { ClipRecorder } from './app/clip-recorder';
import { StickSwipes, placeGlides, placeSwipes, windUpTo } from './rules/swipes';
import { firstBarStep, hasMoveCues, placeMoves } from './rules/moves';
import type { MoveDemo, MoveStyle } from './menu/move-demo';
import { TUTORIAL_TRACK, TutorialCoach, TutorialPanel, markTutorialDone, tutorialDone } from './menu/tutorial';
type Screen = 'menu' | 'play' | 'results';
type Arm = 'restart' | 'begin' | null;
/** Tour mode plays part of a song. Null everywhere else, which means the whole song. */
type SongSection = { start: number; end: number };

const DIFF_COPY: Record<Difficulty, string> = {
  chill: 'Quarter-note pulse. One note at a time.',
  normal: 'The full groove, with a few doubles.',
  hard: 'Hats, fills, and more two-note hits.',
  expert: 'Every hit in the song, almost without a break.',
};

const app = must<HTMLElement>('app');
const playBtn = must<HTMLButtonElement>('play-btn');
const pauseBtn = must<HTMLButtonElement>('pause-btn');
const resumeBtn = must<HTMLButtonElement>('resume-btn');
const restartBtn = must<HTMLButtonElement>('restart-btn');
const pauseVisualsBtn = must<HTMLButtonElement>('pause-visuals-btn');
const pauseQuit = must<HTMLButtonElement>('pause-quit');
const pauseTitle = must<HTMLElement>('pause-title');
const pauseMeta = must<HTMLElement>('pause-meta');
const pauseStats = must<HTMLElement>('pause-stats');
const pauseProgressFill = must<HTMLElement>('pause-progress-fill');
const pauseElapsed = must<HTMLElement>('pause-elapsed');
const pauseTotal = must<HTMLElement>('pause-total');
const retryBtn = must<HTMLButtonElement>('retry-btn');
const menuBtn = must<HTMLButtonElement>('menu-btn');
const resultsNext = must<HTMLButtonElement>('results-next');
const results = must<HTMLElement>('results');
const pauseLayer = must<HTMLElement>('pause-layer');
const visualsModal = must<HTMLElement>('visuals-modal');
const visualsBtn = must<HTMLButtonElement>('visuals-btn');
const visualsClose = must<HTMLButtonElement>('visuals-close');
const visCompactBtn = must<HTMLButtonElement>('vis-compact');
const visScrollSlider = must<HTMLInputElement>('vis-scroll');
const visScrollVal = must<HTMLElement>('vis-scroll-val');
const visDimSlider = must<HTMLInputElement>('vis-dim');
const visDimVal = must<HTMLElement>('vis-dim-val');
const visCalmBtn = must<HTMLButtonElement>('vis-calm');
const visEarlyLateBtn = must<HTMLButtonElement>('vis-early-late');
const visOffsetSlider = must<HTMLInputElement>('vis-offset');
const visOffsetVal = must<HTMLElement>('vis-offset-val');
const noteStyleBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-note-style]')];
const lanePaletteBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-lane-palette]')];
const beatGridBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-beat-grid]')];
const missFeedbackBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-miss-feedback]')];
const clearBadge = must<HTMLElement>('clear-badge');
const assistBadge = must<HTMLElement>('assist-badge');
var stageMenu: StageMenu | undefined; // var: read by boot-time calls above its line
var songAssetsWanted = false; // var: read by boot-time calls above its line
const previewBtns = [...document.querySelectorAll<HTMLElement>('[data-preview-track]')];
const pbBadges = [...document.querySelectorAll<HTMLElement>('[data-pb-track]')];
const ytFavLabel = must<HTMLInputElement>('yt-fav-label');
const ytSaveFav = must<HTMLButtonElement>('yt-save-fav');
const ytFavList = must<HTMLElement>('yt-fav-list');
const visLiftSlider = must<HTMLInputElement>('vis-lift');
const visLiftVal = must<HTMLElement>('vis-lift-val');
const visHapticsBtn = must<HTMLButtonElement>('vis-haptics');
const visSwipeNotesBtn = must<HTMLButtonElement>('vis-swipe-notes');
const visLaneSlideBtn = must<HTMLButtonElement>('vis-lane-slide');
const visTouchHoldsBtn = must<HTMLButtonElement>('vis-touch-holds');
const visPadSize = must<HTMLInputElement>('vis-pad-size');
const visPadSizeVal = must<HTMLElement>('vis-pad-size-val');
const visPadRaise = must<HTMLInputElement>('vis-pad-raise');
const visPadRaiseVal = must<HTMLElement>('vis-pad-raise-val');
const scrollDirBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-scroll-dir]')];
const visFocusBtn = must<HTMLButtonElement>('vis-focus');
const visBeatSnapBtn = must<HTMLButtonElement>('vis-beat-snap');
const visMirrorBtn = must<HTMLButtonElement>('vis-mirror');
const visNoFailBtn = must<HTMLButtonElement>('vis-nofail');
const visBtMuteBtn = must<HTMLButtonElement>('vis-bt-mute');
const hitsoundPresetBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-hitsound-preset]')];
const visVolMusic = must<HTMLInputElement>('vis-vol-music');
const visVolMusicVal = must<HTMLElement>('vis-vol-music-val');
const visVolHits = must<HTMLInputElement>('vis-vol-hits');
const visVolHitsVal = must<HTMLElement>('vis-vol-hits-val');
const visVolVoice = must<HTMLInputElement>('vis-vol-voice');
const visVolVoiceVal = must<HTMLElement>('vis-vol-voice-val');
const rebindBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-rebind-lane]')];
const visKeysReset = must<HTMLButtonElement>('vis-keys-reset');
const visKeyHint = must<HTMLElement>('vis-key-hint');
const visWizardOpen = must<HTMLButtonElement>('vis-wizard-open');
const offsetWizardPanel = must<HTMLElement>('offset-wizard-panel');
const wizCount = must<HTMLElement>('wiz-count');
const wizPulse = must<HTMLElement>('wiz-pulse');
const wizTapBtn = must<HTMLButtonElement>('wiz-tap-btn');
const wizResult = must<HTMLElement>('wiz-result');
const wizApplyBtn = must<HTMLButtonElement>('wiz-apply-btn');
const wizRetryBtn = must<HTMLButtonElement>('wiz-retry-btn');
const wizCloseBtn = must<HTMLButtonElement>('wiz-close-btn');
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
const resultsModeNote = must<HTMLElement>('results-mode-note');
const resultsHeatmap = must<HTMLCanvasElement>('results-heatmap');
const resultsTimingMean = must<HTMLElement>('results-timing-mean');
const resultsTimingDist = must<HTMLElement>('results-timing-dist');
const ghostCopyBtn = must<HTMLButtonElement>('ghost-copy-btn');
const ghostOpenImport = must<HTMLButtonElement>('ghost-open-import');
const practiceBadge = must<HTMLElement>('practice-badge');
const autoBadge = must<HTMLElement>('auto-badge');
const syncBadge = must<HTMLElement>('sync-badge');
const gamepadBadge = must<HTMLElement>('gamepad-badge');
const ghostHud = must<HTMLElement>('ghost-hud');
const streakPill = must<HTMLElement>('streak-pill');
const equippedTitlePill = must<HTMLElement>('equipped-title-pill');
const cosmeticsBtn = must<HTMLButtonElement>('cosmetics-btn');
const cosmeticsNewDot = must<HTMLElement>('cosmetics-new-dot');
const cosmeticsModal = must<HTMLElement>('cosmetics-modal');
const cosmeticsClose = must<HTMLButtonElement>('cosmetics-close');
const unlockTabs = new CardTabs(cosmeticsModal);
const cosmeticsOutfits = must<HTMLElement>('cosmetics-outfits');
const cosmeticsSkins = must<HTMLElement>('cosmetics-skins');
const outfitDefaultBtn = must<HTMLButtonElement>('outfit-default-btn');
const outfitAltBtn = must<HTMLButtonElement>('outfit-alt-btn');
const outfitAltLabel = must<HTMLElement>('outfit-alt-label');
const outfitAltBadge = must<HTMLElement>('outfit-alt-badge');
const outfitUnlockHint = must<HTMLElement>('outfit-unlock-hint');
const cosmeticsFrames = must<HTMLElement>('cosmetics-frames');
const cosmeticsTitles = must<HTMLElement>('cosmetics-titles');
const stCurrent = must<HTMLElement>('st-current');
const stBest = must<HTMLElement>('st-best');
const stClears = must<HTMLElement>('st-clears');
const stCombo = must<HTMLElement>('st-combo');
const ytCopyChartBtn = must<HTMLButtonElement>('yt-copy-chart');
const practiceBar = must<HTMLElement>('practice-bar');
const practiceBarRate = must<HTMLElement>('practice-bar-rate');
const practiceBarLoop = must<HTMLElement>('practice-bar-loop');
const pracSetA = must<HTMLButtonElement>('prac-set-a');
const pracSetB = must<HTMLButtonElement>('prac-set-b');
const pracJumpA = must<HTMLButtonElement>('prac-jump-a');
const pracClear = must<HTMLButtonElement>('prac-clear');
const pauseLoopStatus = must<HTMLElement>('pause-loop-status');
const pauseSetA = must<HTMLButtonElement>('pause-set-a');
const pauseSetB = must<HTMLButtonElement>('pause-set-b');
const pauseJumpA = must<HTMLButtonElement>('pause-jump-a');
const pauseClearLoop = must<HTMLButtonElement>('pause-clear-loop');
const feelBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-feel]')];
const shakeBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-shake]')];
const feelAbout = [...document.querySelectorAll<HTMLElement>('.feel-about')];
const visRoomyBtn = must<HTMLButtonElement>('vis-roomy');
const pauseRateBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-practice-rate]')];
const visRateBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-vis-rate]')];
const visRateVal = must<HTMLElement>('vis-rate-val');
const visCharStingsBtn = must<HTMLButtonElement>('vis-char-stings');
const visShowGhostBtn = must<HTMLButtonElement>('vis-show-ghost');
const visAutoPlayBtn = must<HTMLButtonElement>('vis-autoplay');
const visLiteBtn = must<HTMLButtonElement>('vis-lite');
const visNeonCrewBtn = must<HTMLButtonElement>('vis-neon-crew');
const visPipBtn = must<HTMLButtonElement>('vis-pip');
const lookBtns = (Object.keys(LOOKS) as LookId[]).map((id) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'look-card';
  btn.dataset.look = id;
  btn.setAttribute('role', 'radio');
  btn.innerHTML = `<i aria-hidden="true"><u></u><u></u><u></u><u></u></i><strong>${LOOKS[id].name}</strong><small>${LOOKS[id].about}</small>`;
  btn.addEventListener('click', () => {
    visuals.look = id;
    applyVisualSettings(true);
  });
  document.querySelector('.look-list')!.append(btn);
  return btn;
});
const duoModeBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-duo-mode]')];
const ghostImportInput = must<HTMLInputElement>('ghost-import-input');
const ghostImportBtn = must<HTMLButtonElement>('ghost-import-btn');
const ghostClearBtn = must<HTMLButtonElement>('ghost-clear-btn');
const ghostActiveStatus = must<HTMLElement>('ghost-active-status');
const judgeEl = must<HTMLElement>('judge');
const timingTag = must<HTMLElement>('timing-tag');
const countEl = must<HTMLElement>('count');
const scTap = must<HTMLElement>('sc-tap');
const floatCombo = must<HTMLElement>('float-combo');
const stage = must<HTMLElement>('stage');
// Staged visual-feedback pass: side layer (FEVER + comets + visualizer hook), cabinet jostle, crowd jump.
const tickerTopEl = must<HTMLElement>('menu-ticker-top');
const tickerBotEl = must<HTMLElement>('menu-ticker-bot');
const tickerTopTrack = must<HTMLElement>('ticker-top-track');
const tickerBotTrack = must<HTMLElement>('ticker-bot-track');
const tickerTopMeter = must<HTMLCanvasElement>('ticker-top-meter');
const tickerBotMeter = must<HTMLCanvasElement>('ticker-bot-meter');
/** Lite mode is calm whatever the Calm Background button says. */
const calmOn = (): boolean => visuals.calmBackground || visuals.lite;
const shellEl = app.querySelector<HTMLElement>('.shell')!;
const menuEq = new MenuEqualizers({
  app,
  shell: shellEl,
  topTicker: tickerTopEl,
  botTicker: tickerBotEl,
  topMeter: tickerTopMeter,
  botMeter: tickerBotMeter,
  isReducedMotion: () =>
    calmOn() ||
    reducedMotion(),
  isChorusActive: () => previewingTrack !== null,
  chorusBpm: () => (previewingTrack ? trackMeta(previewingTrack).bpm : trackMeta(trackId).bpm),
  tickerOnly: true,
});
function syncMenuTicker(): void {
  const meta = trackMeta(trackId);
  const trackBtn = document.getElementById(`track-${trackId}`);
  const emText = trackBtn?.querySelector('em')?.textContent?.split('·')[0]?.trim() || 'Arcade Electro Rush';
  const ytLabel = ytFavLabel.value.trim() || yt.title || 'DONOHARM';
  const copy = menuTickerCopy({
    mode,
    trackTitle: meta.title,
    trackSubtitle: emText,
    characterName: characterMeta(characterId).name,
    difficulty,
    youtubeLabel: ytLabel,
  });
  const best = mode === 'synth' ? personalBests[pbKey(trackId, difficulty)] : undefined;
  const line = `${copy.top}${best ? `YOUR BEST: ${best.grade} ${best.score.toLocaleString('en-US')}    ◆    ` : ''}${copy.bottom}`;
  for (const seg of tickerTopTrack.querySelectorAll('.ticker-seg')) seg.textContent = line;
  for (const seg of tickerBotTrack.querySelectorAll('.ticker-seg')) seg.textContent = copy.bottom;
  menuEq.sync();
  stageMenu?.sync();
}
const crew = new NeonCrew();
const pip = new PipWindow((id) => resolveAsset(`./backdrops/stage-${id}.webp?v=1`));
const visualFeedback = new VisualFeedback({
  app,
  stage,
  pads: must<HTMLElement>('pads'),
  resolveAsset: (src) => resolveAsset(src),
  character: () => renderer.hall,
  torn: () => tour?.torn ?? 0,
  prefs: () => ({
    calmBackground: calmOn(),
    focusMode: visuals.focusMode,
    reducedMotion: reducedMotion(),
  }),
  audioTap: () => engine.visualizerTap(),
  mode: () => mode,
  crew,
  look: () => renderer.playLook,
  feel: () => visuals.feel,
  shake: () => visuals.shake,
});
const canvas = must<HTMLCanvasElement>('game');
const pads = [...document.querySelectorAll<HTMLElement>('.pad')];
const ytCard = must<HTMLElement>('yt-card');
const ytError = must<HTMLElement>('yt-error');
const scUrl = must<HTMLInputElement>('sc-url');
const scLoad = must<HTMLButtonElement>('sc-load');
const scFavLabel = must<HTMLInputElement>('sc-fav-label');
const scSaveFav = must<HTMLButtonElement>('sc-save-fav');
const scFavList = must<HTMLElement>('sc-fav-list');
const scCard = must<HTMLElement>('sc-card');
const scError = must<HTMLElement>('sc-error');
const scNowPlaying = must<HTMLElement>('sc-now-playing');
const scPrev = must<HTMLButtonElement>('sc-prev');
const scPlay = must<HTMLButtonElement>('sc-play');
const scNext = must<HTMLButtonElement>('sc-next');
const pauseRateNote = must<HTMLElement>('pause-rate-note');
const comboCutinCanvas = new CutinCanvasRenderer(must<HTMLCanvasElement>('combo-cutin-canvas'));
const duoLinkBanner = must<HTMLElement>('duo-link-banner');
const duoLinkHeadline = must<HTMLElement>('duo-link-headline');
const duoLinkSubline = must<HTMLElement>('duo-link-subline');
const resultsVictoryImg = must<HTMLImageElement>('results-victory-img');
const resultsVictoryQuipEl = must<HTMLElement>('results-victory-quip');
const visDancerOpacitySlider = must<HTMLInputElement>('vis-dancer-opacity');
const visDancerOpacityVal = must<HTMLElement>('vis-dancer-opacity-val');
const visDancerOpacityHint = must<HTMLElement>('vis-dancer-opacity-hint');
const storyToggle = must<HTMLButtonElement>('story-toggle');
const storyNewDot = must<HTMLElement>('story-new-dot');
const idolStoryPanel = must<HTMLElement>('idol-story-panel');
const idolStoryList = must<HTMLElement>('idol-story-list');
const storyDialogueRoot = must<HTMLElement>('story-dialogue');
const cosmeticsStories = must<HTMLElement>('cosmetics-stories');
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
// Six-dancer layout only once Drífa's staged roster slot is shown.
syncRosterLayout(charGrid);
const diffBlurb = must<HTMLElement>('diff-blurb');
const toastEl = must<HTMLElement>('toast');
const modeSynth = must<HTMLButtonElement>('mode-synth');
const modeYt = must<HTMLButtonElement>('mode-yt');
const modeSc = must<HTMLButtonElement>('mode-sc');
const presets = [...document.querySelectorAll<HTMLButtonElement>('.preset')];

const engine = new SynthEngine();
const yt = new YouTubePlayer();
let ytStarting = false;
const game = new Run();
const input = new Input();
const renderer = new Renderer(canvas);
renderer.crew = crew;
const barks = new VoiceBarks();

let screen: Screen = 'menu';
let mode: Mode = 'synth';
let trackId: TrackId = 'neon-01';
let scMeta: Record<string, ScTrackMeta> = loadScTrackMeta();
let scResolvedTarget: { input: string; target: ScTarget } | null = null;
let scResolveSeq = 0;
let scPlaylists: SavedPlaylist[] = loadSavedPlaylistsFromKey('fourbeat-sc-playlists-v1');
const scSkipGuard = new ScSkipGuard(10);
const comboCheerTracker = new ComboCheerTracker();
let residentCutinFallbackImg: HTMLImageElement | null = null;
let duoLinkTimer = 0;
let duoPick: DuoPairId | null = loadDuoPick();
let duoPickerOpen = false;
const duoSection = must<HTMLElement>('duo-section');
function renderDuoPicker(): void {
  duoSection.innerHTML = duoPickerHtml({ lead: characterId, picked: duoPick, open: duoPickerOpen });
  const [pa, pb] = duoBarColors({ lead: characterId, picked: duoPick });
  duoSection.style.setProperty('--pa', pa);
  duoSection.style.setProperty('--pb', pb);
}
duoSection.addEventListener('click', (event) => {
  const target = (event.target as Element).closest<HTMLButtonElement>('button');
  if (!target) return;
  if (target.dataset.duo) {
    const chosen = target.dataset.duo as DuoPairId;
    // A duo can be selected only if the equipped character is one of its two members.
    if (!duoIncludesCharacter(chosen, characterId)) return;
    duoPick = chosen;
    saveDuoPick(duoPick);
    renderStreakAndCosmeticsUi();
    preloadSessionBeforePlay();
  } else {
    duoPickerOpen = !duoPickerOpen;
    renderDuoPicker();
  }
});
let runTriggeredDuoLinkUp = false;
let runTriggeredDuoPairs: DuoPairId[] = [];
let residentCutinKey = '';
let residentCutinImg: HTMLImageElement | null = null;
let residentCutinUrl = '';
let residentCutinDecoded: Promise<void> = Promise.resolve();
let victoryLoopTimer = 0;
let residentVictoryImgs: HTMLImageElement[] = [];
const vocalChartCache = new Map<TrackId, VocalChartFileRaw>();
let comboCheerTimer = 0;
let storyProgress: StoryProgressState = loadStoryProgress();
let peakVocalPlayedThisRun = false;
const calloutStore = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
const gradeCallouts = new GradeCalloutShuffle(calloutStore);
const versusCallouts = new VersusCalloutShuffle(calloutStore);
let versusCalloutTimer = 0;
let runReachedPeak = false;
let difficulty: Difficulty = 'normal';
let bpm = 120;
let offsetMs = 0;
let tickOn = true;
let voiceOn = true;
let characterId: CharacterId = DEFAULT_CHARACTER;
let visuals: VisualSettings = { ...DEFAULT_VISUAL_SETTINGS };
let personalBests: Record<string, PersonalBest> = {};
let abLoop: AbLoop = { ...EMPTY_AB_LOOP };
let runUsedNonLegit = false;
let ghostStore: GhostStore = {};
let importedGhost: GhostReplay | null = null;
let lastRunGhost: GhostReplay | null = null;
let ghostSamples: GhostSample[] = [];
let lastGhostSampleSec = -1;
let dailyStreak: DailyStreakState = loadDailyStreak();
let cosmetics: CosmeticsState = loadCosmetics();
const syncTracker = new SyncGhostTracker();
renderer.onDuoLinkUp = (pairId) => {
  if (pairId === 'neon-ginger') runTriggeredDuoLinkUp = true; // the bonus story beat is Neon + Ginger only
  if (!runTriggeredDuoPairs.includes(pairId)) runTriggeredDuoPairs.push(pairId); // each pair unlocks its own bonus duo beat
  const banner = duoLinkUpBannerFor(pairId, visuals.focusMode);
  if (banner && banner.silent) {
    if (duoLinkTimer) window.clearTimeout(duoLinkTimer);
    duoLinkHeadline.textContent = banner.headline;
    duoLinkSubline.textContent = banner.subline;
    duoLinkBanner.hidden = false;
    duoLinkTimer = window.setTimeout(() => {
      duoLinkBanner.hidden = true;
      duoLinkTimer = 0;
    }, banner.durationMs);
  }
};
let lastRunMissAt = -1e9;
const gamepadPoller = new GamepadPoller();
let gamepadConnected = false;
/** What played the last lane. Button hints and shakes follow it. */
let inputDevice: InputDevice = 'keys';
/** A phone or tablet, where key names on notes would mean nothing. */
const TOUCH_FIRST = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
let playedWith: InputDevice | null = null;
let padName = '';
function noteDevice(device: InputDevice, name = padName): void {
  playedWith = device;
  if (device === inputDevice && name === padName) return;
  inputDevice = device;
  padName = name;
  syncKeybindLabels();
}
/** Holding with one thumb while the other plays every lane is too much, so holds are taps on a touch screen. */
const holdsAsTaps = (): boolean =>
  !visuals.touchHolds && playsByTouch(playedWith, gamepadConnected, window.matchMedia('(hover: none) and (pointer: coarse)').matches);
/** The last step before a song starts. A chart the player drew keeps its lanes, and one made on the spot may lose some doubles. */
function forPlayer(notes: Run['notes'], from: 'song' | 'drawn' | 'made'): Run['notes'] {
  if (!holdsAsTaps()) return notes;
  const taps = forThumbs(notes);
  if (from === 'drawn') return taps;
  const shared = shareThumbs(taps);
  return from === 'made' ? thinDoubles(shared) : shared;
}
let ytVideoMeta: Record<string, YtVideoMeta> = {};
let savedPlaylists: SavedPlaylist[] = [];
const ytSkipGuard = new YtSkipGuard(8);
let previewingTrack: TrackId | null = null;
let rebindingLane: number | null = null;
let wizRunning = false;
let wizTimer = 0;
let wizBeatIndex = 0;
let wizAnchorMs = 0;
let wizDeltas: number[] = [];
let wizComputedOffset: number | null = null;
const WIZ_BEAT_MS = 500; // 120 BPM steady calibration metronome
const WIZ_TARGET_TAPS = 8;
let chartVideoId = '';
let playedVideoId = '';
let playedIndex = 0;
let queuedId = '';
let builtDuration = 0;
let arm: Arm = null;
let waitingForId = false;
let roundStartedAt = 0;
let resumeCountdownUntil = 0;
let resumeCountdownStartedAt = 0;
let shownAt = -1;
let toastTimer = 0;
let looping = false;
let lastNow = 0;
let songSection: SongSection | null = null;
/** The loops for comparing move placement, in a demo build only, and the one being played. */
let moveDemo: MoveDemo | null = null;
let moveTrial: { id: TrackId; style: MoveStyle } | null = null;
let tour: TourMode | null = null;
const taps: number[] = [];
/** Set while the tutorial borrows the stage. The coach arrives once the song has loaded. */
interface TutorialSession { coach: TutorialCoach | null }
let tutorial: TutorialSession | null = null;

const sc = new SoundCloudPlayer('sc-player', {
  onTrackChange(trackKey, title, durationSec) {
    scSkipGuard.recordPlayable();
    scError.hidden = true;
    scNowPlaying.textContent = title || 'SoundCloud track';
    notifyBpmSuggestSongChanged();
    const saved = scMeta[trackKey];
    if (saved) {
      applyBpm(saved.bpm, false, false);
      applyOffset(saved.offsetMs, false);
    }
    if (mode === 'soundcloud' && (game.status === 'playing' || game.status === 'paused')) {
      beginSoundCloudChart(trackKey, durationSec);
    }
  },
  onTrackUnplayable(trackKey, reason) {
    if (sc.isPlaylist) {
      const { shouldSkip } = scSkipGuard.recordSkip(trackKey);
      if (shouldSkip) {
        toast(`Skipped track: ${reason}`);
        sc.next();
        return;
      }
    }
    scError.textContent = reason;
    scError.hidden = false;
    toast(reason);
  },
  onError(message) {
    scError.textContent = message;
    scError.hidden = false;
  },
  onClearError() {
    scError.hidden = true;
    scError.textContent = '';
  },
  onBlocked(blocked) {
    scTap.hidden = !blocked;
  },
});
for (const type of ['touchend', 'click', 'keydown'] as const) {
  document.addEventListener(type, () => {
    if (mode === 'soundcloud' && game.status === 'playing') sc.retry();
  }, { capture: true, passive: true });
}

game.onFinish = () => {
  if (tour?.inSong) {
    engine.latch();
    tour.songFinished();
    return;
  }
  if (moveTrial) return leaveMoveTrial(judgedCount(game.score) > 0 ? accuracyOf(game.score) : 0);
  if (tutorial) return quitToMenu(); // the coach loops the song, so this is only a fallback
  if (online?.inMatch) {
    engine.fadeOutFile(1.4);
    engine.latch();
    online.localFinished();
    return;
  }
  if (mode === 'synth') {
    engine.fadeOutFile(1.4);
    engine.latch();
  } else if (mode === 'soundcloud') sc.pause();
  else yt.latchPause();
  showResults();
};

yt.onErrorMessage = (message) => {
  ytError.hidden = message.length === 0;
  ytError.textContent = message;
};

yt.onStartStalled = () => {
  if (mode === 'youtube' && game.status === 'playing') toast('The video has not started. Tap the video to play it.');
};

yt.onSeek = (time) => {
  if (mode !== 'youtube' || game.status !== 'playing') return;
  if (performance.now() - roundStartedAt < 900) return;
  game.seek(time + offsetMs / 1000);
  toast('Seeked — score reset');
};

yt.onErrorDetail = (code) => {
  // 'empty' means the link itself never loaded, so there is no track to skip past.
  const skipCodes = new Set<number | string>([2, 5, 100, 101, 150]);
  if (!skipCodes.has(code)) return;
  if (ytSkipGuard.shouldAutoSkip(yt.videoId, yt.playlistIndex(), yt.isPlaylist)) {
    const reason = shortYouTubeErrorReason(code);
    toast(`Skipped track (${reason}) — loading next…`);
    window.setTimeout(() => {
      yt.next();
    }, 350);
  } else if (yt.isPlaylist && ytSkipGuard.skippedCount > 0) {
    toast('All tracks in this playlist appear unavailable or embed-blocked.');
  }
};

yt.onVideo = (id, title) => {
  nowPlaying.textContent = title || 'YouTube track';
  notifyBpmSuggestSongChanged();
  ytSkipGuard.markPlayable();
  const saved = ytVideoMeta[id];
  if (saved) {
    applyBpm(saved.bpm, false, false);
    applyOffset(saved.offsetMs, false);
  }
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
      beginIntroHold();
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

input.attach(pads, stage);
input.canAcceptStageTouch = () =>
  screen === 'play' &&
  game.status === 'playing' &&
  pauseLayer.hidden &&
  visualsModal.hidden &&
  results.hidden;
input.onDown = (lane) => {
  if (screen === 'menu') {
    if (menuIsFront()) stageMenu?.step(lane);
    return;
  }
  if (game.status !== 'playing' || introHoldActive || rewinding()) return;
  if (tutorial?.coach?.press(lane)) return;
  if (!game.tryHit(lane, currentChartTime())) game.whiff(lane, currentChartTime());
  syncFeedback();
};

input.canSwipe = () => screen === 'play' && game.status === 'playing' && !introHoldActive && !rewinding() && game.hasFlicks;
input.onSwipe = (dir, whole) => {
  game.swipe(dir, currentChartTime(), whole);
  syncFeedback();
};
input.onPass = (lane) => game.touchGlide(lane, currentChartTime());
/** A Glide is under way, so a finger crosses lanes whatever the Slide Between Lanes setting says. */
const playingGlide = (): boolean => input.canSwipe() && game.nearGlide(currentChartTime());
input.onDevice = noteDevice;
// Tutorial lessons judge each press themselves, so there a finger keeps its lane.
input.canSlide = (lane) => playingGlide() || (
  visuals.laneSlide && screen === 'play' && game.status === 'playing' && !tutorial && !introHoldActive && !rewinding() &&
  // The finger of a swipe crosses lanes without playing them.
  !game.nearFlick(currentChartTime()) &&
  // A finger on a hold note stays on it, however far the thumb drifts.
  !game.notes.some((note) => note.lane === lane && (note as { held?: string }).held === 'on'));
input.onSlide = (lane) => {
  if (playingGlide()) return game.touchGlide(lane, currentChartTime());
  game.slideInto(lane, currentChartTime());
  syncFeedback();
};
if (!canVibrate()) must<HTMLElement>('vis-haptics-note').textContent = "This browser can't vibrate the device, but a controller can still shake.";
const timingSetup = new TimingSetup({
  beat: (downbeat) => engine.playMetronomeBeat(downbeat),
  unlock: () => engine.unlock(),
  apply: (ms) => applyOffset(ms),
  gamepads: gpPads,
});

modeSynth.addEventListener('click', () => setMode('synth'));
modeYt.addEventListener('click', () => setMode('youtube'));
modeSc.addEventListener('click', () => setMode('soundcloud'));
for (const id of TRACK_LIST) {
  must<HTMLButtonElement>(`track-${id}`).addEventListener('click', () => {
    selectTrack(id);
    if (screen === 'menu' && mode === 'synth' && menuMusic) startTrackPreview(id);
  });
}
for (const btn of previewBtns) {
  const tid = btn.dataset.previewTrack as TrackId | undefined;
  if (!tid) continue;
  const togglePreview = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    if (previewingTrack === tid) stopTrackPreview();
    else {
      selectTrack(tid);
      startTrackPreview(tid);
    }
  };
  btn.addEventListener('click', togglePreview);
  btn.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') togglePreview(event);
  });
}
ytSaveFav.addEventListener('click', () => {
  const url = ytUrl.value.trim();
  if (!parseYouTubeInput(url)) {
    toast('Paste a valid YouTube link before saving.');
    return;
  }
  const label = ytFavLabel.value.trim() || yt.title || 'Saved YouTube Link';
  savedPlaylists = addSavedPlaylist(savedPlaylists, label, url);
  saveSavedPlaylists(savedPlaylists);
  ytFavLabel.value = '';
  renderSavedPlaylists();
  toast(`Saved "${label}"`);
});
for (const name of DIFFICULTIES) {
  must<HTMLButtonElement>(`diff-${name}`).addEventListener('click', () => setDifficulty(name));
}
tickBtn.addEventListener('click', () => setTick(!tickOn));
voiceBtn.addEventListener('click', () => setVoice(!voiceOn));
visualsBtn.addEventListener('click', () => openVisualsModal());
pauseVisualsBtn.addEventListener('click', () => openVisualsModal());
visualsClose.addEventListener('click', () => closeVisualsModal());
visualsModal.addEventListener('click', (event) => {
  if (event.target === visualsModal) closeVisualsModal();
});

visCompactBtn.addEventListener('click', () => {
  visuals.compactPlayUi = !visuals.compactPlayUi;
  applyVisualSettings(true);
});
visScrollSlider.addEventListener('input', () => {
  visuals.scrollSpeed = clampScrollSpeed(Number(visScrollSlider.value));
  applyVisualSettings(true);
});
visDimSlider.addEventListener('input', () => {
  visuals.laneDim = clampLaneDim(Number(visDimSlider.value));
  applyVisualSettings(true);
});
visCalmBtn.addEventListener('click', () => {
  visuals.calmBackground = !visuals.calmBackground;
  applyVisualSettings(true);
});
visEarlyLateBtn.addEventListener('click', () => {
  visuals.earlyLate = !visuals.earlyLate;
  applyVisualSettings(true);
});
visOffsetSlider.addEventListener('input', () => applyOffset(Number(visOffsetSlider.value)));
visHapticsBtn.addEventListener('click', () => {
  visuals.haptics = !visuals.haptics;
  applyVisualSettings(true);
  if (visuals.haptics) shake('touch', 'perfect', 0, []);
});
for (const btn of feelBtns) {
  btn.addEventListener('click', () => {
    visuals.feel = normalizeFeel(btn.dataset.feel);
    applyVisualSettings(true);
    // The sound clock stands still while paused, so a sample would only blurt out on resume.
    if (game.status !== 'paused' && !visuals.bluetoothMute) engine.accent('perfect', 1, false, { center: true });
  });
}
for (const btn of shakeBtns) {
  btn.addEventListener('click', () => {
    visuals.shake = normalizeShake(btn.dataset.shake);
    applyVisualSettings(true);
  });
}
visRoomyBtn.addEventListener('click', () => {
  visuals.roomyTiming = !visuals.roomyTiming;
  applyVisualSettings(true);
});
visLaneSlideBtn.addEventListener('click', () => {
  visuals.laneSlide = !visuals.laneSlide;
  applyVisualSettings(true);
});
visSwipeNotesBtn.addEventListener('click', () => {
  visuals.swipeNotes = !visuals.swipeNotes;
  // Off works right away, even mid-song. On waits for the next song, which places them.
  if (!visuals.swipeNotes) for (const note of game.notes) { delete note.flick; delete note.glide; }
  applyVisualSettings(true);
});
visTouchHoldsBtn.addEventListener('click', () => {
  visuals.touchHolds = !visuals.touchHolds;
  applyVisualSettings(true);
});
for (const slider of [visPadSize, visPadRaise]) slider.addEventListener('input', () => {
  visuals.padSize = clampPadSize(Number(visPadSize.value));
  visuals.padRaise = clampPadRaise(Number(visPadRaise.value));
  applyVisualSettings(true);
  renderer.resize();
});
visLiftSlider.addEventListener('input', () => {
  visuals.lift = clampLift(Number(visLiftSlider.value));
  applyVisualSettings(true);
});
for (const btn of scrollDirBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.scrollDir as ScrollDirection | undefined;
    if (val === 'downscroll' || val === 'upscroll') {
      visuals.scrollDirection = val;
      applyVisualSettings(true);
    }
  });
}
visFocusBtn.addEventListener('click', () => {
  visuals.focusMode = !visuals.focusMode;
  applyVisualSettings(true);
});
visDancerOpacitySlider.addEventListener('input', () => {
  visuals.dancerOpacity = clampDancerOpacity(Number(visDancerOpacitySlider.value) / 100);
  applyVisualSettings(true);
});
visBeatSnapBtn.addEventListener('click', () => {
  visuals.beatSnap = !visuals.beatSnap;
  applyVisualSettings(true);
});
visMirrorBtn.addEventListener('click', () => {
  visuals.mirror = !visuals.mirror;
  applyVisualSettings(true);
  if (game.status === 'playing' || game.status === 'paused') {
    toast(`Mirror Mod ${visuals.mirror ? 'On' : 'Off'} (applies on next start/restart)`);
  }
});
visNoFailBtn.addEventListener('click', () => {
  visuals.noFail = !visuals.noFail;
  if (visuals.noFail && game.status !== 'idle' && game.status !== 'results') runUsedNonLegit = true;
  applyVisualSettings(true);
});
visBtMuteBtn.addEventListener('click', () => {
  visuals.bluetoothMute = !visuals.bluetoothMute;
  applyVisualSettings(true);
});
for (const btn of hitsoundPresetBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.hitsoundPreset;
    if (isHitsoundPreset(val)) {
      visuals.hitsoundPreset = val;
      applyVisualSettings(true);
      engine.unlock();
      if (!visuals.bluetoothMute) engine.accent('perfect', 1, false);
    }
  });
}
visVolMusic.addEventListener('input', () => {
  visuals.musicVolume = clampVolume(Number(visVolMusic.value));
  applyVisualSettings(true);
});
visVolHits.addEventListener('input', () => {
  visuals.hitsoundVolume = clampVolume(Number(visVolHits.value));
  applyVisualSettings(true);
});
visVolVoice.addEventListener('input', () => {
  visuals.voiceVolume = clampVolume(Number(visVolVoice.value));
  applyVisualSettings(true);
});
visWizardOpen.addEventListener('click', () => {
  if (wizRunning) stopOffsetWizard();
  else startOffsetWizard();
});
wizTapBtn.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  recordWizardTap();
});
wizTapBtn.addEventListener('click', (event) => {
  if (event.detail === 0) recordWizardTap();
});
wizRetryBtn.addEventListener('click', () => startOffsetWizard());
wizCloseBtn.addEventListener('click', () => stopOffsetWizard());
wizApplyBtn.addEventListener('click', () => {
  if (wizComputedOffset !== null) {
    applyOffset(wizComputedOffset);
    toast(`Audio offset calibrated to ${wizComputedOffset >= 0 ? '+' : ''}${wizComputedOffset} ms`);
  }
  stopOffsetWizard();
});
for (const btn of rebindBtns) {
  btn.addEventListener('click', () => {
    const lane = Number(btn.dataset.rebindLane);
    if (lane >= 0 && lane < 4) beginKeybindCapture(lane);
  });
}
visKeysReset.addEventListener('click', () => {
  cancelKeybindCapture();
  visuals.keybinds = [...DEFAULT_KEYBINDS];
  applyVisualSettings(true);
  toast('Keybinds reset to D F J K');
});
window.addEventListener('keydown', (event) => {
  if (rebindingLane !== null) {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      cancelKeybindCapture();
      return;
    }
    const next = rebindLaneKey(visuals.keybinds, rebindingLane, event.key);
    visuals.keybinds = next;
    cancelKeybindCapture();
    applyVisualSettings(true);
    return;
  }
  if (wizRunning && !offsetWizardPanel.hidden && (event.code === 'Space' || event.key === ' ')) {
    event.preventDefault();
    recordWizardTap();
  }
}, { capture: true });
for (const btn of noteStyleBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.noteStyle as NoteStyle | undefined;
    if (val === 'character' || val === 'classic') {
      visuals.noteStyle = val;
      applyVisualSettings(true);
    }
  });
}
for (const btn of lanePaletteBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.lanePalette as LanePaletteId | undefined;
    if (val === 'deconflicted' || val === 'high-contrast' || val === 'classic') {
      visuals.lanePalette = val;
      applyVisualSettings(true);
    }
  });
}
for (const btn of beatGridBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.beatGrid as BeatGridMode | undefined;
    if (val === 'subtle' || val === 'bright' || val === 'off') {
      visuals.beatGrid = val;
      applyVisualSettings(true);
    }
  });
}
for (const btn of missFeedbackBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.missFeedback as MissFeedbackMode | undefined;
    if (val === 'slate' || val === 'pulse' || val === 'off') {
      visuals.missFeedback = val;
      applyVisualSettings(true);
    }
  });
}

must<HTMLButtonElement>('profile-toggle').addEventListener('click', () => {
  const panel = must<HTMLElement>('idol-profile');
  const open = panel.hidden;
  panel.hidden = !open;
  const btn = must<HTMLButtonElement>('profile-toggle');
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? 'Profile ▴' : 'Profile ▾';
});
charToggle.addEventListener('click', () => {
  barks.unlock();
  const open = charGrid.hidden;
  charGrid.hidden = !open;
  charToggle.setAttribute('aria-expanded', String(open));
  if (open) barks.play(characterPickerHypeVocal(characterId));
});

// "Welcome to Fourbeat." on the first tap anywhere, once per page load (browsers block sound before a tap).
// Skipped when that tap starts a run, or lands during one, so it never talks over the countdown or a song.
let menuWelcomePlayed = false;
let menuWelcomeAt = -Infinity;
document.addEventListener(
  'pointerdown',
  (event) => {
    if (menuWelcomePlayed) return;
    menuWelcomePlayed = true;
    if (playBtn.contains(event.target as Node) || game.status === 'playing' || game.status === 'paused') return;
    const welcome = menuLineVocal('menu-welcome');
    if (!welcome) return;
    menuWelcomeAt = performance.now();
    barks.play(welcome);
  },
  { capture: true },
);

// "That's still locked." when a locked story beat, outfit, or cosmetic is tapped.
// Locked buttons are disabled, so listen on their containers and hit-test the tap.
function lockedTapTarget(container: HTMLElement, event: PointerEvent): boolean {
  const direct = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('button');
  if (direct && container.contains(direct)) return direct.disabled || direct.dataset.state === 'locked';
  const hit = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
  const btn = hit?.closest<HTMLButtonElement>('button');
  return Boolean(btn && container.contains(btn) && (btn.disabled || btn.dataset.state === 'locked'));
}
for (const container of [idolStoryList, cosmeticsStories, cosmeticsOutfits, cosmeticsSkins, cosmeticsFrames, cosmeticsTitles, outfitAltBtn.parentElement]) {
  container?.addEventListener('pointerdown', (event) => {
    if (!lockedTapTarget(container, event)) return;
    const locked = menuLineVocal('menu-locked');
    if (locked) barks.play(locked);
  });
}

function playEquippedLine(): void {
  const equipped = menuLineVocal('menu-equipped');
  if (equipped) barks.play(equipped);
}
for (const id of CHARACTER_LIST) {
  must<HTMLButtonElement>(`char-${id}`).addEventListener('click', () => {
    barks.unlock();
    const same = characterId === id;
    // selectCharacter stays silent here; the line below is the only voice for this tap.
    selectCharacter(id);
    // Name callout first (off until cleared files are listed), then the line this tap already played.
    barks.playSequence([characterNameVocal(id), characterSelectionFollowUp(id, same)]);
  });
}
installZoomGuard();
document.addEventListener(
  'pointerdown',
  () => {
    engine.unlock();
    barks.unlock();
    if (mode === 'synth') preloadSelectedTrack();
  },
  { capture: true },
);
// A key press may start sound too. Songs begun with a controller can be waiting for one (see syncSoundWait).
document.addEventListener(
  'keydown',
  () => {
    if (engine.ctx && engine.ctx.state !== 'running' && game.status === 'playing') engine.unlock();
  },
  { capture: true },
);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopTrackPreview();
    if (wizRunning) stopOffsetWizard();
    if (tutorial?.coach?.done) quitToMenu();
    if (game.status === 'playing' || resumeCountdownUntil > 0) pauseRun();
    if (game.status === 'paused' && mode === 'synth') engine.pause(); // silent while the page is hidden
  } else {
    if (game.status === 'paused' && pausedAt !== null) engine.resume();
    if (screen === 'results') startResultsMusic();
    resumeMenuMusic();
  }
});
/**
 * A phone stops the song when the player looks at another app, but an online match goes on without them.
 * Coming back, the song jumps to where the others are, so they finish together and only the missed notes are lost.
 */
let songLeft: { wall: number; clock: number } | null = null;
document.addEventListener('visibilitychange', () => {
  if (!online?.inMatch || game.status !== 'playing') {
    songLeft = null;
    return;
  }
  if (document.hidden) {
    songLeft ??= { wall: Date.now(), clock: introHoldActive ? (performance.now() - introHoldUntil) / 1000 : currentSongTime() };
    return;
  }
  void engine.wake().then(() => {
    const left = songLeft;
    if (!left || document.hidden || !online?.inMatch || game.status !== 'playing') return;
    songLeft = null;
    const clock = left.clock + (Date.now() - left.wall) / 1000;
    if (clock <= 0) return;
    if (introHoldActive) finishIntroHold();
    if (clock - currentSongTime() > 0.4) engine.seekTo(Math.min(clock, game.duration + 1));
  });
});
// The first tap on the menu starts its music, unless that tap already started something louder.
document.addEventListener('click', () => window.setTimeout(resumeMenuMusic, 60));

playBtn.addEventListener('pointerdown', () => {
  engine.unlock();
  // The countdown starts on this tap, so cut a welcome still being spoken. "Ready to start?" belongs to the
  // online versus lobby, never this tap, where it would talk over 3, 2, 1.
  if (performance.now() - menuWelcomeAt < 2000) barks.stopLine();
});
playBtn.addEventListener('click', () => void onPlay());
pauseBtn.addEventListener('click', () => {
  if (online?.inMatch) {
    online.leave();
    return;
  }
  if (game.status === 'playing' || resumeCountdownUntil > 0) pauseRun();
  else if (game.status === 'paused') resumeRun();
});
resumeBtn.addEventListener('click', () => resumeRun());
restartBtn.addEventListener('click', () => restartTrack());
pauseQuit.addEventListener('click', () => quitSong());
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
  if (game.status === 'playing' || resumeCountdownUntil > 0) pauseRun();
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
  requestAnimationFrame(() => {
    renderer.resize();
    comboCutinCanvas.resize(stage);
  });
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
  if (online?.active || localSplit?.active || battle?.active) return;
  if (tour?.overlayOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      tour.back();
    }
    return;
  }
  if (scoresPage?.isOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      scoresPage.close();
    }
    return;
  }
  if (chartsPage?.isOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      chartsPage.close();
    }
    return;
  }
  if (ownSongs?.isOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      ownSongs.back();
    }
    return;
  }
  if (backupPanel?.isOpen) {
    if (event.key === 'Escape') {
      event.preventDefault();
      backupPanel.close();
    }
    return;
  }
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  const key = event.key.toLowerCase();
  if (tutorial?.coach?.done) {
    // The finish card has its own buttons, so Space must press them instead of pausing.
    if (event.key === 'Escape') quitToMenu();
    return;
  }
  if (menuIsFront()) {
    if (event.key === 'Escape' && stageMenu?.closeSheet()) event.preventDefault();
    else if (event.key === 'Enter' && document.activeElement === document.body && !stageMenu?.sheet) playBtn.click();
    return;
  }
  if (event.key === 'Escape') {
    if (screen === 'menu' && !cosmeticsModal.hidden) {
      cosmeticsClose.click();
      return;
    }
    if (!visualsModal.hidden) {
      event.preventDefault();
      closeVisualsModal();
      return;
    }
    if (game.status === 'playing' || resumeCountdownUntil > 0) {
      event.preventDefault();
      pauseRun();
      return;
    }
    if (game.status === 'paused') {
      event.preventDefault();
      resumeRun();
      return;
    }
  }
  if (!visualsModal.hidden) return;
  if (key === 'r' && (game.status === 'playing' || game.status === 'paused')) {
    event.preventDefault();
    if (event.repeat) return;
    restartTrack();
    return;
  }
  if (key === 'v' && game.status === 'paused') {
    event.preventDefault();
    if (event.repeat) return;
    openVisualsModal();
    return;
  }
  if (key === 'q' && game.status === 'paused') {
    event.preventDefault();
    if (event.repeat) return;
    quitSong();
    return;
  }
  // In a song with swipes Space is the swipe up, and P or Esc pauses.
  if (event.key === ' ' && input.canSwipe()) {
    event.preventDefault();
    return;
  }
  if ((event.key === ' ' || key === 'p') && (game.status === 'playing' || game.status === 'paused')) {
    event.preventDefault();
    if (event.repeat) return;
    if (game.status === 'playing' || resumeCountdownUntil > 0) pauseRun();
    else resumeRun();
  }
});

stage.addEventListener(
  'touchmove',
  (event) => {
    // v15.1 P2: never trap scrolling inside the pause overlay (short viewports / landscape).
    if (isPauseOverlayTouch(event.target, !pauseLayer.hidden || game.status === 'paused')) return;
    event.preventDefault();
  },
  { passive: false },
);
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

function currentSongTime(): number {
  if (mode === 'youtube') return yt.displayTime();
  if (mode === 'soundcloud') return sc.displayTime();
  return engine.songTime();
}

function currentChartTime(): number {
  // Lead-in countdown: the song is held at 0:00, so the chart clock reads 0:00 (plus offset)
  // even if a streaming player briefly reports a moved position before it pauses.
  if (leadIn && leadIn.rewindUntil > performance.now()) {
    // The notes run back to where the song picks up, then forward with it.
    const t = 1 - (leadIn.rewindUntil - performance.now()) / (leadIn.rewindUntil - leadIn.startedAt);
    const eased = t * t * (3 - 2 * t);
    return leadIn.shownFrom + (leadIn.from - leadIn.shownFrom) * eased + offsetMs / 1000;
  }
  const held = introHoldActive || (pausedDuringIntroHold && game.status === 'paused');
  if (held && songSection) return songSection.start + offsetMs / 1000;
  if (introHoldActive) return offsetMs / 1000;
  if (pausedDuringIntroHold && game.status === 'paused') return offsetMs / 1000;
  return currentSongTime() + offsetMs / 1000;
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

const optionTabs = new CardTabs(visualsModal);
wireFold(must<HTMLButtonElement>('pause-practice-toggle'));
wireFold(must<HTMLButtonElement>('results-more'));

function openVisualsModal(): void {
  visualsModal.hidden = false;
}

function closeVisualsModal(): void {
  stopOffsetWizard();
  cancelKeybindCapture();
  visualsModal.hidden = true;
  requestAnimationFrame(() => { renderer.resize(); comboCutinCanvas.resize(stage); });
}

function applyVisualSettings(persist: boolean): void {
  visuals.offsetMs = offsetMs;
  renderer.setSettings(drawnVisuals(visuals));
  app.dataset.compact = visuals.compactPlayUi ? '1' : '0';
  app.dataset.calm = calmOn() ? '1' : '0';
  app.dataset.focus = visuals.focusMode ? '1' : '0';
  menuEq.sync();
  game.noFail = visuals.noFail;
  game.roomy = visuals.roomyTiming && !onlineHeld;
  engine.feel = visuals.feel;
  assistBadge.hidden = !visuals.noFail;
  engine.setBluetoothMute(visuals.bluetoothMute);
  engine.setHitsoundPreset(visuals.hitsoundPreset);
  engine.setMusicVolume(visuals.musicVolume);
  engine.setHitsoundVolume(visuals.hitsoundVolume);
  const effRate = effectivePracticeRate(mode, visuals.practiceRate);
  engine.setPlaybackRate(effRate);
  barks.setVolume(voicePercentToGain(visuals.voiceVolume));
  yt.setVolume(visuals.musicVolume);
  yt.setPlaybackRate(effRate);
  sc.setVolume(visuals.musicVolume);
  input.setKeybinds(visuals.keybinds);
  syncKeybindLabels();
  const colors = laneColors(visuals);
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--l0', colors[0]);
  rootStyle.setProperty('--l1', colors[1]);
  rootStyle.setProperty('--l2', colors[2]);
  rootStyle.setProperty('--l3', colors[3]);

  visCompactBtn.setAttribute('aria-checked', String(visuals.compactPlayUi));
  visScrollSlider.value = String(visuals.scrollSpeed);
  visScrollVal.textContent = scrollSpeedLabel(visuals.scrollSpeed);
  visDimSlider.value = String(visuals.laneDim);
  visDimVal.textContent = `${visuals.laneDim}%`;
  visCalmBtn.setAttribute('aria-checked', String(visuals.calmBackground));
  visEarlyLateBtn.setAttribute('aria-checked', String(visuals.earlyLate));
  visOffsetSlider.value = String(offsetMs);
  visOffsetVal.textContent = describeOffset(offsetMs);

  for (const btn of noteStyleBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.noteStyle === visuals.noteStyle));
  }
  for (const btn of lanePaletteBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.lanePalette === visuals.lanePalette));
  }
  for (const btn of beatGridBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.beatGrid === visuals.beatGrid));
  }
  for (const btn of missFeedbackBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.missFeedback === visuals.missFeedback));
  }
  for (const btn of feelBtns) btn.setAttribute('aria-checked', String(btn.dataset.feel === visuals.feel));
  for (const btn of shakeBtns) btn.setAttribute('aria-checked', String(btn.dataset.shake === visuals.shake));
  for (const el of feelAbout) el.textContent = FEELS[visuals.feel].about;
  visRoomyBtn.setAttribute('aria-checked', String(visuals.roomyTiming));
  visHapticsBtn.setAttribute('aria-checked', String(visuals.haptics));
  visSwipeNotesBtn.setAttribute('aria-checked', String(visuals.swipeNotes));
  visLaneSlideBtn.setAttribute('aria-checked', String(visuals.laneSlide));
  visTouchHoldsBtn.setAttribute('aria-checked', String(visuals.touchHolds));
  visPadSize.value = String(visuals.padSize);
  visPadSizeVal.textContent = `${visuals.padSize}%`;
  visPadRaise.value = String(visuals.padRaise);
  visPadRaiseVal.textContent = visuals.padRaise === 0 ? 'At the bottom' : `Raised ${visuals.padRaise} px`;
  rootStyle.setProperty('--pad-size', String(visuals.padSize / 100));
  rootStyle.setProperty('--pad-raise', `${visuals.padRaise}px`);
  visLiftSlider.value = String(visuals.lift);
  visLiftVal.textContent = `${visuals.lift}%`;
  for (const btn of scrollDirBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.scrollDir === visuals.scrollDirection));
  }
  visFocusBtn.setAttribute('aria-checked', String(visuals.focusMode));
  const opacityPct = Math.round(clampDancerOpacity(visuals.dancerOpacity) * 100);
  visDancerOpacitySlider.value = String(opacityPct);
  visDancerOpacityVal.textContent = opacityPct === 0 ? 'Hidden (0%)' : `${opacityPct}%`;
  visDancerOpacityHint.hidden = !visuals.focusMode;
  visBeatSnapBtn.setAttribute('aria-checked', String(visuals.beatSnap));
  visMirrorBtn.setAttribute('aria-checked', String(visuals.mirror));
  visNoFailBtn.setAttribute('aria-checked', String(visuals.noFail));
  visBtMuteBtn.setAttribute('aria-checked', String(visuals.bluetoothMute));
  for (const btn of hitsoundPresetBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.hitsoundPreset === visuals.hitsoundPreset));
  }
  visVolMusic.value = String(visuals.musicVolume);
  visVolMusicVal.textContent = `${visuals.musicVolume}%`;
  visVolHits.value = String(visuals.hitsoundVolume);
  visVolHitsVal.textContent = `${visuals.hitsoundVolume}%`;
  visVolVoice.value = String(visuals.voiceVolume);
  visVolVoiceVal.textContent = `${visuals.voiceVolume}%`;
  visRateVal.textContent = `${visuals.practiceRate}×`;
  for (const btn of visRateBtns) {
    btn.setAttribute('aria-checked', String(Number(btn.dataset.visRate) === visuals.practiceRate));
  }
  for (const btn of pauseRateBtns) {
    btn.setAttribute('aria-checked', String(Number(btn.dataset.practiceRate) === visuals.practiceRate));
  }
  visCharStingsBtn.setAttribute('aria-checked', String(visuals.characterStings));
  visShowGhostBtn.setAttribute('aria-checked', String(visuals.showGhost));
  visAutoPlayBtn.setAttribute('aria-checked', String(visuals.autoPlay));
  visNeonCrewBtn.setAttribute('aria-checked', String(visuals.neonCrew));
  crew.enabled = drawnVisuals(visuals).neonCrew;
  visLiteBtn.setAttribute('aria-checked', String(visuals.lite));
  visPipBtn.setAttribute('aria-checked', String(visuals.pip));
  pip.enabled = visuals.pip && !visuals.focusMode;
  app.dataset.look = visuals.look;
  document.documentElement.dataset.look = visuals.look; // Tour, versus and Battle live outside the app
  for (const btn of lookBtns) btn.setAttribute('aria-checked', String(btn.dataset.look === visuals.look));
  for (const btn of duoModeBtns) {
    btn.setAttribute('aria-checked', String(btn.dataset.duoMode === visuals.duoMode));
  }
  if (visuals.duoMode === 'solo') duoLinkBanner.hidden = true;
  if (visuals.duoMode === 'always') {
    const pair = activeDuoPair(characterId, duoPick);
    if (pair) renderer.ensureDuoFrameSet(pair);
  }
  autoBadge.hidden = !visuals.autoPlay;
  if (game.status === 'playing' && (!canSaveLegitProgress({ rate: visuals.practiceRate, loop: abLoop, autoPlay: visuals.autoPlay, noFail: visuals.noFail, roomy: visuals.roomyTiming }))) {
    runUsedNonLegit = true;
  }
  syncPracticeUi();
  syncGhostStatusUi();

  if (persist) save();
  requestAnimationFrame(() => { renderer.resize(); comboCutinCanvas.resize(stage); });
}

function save(): void {
  // Online versus borrows track, difficulty and assist settings; never persist the borrowed values.
  if (onlineHeld) return;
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
    compactPlayUi: visuals.compactPlayUi,
    scrollSpeed: visuals.scrollSpeed,
    laneDim: visuals.laneDim,
    calmBackground: visuals.calmBackground,
    noteStyle: visuals.noteStyle,
    lanePalette: visuals.lanePalette,
    beatGrid: visuals.beatGrid,
    missFeedback: visuals.missFeedback,
    earlyLate: visuals.earlyLate,
    lift: visuals.lift,
    scrollDirection: visuals.scrollDirection,
    mirror: visuals.mirror,
    noFail: visuals.noFail,
    focusMode: visuals.focusMode,
    beatSnap: visuals.beatSnap,
    bluetoothMute: visuals.bluetoothMute,
    hitsoundPreset: visuals.hitsoundPreset,
    musicVolume: visuals.musicVolume,
    hitsoundVolume: visuals.hitsoundVolume,
    voiceVolume: visuals.voiceVolume,
    keybinds: visuals.keybinds,
    characterStings: visuals.characterStings,
    showGhost: visuals.showGhost,
    autoPlay: visuals.autoPlay,
    practiceRate: visuals.practiceRate,
    duoMode: visuals.duoMode,
    dancerOpacity: clampDancerOpacity(visuals.dancerOpacity),
    neonCrew: visuals.neonCrew,
    lite: visuals.lite,
    pip: visuals.pip,
    look: visuals.look,
    feel: visuals.feel,
    shake: visuals.shake,
    roomyTiming: visuals.roomyTiming,
    haptics: visuals.haptics,
    laneSlide: visuals.laneSlide,
    swipeNotes: visuals.swipeNotes,
    touchHolds: visuals.touchHolds,
    padSize: visuals.padSize,
    padRaise: visuals.padRaise,
  };
  try {
    localStorage.setItem('fourbeat-prefs-v1', JSON.stringify(prefs));
  } catch {
    /* private mode */
  }
}

function setScreen(next: Screen): void {
  if (screen === 'menu' && next === 'play') stageMenu?.leave(performance.now(), tour?.active);
  if (screen === 'results' && next === 'menu') {
    stopResultsVictoryLoop(true);
  } else if (screen === 'results' && next === 'play') {
    stopResultsVictoryLoop(false);
  }
  // Leaving Results cuts off its spoken lines so they never run into the next countdown.
  if (screen === 'results' && next !== 'results') {
    barks.stopLine();
    unlockReveal.stop();
  }
  screen = next;
  app.dataset.screen = next;
  if (next === 'menu') stageMenu?.enter();
  startLoop();
  syncMenuTicker();
  requestAnimationFrame(() => { renderer.resize(); comboCutinCanvas.resize(stage); });
  if (next === 'menu') {
    engine.setPreviewLevel(1); // already playing when coming from the results
    resumeMenuMusic();
  }
}

function setMode(next: Mode): void {
  if (next !== 'synth') stopTrackPreview();
  mode = next;
  notifyBpmSuggestSongChanged();
  app.dataset.mode = next;
  modeSynth.setAttribute('aria-pressed', String(next === 'synth'));
  modeYt.setAttribute('aria-pressed', String(next === 'youtube'));
  modeSc.setAttribute('aria-pressed', String(next === 'soundcloud'));
  updatePlayLabel();
  syncMenuTicker();
  syncPracticeUi();
  save();
  if (next === 'youtube') {
    ytCard.hidden = false;
    const target = currentTarget();
    if (!target) return;
    requestAnimationFrame(() => {
      void yt.ensure(target).catch(() => {
        /* banner already explains how to recover */
      });
    });
  } else if (next === 'soundcloud') {
    const scTarget = currentScTarget();
    if (scTarget) {
      scCard.hidden = false;
      requestAnimationFrame(() => {
        const input = scUrl.value.trim();
        void sc.ensure(scTarget).then(() => { scLoaded = { input, target: scTarget }; }).catch(() => {
          /* banner already explains how to recover */
        });
      });
    }
  }
}

function selectTrack(id: TrackId): void {
  trackId = id;
  // Loaded even before the first tap: if Play is that tap, the notes must not start ahead of the audio.
  engine.preloadFile(resolveAsset(trackMeta(id).audioSrc));
  fetchVocalChart(id);
  for (const track of TRACK_LIST) {
    must<HTMLButtonElement>(`track-${track}`).setAttribute('aria-pressed', String(track === id));
  }
  updatePlayLabel();
  syncMenuTicker();
  save();
}

function setDifficulty(next: Difficulty): void {
  difficulty = next;
  app.dataset.diff = next;
  for (const name of DIFFICULTIES) {
    must<HTMLButtonElement>(`diff-${name}`).setAttribute('aria-checked', String(name === next));
  }
  diffBlurb.textContent = DIFF_COPY[next];
  syncMenuTicker();
  save();
}

function setTick(on: boolean): void {
  tickOn = on;
  engine.tickEnabled = on;
  tickBtn.setAttribute('aria-checked', String(on));
  save();
}

function setVoice(on: boolean): void {
  voiceOn = on;
  barks.enabled = on;
  if (!on) barks.stop();
  voiceBtn.setAttribute('aria-checked', String(on));
  save();
}

/** Drop a chosen duo once the equipped character is no longer one of its members. */
function dropDuoPickOutsideCharacter(id: CharacterId): void {
  if (duoPick && !duoPickForCharacter(id, duoPick)) {
    duoPick = null;
    clearDuoPick();
  }
}

function selectCharacter(id: CharacterId, silent = true): void {
  characterId = id;
  dropDuoPickOutsideCharacter(id);
  app.dataset.character = id;
  renderer.menuWash = MENU_COLORS[id][1];
  charCurrent.textContent = characterMeta(id).name;
  for (const item of CHARACTER_LIST) {
    const card = must<HTMLButtonElement>(`char-${item}`);
    card.setAttribute('aria-checked', String(item === id));
    const badge = card.querySelector('.char-badge');
    if (badge) badge.textContent = item === id ? 'EQUIPPED' : 'READY';
  }
  paintIdolSpotlight(id);
  renderer.setDuoPick(duoPick);
  renderDuoPicker();
  renderer.setPartnerOutfit(duoPartnerOutfit(id));
  renderer.setOutfit(equippedOutfitFor(cosmetics, id));
  renderer.setCharacter(id);
  renderer.showVenue();
  if (songAssetsWanted) {
    scheduleCutinStripPreload(id, equippedOutfitFor(cosmetics, id));
    warmCutinFallbackPortrait(id);
  }
  preloadSessionBeforePlay();
  save();
  if (!silent) barks.play(characterHypeVocal(id));
}

/** Non-default if any other member of the playing pair wears an alternate outfit. */
function duoPartnerOutfit(lead: CharacterId): OutfitId {
  const others = DUO_PAIRS[activeDuoPair(lead, duoPick)].members.filter((id) => id !== lead);
  return others.map((id) => equippedOutfitFor(cosmetics, id)).find((o) => o !== 'default') ?? 'default';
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
  must<HTMLElement>('idol-quote').textContent = profile.quote ? '“' + profile.quote + '”' : '';
  must<HTMLElement>('idol-food').textContent = profile.food;
  must<HTMLElement>('idol-blood').textContent = profile.blood;
  must<HTMLElement>('idol-likes').textContent = profile.likes;
  must<HTMLElement>('idol-dislikes').textContent = profile.dislikes;
  must<HTMLElement>('idol-crew').textContent = profile.crew;
  must<HTMLElement>('idol-summary').textContent = profile.summary;
  renderOutfitSwitcher(id);
  renderCharacterStoryBeats(id);
  syncMenuTicker();
}

function updatePlayLabel(): void {
  const label = document.getElementById('play-label');
  (label ?? playBtn).textContent = mode === 'synth' ? `Play ${trackMeta(trackId).title}` : mode === 'soundcloud' ? 'Play with SoundCloud' : 'Play with YouTube';
}

function highlightPresets(value: number): void {
  for (const preset of presets) preset.setAttribute('aria-pressed', String(Number(preset.dataset.bpm) === value));
}

function applyBpm(next: number, rebuild: boolean, persistVideoMeta = true): boolean {
  if (!Number.isFinite(next)) return false;
  bpm = Math.round(Math.min(220, Math.max(60, next)));
  bpmSlider.value = String(bpm);
  bpmReadout.textContent = String(bpm);
  bpmSliderValue.textContent = String(bpm);
  highlightPresets(bpm);
  if (persistVideoMeta && mode === 'youtube' && yt.videoId) {
    ytVideoMeta = upsertYtVideoMeta(ytVideoMeta, yt.videoId, { bpm, offsetMs, title: yt.title });
    saveYtVideoMeta(ytVideoMeta);
  } else if (persistVideoMeta && mode === 'soundcloud' && sc.trackKey) {
    scMeta = upsertScTrackMeta(scMeta, sc.trackKey, { bpm, offsetMs, title: sc.title });
    saveScTrackMeta(scMeta);
  }
  save();
  if (rebuild && (mode === 'youtube' || mode === 'soundcloud') && (game.status === 'playing' || game.status === 'paused')) {
    const paused = game.status === 'paused';
    rebuildChart();
    if (paused) game.status = 'paused';
    toast(`Chart rebuilt at ${bpm} BPM — score reset`);
    return true;
  }
  return false;
}

function applyOffset(next: number, persistVideoMeta = true): void {
  if (!Number.isFinite(next)) return;
  offsetMs = clampOffsetMs(next);
  visuals.offsetMs = offsetMs;
  const label = describeOffset(offsetMs);
  offsetSlider.value = String(offsetMs);
  offsetReadout.textContent = label;
  visOffsetSlider.value = String(offsetMs);
  visOffsetVal.textContent = label;
  if (persistVideoMeta && mode === 'youtube' && yt.videoId) {
    ytVideoMeta = upsertYtVideoMeta(ytVideoMeta, yt.videoId, { bpm, offsetMs, title: yt.title });
    saveYtVideoMeta(ytVideoMeta);
  } else if (persistVideoMeta && mode === 'soundcloud' && sc.trackKey) {
    scMeta = upsertScTrackMeta(scMeta, sc.trackKey, { bpm, offsetMs, title: sc.title });
    saveScTrackMeta(scMeta);
  }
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
  if (detectExternalSource(ytUrl.value) === 'soundcloud') {
    scUrl.value = ytUrl.value.trim();
    setMode('soundcloud');
    await loadSoundCloudFromInput();
    return;
  }
  const target = currentTarget();
  if (!target) {
    toast('Paste a YouTube or YouTube Music video or playlist link.');
    return;
  }
  ytSkipGuard.reset();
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
  if (online?.active || localSplit?.active || battle?.active || tutorial || tour?.active || timingSetup.open) return;
  if (!timingSetupSeen()) {
    stopTrackPreview(); // the menu's song would drown the beat to tap on
    timingSetup.ask(() => void onPlay());
    return;
  }
  if (mode !== 'synth') stopTrackPreview();
  engine.resume();
  barks.unlock();
  // Start call-outs are scheduled on the song's beat grid by updateStartCallouts() once the run is playing.
  resumeCountdownUntil = 0;
  if (mode === 'synth') {
    startSynth(true);
    return;
  }
  if (mode === 'soundcloud') {
    await startSoundCloud();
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
  // Never start the previous song because the player ignored or has not finished the new cue.
  if (ytStarting) return;
  ytStarting = true;
  const readyToPlay = await yt.readyToPlay();
  ytStarting = false;
  if (mode !== 'youtube' || game.status === 'playing') return;
  if (!readyToPlay) {
    toast('Still loading that video. Press Play again in a moment.');
    return;
  }
  waitingForId = !yt.videoId;
  chartVideoId = '';
  shownAt = -1;
  roundStartedAt = performance.now();
  ghostSamples = [];
  lastGhostSampleSec = -1;
  runUsedNonLegit = !canSaveLegitProgress({ rate: visuals.practiceRate, loop: abLoop, autoPlay: visuals.autoPlay, noFail: visuals.noFail, roomy: visuals.roomyTiming });
  renderer.resetRun();
  swipeChain = 0;
  syncTracker.reset();
  syncBadge.hidden = true;
  results.hidden = true;
  pauseLayer.hidden = true;
  visualsModal.hidden = true;
  pauseBtn.textContent = '❚❚ Pause';
  setScreen('play');
  if (yt.displayTime() > 0.4) yt.seekZero();
  yt.play();
  window.setTimeout(() => {
    if (mode === 'youtube' && game.status === 'playing' && !introHoldActive && !yt.isPlaying()) yt.play();
  }, 450);
  if (yt.videoId) beginChart(yt.videoId);
  beginIntroHold();
  blurFocus();
}

function resolveAsset(src: string): string {
  const base = import.meta.env.BASE_URL || './';
  return new URL(src, new URL(base, window.location.href)).href;
}

function fetchVocalChart(id: TrackId): void {
  const meta = trackMeta(id);
  if (!meta.chartSrc || vocalChartCache.has(id)) return;
  void fetch(resolveAsset(meta.chartSrc))
    .then((r) => (r.ok ? (r.json() as Promise<VocalChartFileRaw>) : null))
    .then((data) => {
      if (data && data.difficulties) vocalChartCache.set(id, data);
    })
    .catch(() => {});
}

/** The first tap or key press starts the song-sized downloads. */
function wantSongAssets(): void {
  if (songAssetsWanted) return;
  songAssetsWanted = true;
  renderer.armAssets();
  preloadSessionBeforePlay();
}

/** Decode only the selected song. The rest load when picked, to keep memory and data low. */
function preloadSelectedTrack(): void {
  engine.preloadFile(resolveAsset(trackMeta(trackId).audioSrc));
}

/** Swipes, slams and glides. Lessons and Battle, which has its own moves, keep plain notes. */
function withSwipes(notes: Note[], songBpm: number, seed: string, firstBeat = 0, mirror = visuals.mirror): Note[] {
  // Online, everyone in the match plays the same chart, so the match settles it.
  if (!(online?.active ? online.moves : visuals.swipeNotes) || tutorial || battle?.active) return notes;
  if (mode === 'synth' && hasMoveCues(trackId) && moveTrial?.style !== 'now') return placeMoves(notes, { id: trackId, bpm: songBpm, firstBeat, mirror }, difficulty);
  return placeGlides(placeSwipes(notes, songBpm, difficulty, seed, firstBeat), songBpm, difficulty);
}

/** 0 to 1 over the two beats before the next Slam, for the song to dull under it. */
function slamWindUp(chartTime: number): number {
  return game.status !== 'playing' || introHoldActive ? 0 : windUpTo(game.notes, game.bpm, chartTime);
}

/** Swipes hit in a row, which raises the pitch of each one. */
let swipeChain = 0;

/** `countIn` starts over the music that is playing, with the song landing on GO. */
function startSynth(countIn = false): void {
  clearFlow();
  resetStartCallouts();
  const track = buildTrack(trackId);
  fetchVocalChart(trackId);
  const cachedVocal = vocalChartCache.get(trackId);
  const mine = ownSongs?.get(trackId);
  // The editor's test plays what the editor shows, also when Fourbeat made it.
  const drawn = mine?.charts?.[difficulty] ?? (mine && chartTest ? madeChart(mine, difficulty) : undefined);
  const rawNotes = mine && drawn?.length
    ? drawnNotes(drawn, mine, mine.duration)
    : cachedVocal
    ? parseVocalChartNotes(cachedVocal, difficulty)
    : builtInNotes(track, difficulty) ?? chartFromAccents(track.accents, difficulty, `synth:${track.id}`, track.bpm, paceFrom(track));
  const section = songSection;
  const mirrored = applyMirrorToNotes(rawNotes.length > 0 ? rawNotes : chartFromAccents(track.accents, difficulty, `synth:${track.id}`, track.bpm, paceFrom(track)), visuals.mirror);
  // A section gets a moment of music before its first note, and none in its fade-out. It is cut before the moves go in, so none is cut in half.
  const cut = section ? mirrored.filter((note) => (note.glide?.from ?? note.time) >= (section.start > 0 ? section.start + 1.4 : 0) && (note.glide?.to ?? note.time) <= section.end - 0.8) : mirrored;
  // Notes drawn by hand stay as they were drawn. With Swipe Notes off their moves become taps, except in the editor's test.
  let notes = mine && drawn?.length ? (visuals.swipeNotes || chartTest ? cut : cut.map(({ flick: _flick, glide: _glide, ...note }) => note)) : withSwipes(cut, track.bpm, `synth:${track.id}`, track.firstBeatOffset);
  if (section) notes = fitHolds(notes, section.end - 0.4);
  roundStartedAt = performance.now();
  resumeCountdownUntil = 0;
  shownAt = -1;
  chartVideoId = '';
  ghostSamples = [];
  lastGhostSampleSec = -1;
  comboCheerTracker.reset();
  hideComboCheer();
  visualFeedback.reset();
  crew.nextSong();
  peakVocalPlayedThisRun = false;
  runReachedPeak = false;
  runTriggeredDuoLinkUp = false;
  runTriggeredDuoPairs = [];
  scheduleCutinStripPreload(characterId, equippedOutfitFor(cosmetics, characterId));
  runUsedNonLegit = chartTest !== null || !canSaveLegitProgress({ rate: visuals.practiceRate, loop: abLoop, autoPlay: visuals.autoPlay, noFail: visuals.noFail, roomy: visuals.roomyTiming });
  renderer.resetRun();
  syncTracker.reset();
  syncBadge.hidden = true;
  engine.setPlaybackRate(effectivePracticeRate('synth', visuals.practiceRate));
  if (!countIn) engine.playFile(resolveAsset(track.audioSrc), section?.start ?? 0);
  game.load(forPlayer(notes, mine?.charts?.[difficulty]?.length ? 'drawn' : mine ? 'made' : 'song'), { bpm: track.bpm, duration: section?.end ?? track.duration, difficulty, mode: 'synth' });
  if (countIn) beginCountIn();
  else beginIntroHold();
  pauseLayer.hidden = true;
  visualsModal.hidden = true;
  results.hidden = true;
  pauseBtn.textContent = '❚❚ Pause';
  setScreen('play');
  blurFocus();
}

function beginChart(videoId: string): void {
  resetStartCallouts();
  const reported = yt.duration();
  const duration = clampDuration(reported || 120);
  builtDuration = reported || 0;
  const notes = withSwipes(applyMirrorToNotes(generateYoutubeChart(videoId, bpm, difficulty, duration), visuals.mirror), bpm, videoId);
  chartVideoId = videoId;
  playedVideoId = videoId;
  playedIndex = yt.playlistIndex();
  queuedId = '';
  waitingForId = false;
  shownAt = -1;
  roundStartedAt = performance.now();
  ghostSamples = [];
  lastGhostSampleSec = -1;
  runTriggeredDuoLinkUp = false;
  runTriggeredDuoPairs = [];
  runUsedNonLegit = !canSaveLegitProgress({ rate: visuals.practiceRate, loop: abLoop, autoPlay: visuals.autoPlay, noFail: visuals.noFail, roomy: visuals.roomyTiming });
  yt.setPlaybackRate(visuals.practiceRate);
  game.load(forPlayer(notes, 'made'), { bpm, duration, difficulty, mode: 'youtube' });
}

function beginSoundCloudChart(trackKey: string, durationSec: number): void {
  resetStartCallouts();
  const duration = clampDuration(durationSec || 120);
  const notes = withSwipes(applyMirrorToNotes(generateYoutubeChart(trackKey, bpm, difficulty, duration), visuals.mirror), bpm, trackKey);
  chartVideoId = trackKey;
  playedVideoId = trackKey;
  playedIndex = sc.index;
  shownAt = -1;
  roundStartedAt = performance.now();
  ghostSamples = [];
  lastGhostSampleSec = -1;
  comboCheerTracker.reset();
  hideComboCheer();
  visualFeedback.reset();
  crew.nextSong();
  peakVocalPlayedThisRun = false;
  runReachedPeak = false;
  runTriggeredDuoLinkUp = false;
  runTriggeredDuoPairs = [];
  runUsedNonLegit = !canSaveLegitProgress({ rate: effectivePracticeRate('soundcloud', visuals.practiceRate), loop: abLoop, autoPlay: visuals.autoPlay, noFail: visuals.noFail, roomy: visuals.roomyTiming });
  game.load(forPlayer(notes, 'made'), { bpm, duration, difficulty, mode: 'soundcloud' });
}

function rebuildChart(): void {
  if (!chartVideoId) return;
  const time = currentChartTime();
  if (mode === 'soundcloud') {
    beginSoundCloudChart(chartVideoId, sc.duration() || game.duration || 120);
  } else {
    beginChart(chartVideoId);
  }
  game.seek(time);
}

function maybeUpgradeDuration(): void {
  if (mode !== 'youtube' || game.status !== 'playing') return;
  const reported = yt.duration();
  if (reported < 1 || Math.abs(reported - builtDuration) < 1.5) return;
  if (judgedCount(game.score) > 0) return;
  rebuildChart();
}

function updatePauseCard(): void {
  const title = mode === 'synth' ? trackMeta(trackId).title : mode === 'soundcloud' ? sc.title || 'SoundCloud track' : yt.title || 'YouTube track';
  const activeBpm = Math.round(mode === 'synth' ? game.bpm : bpm);
  const diffLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
  const dancerName = characterMeta(characterId).name;
  pauseTitle.textContent = tutorial ? 'Tutorial' : title;
  pauseMeta.textContent = `${diffLabel} · ${activeBpm} BPM · ${dancerName}`;

  const total = judgedCount(game.score);
  const accStr = total > 0 ? `${accuracyOf(game.score).toFixed(1)}%` : '—';
  pauseStats.textContent = `${game.score.combo}× COMBO · ${accStr}`;

  const from = songSection?.start ?? 0;
  const elapsed = Math.max(0, currentSongTime() - from);
  const dur = Math.max(1, (game.duration || (mode === 'synth' ? trackMeta(trackId).duration : 120)) - from);
  const frac = Math.max(0, Math.min(1, elapsed / dur));
  pauseProgressFill.style.transform = `scaleX(${frac.toFixed(4)})`;
  pauseElapsed.textContent = formatTimeMMSS(elapsed);
  pauseTotal.textContent = formatTimeMMSS(dur);
}

function pauseRun(): void {
  if (online?.inMatch) return;
  if (game.status !== 'playing' && resumeCountdownUntil <= 0) return;
  if (tutorial?.coach?.done) return;
  // Paused again while still counting back in: keep the original place.
  const at = leadIn ? leadIn.until : currentSongTime();
  clearFlow();
  resumeCountdownUntil = 0;
  barks.cancelCallouts();
  stopReadyLineIfPlaying();
  // Calls already scheduled for later in the intro must not pop in after the resume countdown.
  startCalloutsSuppressed = true;
  if (introHoldActive) {
    introHoldActive = false;
    pausedDuringIntroHold = true;
    pausedDuringReadyHold = introReadyActive;
    introReadyActive = false;
    engine.endBed(0);
    holdMediaAtStart();
  }
  const canRewind = mode === 'synth' && !tutorial && !pausedDuringIntroHold;
  game.status = 'paused';
  if (canRewind) {
    pausedAt = at;
    if (!engine.muffle(at, pauseLoop(songGrid(), at, songSection?.start ?? 0))) {
      engine.hold(at);
      engine.pause();
    }
  } else if (mode === 'synth') engine.pause();
  else if (mode === 'soundcloud') sc.pause();
  else yt.pause();
  tour?.checkpoint();
  updatePauseCard();
  pauseLayer.hidden = false;
  pauseBtn.textContent = '▶ Resume';
  countEl.textContent = '';
}

function resumeRun(): void {
  if (game.status !== 'paused' || resumeCountdownUntil > 0) return;
  visualsModal.hidden = true;
  pauseLayer.hidden = true;
  pauseBtn.textContent = '❚❚ Pause';
  // Unpausing during play speaks "Ready to start?" instead of 3, 2, 1, GO.
  // Unpausing a pause that happened during the opening lead-in is still the beginning of the track, so it keeps 3, 2, 1.
  barks.cancelCallouts();
  if (pausedAt !== null) {
    void rewindAndResume();
    return;
  }
  resumeCountdownStartedAt = performance.now();
  if (!(pausedDuringIntroHold && !pausedDuringReadyHold) && playReadyLine()) {
    resumeReadyActive = true;
    resumeCountdownUntil = resumeCountdownStartedAt + READY_LINE_HOLD_MS;
  } else {
    // 3-2-1-GO resume countdown over the frozen highway. Steps are 800 ms apart so each
    // ~0.76 s call finishes before the next one starts (the old 400 ms steps cut every call off).
    resumeReadyActive = false;
    resumeCountdownUntil = resumeCountdownStartedAt + resumeCountdownTotalMs();
    for (const call of planResumeCallouts()) {
      barks.scheduleCallout(countdownVocal(call.step), call.playMs / 1000);
    }
  }
  paintCountdown();
  blurFocus();
}

function finishResumeCountdown(): void {
  resumeCountdownUntil = 0;
  resumeReadyActive = false;
  readyLinePlaying = false;
  if (game.status !== 'paused') return;
  game.status = 'playing';
  game.easeHolds(currentChartTime());
  if (pausedDuringIntroHold) {
    // Paused during the lead-in: the resume countdown has now finished, so start the song from 0:00.
    pausedDuringIntroHold = false;
    releaseMediaFromStart();
  } else {
    engine.resume();
    if (mode === 'synth') engine.resumePlayback();
    else if (mode === 'soundcloud') sc.play();
    else yt.play();
  }
  pauseBtn.textContent = '❚❚ Pause';
  countEl.textContent = '';
}

/**
 * One-tap clean Restart Track: seeks audio to 0:00 and resets chart cursor,
 * score, combo, sparks, and dancer state without re-initializing YouTube iframe
 * or forcing playlist import Load.
 */
function restartTrack(): void {
  if (online?.active || localSplit?.active || battle?.active || tour?.active) return;
  if (game.status !== 'playing' && game.status !== 'paused') return;
  if (tutorial?.coach) {
    beginTutorialRun();
    return;
  }
  clearFlow();
  engine.fadeOutFile(0.3);
  // Still the beginning of the track while the opening lead-in (or its pause) holds the song at 0:00.
  const atBeginning =
    (introHoldActive && !introReadyActive) || (pausedDuringIntroHold && !pausedDuringReadyHold);
  resumeCountdownUntil = 0;
  resumeReadyActive = false;
  barks.cancelCallouts();
  stopReadyLineIfPlaying();
  resetStartCallouts();
  pauseLayer.hidden = true;
  visualsModal.hidden = true;
  results.hidden = true;
  shownAt = -1;
  roundStartedAt = performance.now();
  renderer.resetRun();
  syncTracker.reset();
  syncBadge.hidden = true;
  judgeEl.className = 'judge';
  judgeEl.textContent = '';
  timingTag.className = '';
  timingTag.textContent = '';
  comboCheerTracker.reset();
  hideComboCheer();
  visualFeedback.reset();
  crew.nextSong();
  peakVocalPlayedThisRun = false;
  runReachedPeak = false;
  runTriggeredDuoLinkUp = false;
  runTriggeredDuoPairs = [];
  floatCombo.textContent = '';
  floatCombo.className = '';
  countEl.textContent = '';
  pauseBtn.textContent = '❚❚ Pause';

  if (mode === 'synth') {
    const track = trackMeta(trackId);
    engine.resume();
    engine.playFile(resolveAsset(track.audioSrc));
    if (game.notes.length > 0) game.reset();
    else startSynth();
    beginIntroHold(!atBeginning);
  } else if (mode === 'soundcloud') {
    engine.resume();
    sc.seekZero();
    sc.play();
    if (game.notes.length > 0) game.reset();
    else if (sc.trackKey) beginSoundCloudChart(sc.trackKey, sc.duration() || 120);
    beginIntroHold(!atBeginning);
  } else {
    engine.resume();
    yt.unlatch();
    yt.seekZero();
    yt.play();
    if (game.notes.length > 0) game.reset();
    else if (chartVideoId || playedVideoId) beginChart(chartVideoId || playedVideoId);
    else waitingForId = true;
    beginIntroHold(!atBeginning);
  }
  setScreen('play');
  paintHud();
  blurFocus();
}

/** Quit from the pause screen. In a tour that means leaving the song, not the tour. */
function quitSong(): void {
  if (tour?.inSong) tour.leaveSong();
  else if (moveTrial) leaveMoveTrial(null);
  else quitToMenu();
}

function quitToMenu(): void {
  if (tutorial) {
    // Hand back the player's song, difficulty and assists; restore() then runs the normal quit below.
    tutorial = null;
    tutorialPanel.close();
    delete app.dataset.tutorial;
    onlineHost.restore();
    return;
  }
  clearFlow();
  introHoldActive = false;
  resumeCountdownUntil = 0;
  resumeReadyActive = false;
  introReadyActive = false;
  barks.cancelCallouts();
  stopReadyLineIfPlaying();
  resetStartCallouts();
  if (screen === 'results' && mode === 'synth' && previewingTrack && previewingTrack !== trackId) selectTrack(previewingTrack);
  engine.fadeOutFile(0.6);
  game.status = 'idle';
  game.notes = [];
  chartVideoId = '';
  waitingForId = false;
  arm = null;
  comboCheerTracker.reset();
  hideComboCheer();
  visualFeedback.reset();
  if (mode === 'synth') engine.stop();
  else if (mode === 'soundcloud') sc.pause();
  else yt.pause();
  pauseLayer.hidden = true;
  visualsModal.hidden = true;
  results.hidden = true;
  pauseBtn.textContent = '❚❚ Pause';
  syncDrawer.classList.remove('open');
  syncToggle.setAttribute('aria-expanded', 'false');
  syncHome.appendChild(syncControls);
  countEl.textContent = '';
  judgeEl.className = 'judge';
  timingTag.className = '';
  timingTag.textContent = '';
  floatCombo.textContent = '';
  setScreen('menu');
  paintHud();
  if (guestChart) {
    const { back } = guestChart;
    guestChart = null;
    stopTrackPreview();
    selectTrack(back.track);
    setDifficulty(back.level);
    ownSongs?.host(null);
    chartsPage?.open(true);
  }
  if (chartTest) {
    const back = chartTest;
    chartTest = null;
    songSection = null;
    stopTrackPreview();
    ownSongs?.edit(back.id, difficulty, back.from);
  }
}

function retry(): void {
  results.hidden = true;
  resumeCountdownUntil = 0;
  shownAt = -1;
  if (mode === 'synth') {
    startSynth(!chartTest); // a test starts partway in, where there is nothing to count over
    return;
  }
  if (mode === 'soundcloud') {
    void startSoundCloud();
    return;
  }
  engine.resume();
  yt.unlatch();
  if (yt.isPlaylist) yt.playAt(playedIndex);
  yt.seekZero();
  yt.play();
  renderer.resetRun();
  syncTracker.reset();
  syncBadge.hidden = true;
  if (playedVideoId) beginChart(playedVideoId);
  else waitingForId = true;
  beginIntroHold();
  setScreen('play');
}

function skip(direction: 1 | -1): void {
  if (!yt.isPlaylist) return;
  arm = game.status === 'playing' || game.status === 'paused' ? 'restart' : null;
  if (direction > 0) yt.next();
  else yt.previous();
}

function nextFromResults(): void {
  if (mode === 'synth') {
    selectTrack(nextSong());
    startSynth(true);
    return;
  }
  if (mode === 'soundcloud') {
    if (!sc.isPlaylist) return;
    results.hidden = true;
    sc.next();
    sc.play();
    beginIntroHold();
    renderer.resetRun();
  syncTracker.reset();
  syncBadge.hidden = true;
    setScreen('play');
    return;
  }
  if (!yt.isPlaylist) return;
  if (queuedId && queuedId === yt.videoId) {
    const id = queuedId;
    queuedId = '';
    results.hidden = true;
    yt.unlatch();
    yt.play();
    renderer.resetRun();
  syncTracker.reset();
  syncBadge.hidden = true;
    beginChart(id);
    beginIntroHold();
    setScreen('play');
    return;
  }
  queuedId = '';
  arm = 'begin';
  yt.unlatch();
  yt.next();
}

function showResults(): void {
  clearFlow();
  introHoldActive = false;
  resumeCountdownUntil = 0;
  const total = judgedCount(game.score);
  const accuracy = accuracyOf(game.score);
  const letter = total > 0 ? letterGrade(accuracy) : null;
  gradeEl.textContent = letter ?? '—';
  gradeEl.dataset.grade = letter ?? 'D';
  gradeLabelEl.textContent = letter ? gradeLabel(letter) : 'No notes judged';
  resultsTitle.textContent = mode === 'synth' ? trackMeta(trackId).title : mode === 'soundcloud' ? sc.title || 'SoundCloud track' : yt.title || 'YouTube track';
  resultsScore.textContent = game.score.score.toLocaleString('en-US');
  resultsAcc.textContent = total > 0 ? `${accuracy.toFixed(1)}%` : '—';
  resultsCombo.textContent = String(game.score.maxCombo);
  const holds = (game.score.held ?? 0) + (game.score.dropped ?? 0);
  resultsDetail.textContent = `Perfect ${game.score.perfect} · Great ${game.score.great} · Good ${game.score.good} · Miss ${game.score.miss}${game.score.stray ? ` · Stray ${game.score.stray}` : ''}${holds ? ` · Holds ${game.score.held ?? 0}/${holds}` : ''}`;
  renderer.releaseDuoFrames();
  const legit = !runUsedNonLegit && canSaveLegitProgress({ rate: visuals.practiceRate, loop: abLoop, autoPlay: visuals.autoPlay, noFail: visuals.noFail, roomy: visuals.roomyTiming });
  const clearForVictory = total > 0 ? liveClearStatus(game.score) : null;
  const quip = resultsVictoryQuip(characterId, letter, clearForVictory);
  resultsVictoryQuipEl.textContent = quip.text;
  startResultsVictoryLoop(characterId, equippedOutfitFor(cosmetics, characterId));
  const peakLine = shouldFireResultsPeakVocal({
    legit,
    grade: letter,
    clear: clearForVictory,
    focusMode: visuals.focusMode,
    voicesVolume: visuals.voiceVolume / 100,
    muted: !barks.enabled,
  })
    ? characterPeakVocal(characterId)
    : null;
  // Grade callout for the selected (lead) dancer. It queues after the peak vocal so the two never
  // overlap. A take is only dealt when it can be heard, so muted runs do not use up the rotation.
  const voicesAudible = barks.enabled && visuals.voiceVolume > 0 && !visuals.focusMode;
  const gradeLine = letter && voicesAudible ? gradeCallouts.next(characterId, letter) : null;
  barks.playSequence([peakLine, gradeLine]);
  if (!legit) {
    const reasons: string[] = [];
    if (chartTest) reasons.push('Chart test');
    if (visuals.autoPlay) reasons.push('Auto-Play Showcase');
    if (visuals.noFail) reasons.push('No-Fail / Assist');
    if (visuals.roomyTiming) reasons.push('Roomier Timing');
    if (isPracticeActive(visuals.practiceRate, abLoop)) reasons.push('Practice Mode');
    resultsModeNote.textContent = `${reasons.join(' + ') || 'Practice'} run — PB, Streak & Unlocks unchanged.`;
    resultsModeNote.hidden = false;
  } else {
    resultsModeNote.hidden = true;
  }
  renderResultsHeatmap();
  // Safari does not show what was drawn while the card was hidden until the canvas is drawn on again.
  requestAnimationFrame(renderResultsHeatmap);
  const activeTrackKey = mode === 'synth' ? trackId : (chartVideoId || playedVideoId || 'youtube');
  if (total > 0 && letter) {
    lastRunGhost = {
      v: 1,
      trackKey: activeTrackKey,
      trackTitle: resultsTitle.textContent || activeTrackKey,
      difficulty,
      characterId,
      score: game.score.score,
      accuracy: Math.round(accuracy * 10) / 10,
      grade: letter,
      maxCombo: game.score.maxCombo,
      samples: ghostSamples.slice(0, 240),
      chart: mode === 'synth' && !isOwnId(trackId) ? CHART_VERSION : undefined,
      createdAt: localDateKey(),
    };
  } else {
    lastRunGhost = null;
  }
  ghostCopyBtn.disabled = !lastRunGhost;
  if (legit && total > 0 && letter) {
    const clear = liveClearStatus(game.score);
    if (mode === 'synth') {
      const { next, improved } = recordPersonalBest(personalBests, trackId, difficulty, {
        score: game.score.score,
        accuracy,
        grade: letter,
        clear,
        chart: isOwnId(trackId) ? undefined : CHART_VERSION,
      });
      if (improved) {
        personalBests = next;
        savePersonalBests(personalBests);
        renderPbBadges();
      }
    }
    if (lastRunGhost) {
      const { next: nextGhosts, improved: ghostImproved } = recordGhostReplay(ghostStore, lastRunGhost);
      if (ghostImproved) {
        ghostStore = nextGhosts;
        saveGhostStore(ghostStore);
      }
    }
    dailyStreak = recordLegitRunInStreak(dailyStreak, {
      dateKey: localDateKey(),
      trackId: mode === 'synth' && !isOwnId(trackId) ? trackId : undefined,
      maxCombo: game.score.maxCombo,
      clear,
    });
    saveDailyStreak(dailyStreak);
    const storyRes = recordLegitRunForStory(storyProgress, {
      character: characterId,
      trackId: mode === 'synth' && !isOwnId(trackId) ? trackId : null,
      maxCombo: game.score.maxCombo,
      accuracy,
      grade: letter,
      reachedPeak: runReachedPeak,
      triggeredDuoLinkUp: runTriggeredDuoLinkUp,
      triggeredDuoPairs: runTriggeredDuoPairs,
    });
    storyProgress = storyRes.next;
    saveStoryProgress(storyProgress);
    renderCharacterStoryBeats(characterId);
    const { next: nextCos, newlyUnlocked } = evaluateCosmeticUnlocks(cosmetics, dailyStreak, storyProgress);
    if (newlyUnlocked.length > 0) {
      cosmetics = nextCos;
      saveCosmetics(cosmetics);
      unlockReveal.show(COSMETIC_CATALOG.filter((item) => newlyUnlocked.includes(item.id)));
    }
    renderStreakAndCosmeticsUi();
  }
  // Only a whole run of one of the game's own songs: not a section of one, and not the player's own file.
  const ranked = legit && total > 0 && mode === 'synth' && !songSection && !isOwnId(trackId);
  scoreLine?.show(ranked ? { board: boardKey(trackId, difficulty), dancer: characterId, score: game.score.score, log: game.log.join('') } : null);
  if (guestChart) makerLine?.show(guestChart.row);
  else makerLine?.hide();
  resultsNext.hidden = guestChart !== null || !(mode === 'synth' || (mode === 'youtube' && yt.isPlaylist) || (mode === 'soundcloud' && sc.isPlaylist));
  results.hidden = false;
  pauseLayer.hidden = true;
  visualsModal.hidden = true;
  setScreen('results');
  startResultsMusic();
}

let holdShownAt = 0;

/** A hold that was kept bursts in its lane. One let go early reads like a miss. */
function syncHold(): void {
  const event = game.lastHold;
  if (!event || event.at === holdShownAt) return;
  holdShownAt = event.at;
  judgeEl.textContent = event.done ? 'HELD' : 'LET GO';
  judgeEl.className = `judge ${event.done ? 'perfect' : event.broken > 0 ? 'break' : 'miss'} show`;
  for (const anim of judgeEl.getAnimations?.() ?? []) { anim.currentTime = 0; anim.play(); }
  timingTag.textContent = '';
  timingTag.className = '';
  if (event.done) {
    renderer.impact(event.lane, 'perfect', event.groove);
    renderer.strike('perfect', event.lane, 1, event.at);
    return;
  }
  renderer.impact(event.lane, 'miss', event.groove);
  renderer.noteResult('miss', event.broken, event.at);
  renderer.reactBreak(event.at);
  lastRunMissAt = event.at;
  zipOutComboCheer();
  comboCheerTracker.onBreak();
  floatCombo.textContent = '';
  engine.accent('miss', event.lane, true, { broken: event.broken > 0 });
  if (visuals.feel === 'heavy') engine.dullSong(event.broken > 0);
}

function syncFeedback(): void {
  syncHold();
  const event = game.lastJudge;
  if (!event || event.at === shownAt) return;
  shownAt = event.at;
  const chords = event.name === 'miss' ? 1 : chordCountForLane(game.notes, event.lane);
  visualFeedback.onJudge(
    event,
    currentChartTime(),
    game.bpm,
    mode === 'synth' ? trackMeta(trackId).barOffset : 0,
    performance.now(),
    chords > 1,
  );
  paintJudge(event);
  if (visuals.haptics && !visuals.autoPlay) shake(inputDevice, event.name, event.broken, inputDevice === 'pad' ? gpPads() : [], event.glide ? 'glide' : event.flick);
  if (event.name === 'miss') swipeChain = 0;
  else if (event.glide) {
    const { i, n, dir } = event.glide;
    engine.glide(i, event.lane);
    if (i === n - 1) {
      renderer.flick(dir > 0 ? 'right' : 'left', event.lane, performance.now());
      engine.flick(dir > 0 ? 'right' : 'left', 1);
    }
  } else if (event.flick) {
    swipeChain += 1;
    renderer.flick(event.flick, event.lane, performance.now());
    engine.flick(event.flick, swipeChain);
    if (event.flick === 'slam') {
      judgeEl.textContent = 'SLAM!';
      if (online?.inMatch) versusFx.slam(0, characterId, equippedOutfitFor(cosmetics, characterId));
      else if (tour?.inSong) tourFx.slam(characterId, equippedOutfitFor(cosmetics, characterId));
    }
  }
  renderer.impact(event.lane, event.name, event.groove, event.timingDelta);
  renderer.strike(event.name, event.lane, chords, event.at);
  renderer.noteResult(event.name, event.broken, event.at);
  if (event.name === 'miss') {
    renderer.reactBreak(event.at);
    lastRunMissAt = event.at;
    syncTracker.recordMiss();
    zipOutComboCheer();
  }
  if (event.name === 'miss') {
    engine.accent('miss', event.lane, event.empty, { broken: event.broken > 0 });
    // An empty press can come often, and the song should not keep dipping under it.
    if (visuals.feel === 'heavy' && (!event.empty || event.broken > 0)) engine.dullSong(event.broken > 0);
  } else {
    engine.accent(event.name, event.lane, false, { center: isCenter(event.name, event.timingDelta), chord: chords > 1 });
    if (
      shouldPlayCharacterSting({
        enabled: visuals.characterStings,
        bluetoothMute: visuals.bluetoothMute,
        hitsoundVolume: visuals.hitsoundVolume,
        combo: event.combo,
        judgement: event.name,
      })
    ) {
      engine.playCharacterSting(characterId);
    }
  }
}

function paintJudge(event: JudgeEvent): void {
  const callout = event.broken > 0 ? 'break' : event.empty ? 'offbeat' : event.name;
  judgeEl.textContent = judgeDisplayText(callout, characterId);
  judgeEl.className = `judge ${callout}`;
  judgeEl.classList.add('show');
  for (const anim of judgeEl.getAnimations?.() ?? []) { anim.currentTime = 0; anim.play(); }
  comboEl.classList.remove('shatter');

  // Optional Early / Late (FAST / SLOW) indicator
  if (visuals.earlyLate && event.name !== 'miss' && Math.abs(event.timingDelta) >= 0.015) {
    const fast = event.timingDelta < 0;
    timingTag.textContent = fast ? 'FAST' : 'SLOW';
    timingTag.className = fast ? 'fast show' : 'slow show';
    for (const anim of timingTag.getAnimations?.() ?? []) { anim.currentTime = 0; anim.play(); }
  } else {
    timingTag.textContent = '';
    timingTag.className = '';
  }

  const comboStyleClass = comboMeterStyleFor(characterId).cssClass;
  if (event.name === 'miss') {
    comboCheerTracker.onBreak();
    if (event.broken > 0) {
      floatCombo.textContent = String(event.broken);
      floatCombo.className = `break ${comboStyleClass}`;
      comboEl.classList.add('shatter');
      for (const anim of comboEl.getAnimations?.() ?? []) { anim.currentTime = 0; anim.play(); }
    } else {
      floatCombo.textContent = '';
      floatCombo.className = comboStyleClass;
    }
    return;
  }
  buddyChat(event.combo);
  if (event.combo >= 2 || event.milestone > 0) {
    floatCombo.className = comboStyleClass;
    floatCombo.textContent = event.milestone > 0 ? String(event.milestone) : String(event.combo);
    floatCombo.className = `${comboStyleClass} ${event.milestone > 0 ? 'mile pop' : 'pop'}`;
    for (const anim of floatCombo.getAnimations?.() ?? []) { anim.currentTime = 0; anim.play(); }
  } else {
    floatCombo.textContent = '';
    floatCombo.className = comboStyleClass;
  }
  // Strictly SILENT (zero audio) peripheral character pop-in cheer at 50/100/150/200
  const cheer = comboCheerTracker.onCombo(event.combo, characterId, {
    focusMode: visuals.focusMode,
    calmBackground: calmOn(),
  });
  if (cheer && louderCheer(cheer)) return;
  if (cheer) showSilentComboCheer(cheer);
  // The cut-in first, then the camera stays on her.
  if (cheer) pip.show('cam', { who: characterId, outfit: equippedOutfitFor(cosmetics, characterId) }, cheer.durationMs / 1000);
}

/** Versus and Tour have a cut-in with sound of their own. */
function louderCheer({ milestone }: ComboCheerEvent): boolean {
  const outfit = equippedOutfitFor(cosmetics, characterId);
  if (online?.inMatch) return versusFx.cheer(characterId, milestone, outfit);
  return tour?.inSong === true && tourFx.cheer(characterId, milestone, outfit);
}

const lookChip = must<HTMLElement>('look-chip');
const lookChat = must<HTMLElement>('look-chat');
let chatTimer = 0;
/** PC player: a friend writes beside the stage when the streak grows, where there is room beside it. */
function buddyChat(combo: number): void {
  const said = visuals.look === 'player' && !visuals.focusMode ? buddyLine(combo, characterId) : null;
  if (!said || window.innerWidth - stage.getBoundingClientRect().right < 260) return;
  lookChat.querySelector('b')!.textContent = `${said.name}:`;
  lookChat.querySelector('span')!.textContent = said.text;
  lookChat.hidden = false;
  window.clearTimeout(chatTimer);
  chatTimer = window.setTimeout(() => { lookChat.hidden = true; }, 3200);
}

function paintHud(): void {
  const score = game.score.score.toLocaleString('en-US');
  const combo = String(game.score.combo);
  const total = judgedCount(game.score);
  const acc = total > 0 ? `${accuracyOf(game.score).toFixed(1)}%` : '—';
  if (scoreEl.textContent !== score) scoreEl.textContent = score;
  if (comboEl.textContent !== combo) comboEl.textContent = combo;
  if (accEl.textContent !== acc) accEl.textContent = acc;
  const line = streakLine(visuals.look, game.score.combo);
  if (lookChip.textContent !== line) lookChip.textContent = line;
  const clear = liveClearStatus(game.score);
  if (clear === null) {
    if (!clearBadge.hidden) clearBadge.hidden = true;
  } else {
    if (clearBadge.hidden) clearBadge.hidden = false;
    const label = clear === 'ap' ? 'AP' : 'FC';
    if (clearBadge.textContent !== label) clearBadge.textContent = label;
    if (clearBadge.dataset.clear !== clear) clearBadge.dataset.clear = clear;
  }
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
  const ghost = activeGhostForCurrentTrack();
  if (visuals.showGhost && ghost && game.status === 'playing') {
    const delta = ghostPaceDelta(game.score.score, ghost, currentChartTime());
    const sign = delta >= 0 ? '+' : '';
    const label = `👻 ${sign}${delta.toLocaleString('en-US')}`;
    if (ghostHud.textContent !== label) ghostHud.textContent = label;
    ghostHud.dataset.ahead = delta >= 0 ? '1' : '0';
    if (ghostHud.hidden) ghostHud.hidden = false;
  } else if (!ghostHud.hidden) {
    ghostHud.hidden = true;
  }
}


// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Lead-in countdown note hold (staged).
// On every start / restart / retry the song is held at 0:00 while "3, 2, 1, GO" plays
// on the wall clock, one word per song beat. The song (and so the note approach) only
// starts once the spoken GO has finished. The in-song start call-outs are suppressed
// for that run so the countdown is not spoken twice.
// ---------------------------------------------------------------------------
let introHoldActive = false;
let introHoldStartedAt = 0;
let introHoldUntil = 0;
let introHoldStepMs = 800;
/** Paused while the lead-in countdown was still playing: resume starts the song from 0:00. */
let pausedDuringIntroHold = false;
/** The interrupted lead-in was a restart's "Ready to start?" hold, not the opening 3, 2, 1. */
let pausedDuringReadyHold = false;

function holdMediaAtStart(): void {
  // Latch (not pause): any later pointerdown unlocks/resumes the engine AudioContext, which would
  // otherwise let a song held only by suspension run on if the player pauses during the lead-in.
  if (mode === 'synth') engine.latch();
  else if (mode === 'soundcloud') sc.holdAtStart();
  else yt.pause();
}

function releaseMediaFromStart(): void {
  if (mode === 'synth') {
    engine.resume();
    engine.playFile(resolveAsset(trackMeta(trackId).audioSrc), songSection?.start ?? 0);
    return;
  }
  if (mode === 'soundcloud') {
    if (sc.displayTime() > 0.05) sc.seekZero();
    sc.play();
    return;
  }
  yt.unlatch();
  if (yt.displayTime() > 0.05) yt.seekZero();
  yt.play();
}

/** "Ready to start?" (audio/menu/menu-ready.mp3) replaces 3, 2, 1 when unpausing or restarting during play. */
const READY_LINE_HOLD_MS = 1050;
let resumeReadyActive = false;
let introReadyActive = false;
let readyLinePlaying = false;

function playReadyLine(): boolean {
  const ready = menuLineVocal('menu-ready');
  if (!ready) return false;
  barks.play(ready);
  readyLinePlaying = true;
  return true;
}

function stopReadyLineIfPlaying(): void {
  if (!readyLinePlaying) return;
  readyLinePlaying = false;
  barks.stopLine();
}

function beginIntroHold(useReadyLine = false, plan: Kickoff | null = null, zero = { clock: 0, wall: 0 }): void {
  wantSongAssets(); // gamepad starts arrive without a pointer or key event
  // Results releases the duo frames, so reload and warm the session assets again at every run start,
  // and once more on the next frame, when the play screen (and its stage shape) is laid out.
  preloadSessionBeforePlay();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => preloadSessionBeforePlay());
  barks.cancelCallouts();
  pausedDuringIntroHold = false;
  pausedDuringReadyHold = false;
  const rate = effectivePracticeRate(mode, visuals.practiceRate);
  const bpm = game.bpm > 0 ? game.bpm : 120;
  introHoldStepMs = introStepMs(bpm, rate);
  introHoldStartedAt = performance.now();
  introHoldActive = true;
  introReadyActive = false;
  startCalloutsSuppressed = true;
  if (plan) {
    introHoldUntil = zero.wall + plan.songStart * 1000;
    engine.endBed(0.12, zero.clock + Math.min(plan.go, plan.songStart) - 0.03);
    engine.playFile(resolveAsset(trackMeta(trackId).audioSrc), 0, { startAt: zero.clock + plan.songStart });
    startCount(zero.wall, plan.three, plan.step, true);
    paintCountdown();
    return;
  }
  if (useReadyLine && playReadyLine()) {
    // Restart during play: one "Ready to start?" instead of the 3, 2, 1, GO lead-in.
    introReadyActive = true;
    introHoldUntil = introHoldStartedAt + READY_LINE_HOLD_MS;
  } else {
    introHoldUntil = introHoldStartedAt + introHoldTotalMs(bpm, rate);
    for (const call of planIntroCallouts(bpm, rate)) {
      barks.scheduleCallout(countdownVocal(call.step), call.playMs / 1000);
    }
  }
  // The lead-in replaces the in-song start countdown for this run.
  startCalloutsSuppressed = true;
  holdMediaAtStart();
  paintCountdown();
}

function finishIntroHold(): void {
  if (!introHoldActive) return;
  introHoldActive = false;
  introReadyActive = false;
  readyLinePlaying = false;
  if (game.status !== 'playing') return;
  if (countIn?.songPlanned) return; // already set to start on the beat; the count clears itself
  releaseMediaFromStart();
  countEl.textContent = '';
}

// ---------------------------------------------------------------------------
// Keeping the music going: count in over the menu music, rewind out of a pause, and carry on under
// the results. The timing rules are in flow.ts.
// ---------------------------------------------------------------------------
/** The count being shown. Times are on performance.now(). */
let countIn: { threeAt: number; stepMs: number; songPlanned: boolean } | null = null;
/** Playing again after a pause, but not yet back at the note where it stopped. */
let leadIn: { from: number; shownFrom: number; until: number; startedAt: number; rewindUntil: number } | null = null;
/** Song time to come back to, while paused. */
let pausedAt: number | null = null;
let resumeTicket = 0;

/** A player's own song is paced bar by bar, so its chart needs to know where the bars start. */
function paceFrom(track: { id: TrackId; barOffset: number }): number | undefined {
  return isOwnId(track.id) ? track.barOffset : undefined;
}

function songGrid(): { bpm: number; offset: number } {
  const meta = trackMeta(trackId);
  return { bpm: meta.bpm, offset: meta.barOffset };
}

function clearFlow(): void {
  countIn = null;
  leadIn = null;
  pausedAt = null;
  resumeTicket += 1;
  delete app.dataset.rewind;
}

/** True until just before the place the player paused: presses there are neither hits nor strays. */
function rewinding(): boolean {
  return leadIn !== null && (leadIn.rewindUntil > performance.now() || currentSongTime() < leadIn.until - 0.15);
}

function startCount(zero: number, threeSec: number, stepSec: number, songPlanned: boolean): void {
  const spent = (performance.now() - zero) / 1000;
  countIn = { threeAt: zero + threeSec * 1000, stepMs: stepSec * 1000, songPlanned };
  COUNTDOWN_STEPS.forEach((step, i) => {
    barks.scheduleCallout(countdownVocal(step), Math.max(0, threeSec + i * stepSec - CALLOUT_LEAD_SEC[step] - spent));
  });
}

/** Menu or results music keeps playing, 3, 2, 1, GO lands on its beat, and the song takes over on GO. */
function beginCountIn(): void {
  const rate = effectivePracticeRate('synth', visuals.practiceRate);
  const zero = { clock: engine.clock(), wall: performance.now() };
  const under = previewingTrack ? trackMeta(previewingTrack) : null;
  const position = under ? engine.carryPreview() : null;
  if (position === null) engine.stopChorusPreview();
  previewingTrack = null;
  syncPreviewButtons();
  menuEq.sync();
  const plan = planKickoff(songGrid(), rate, under && position !== null ? { bpm: under.bpm, offset: under.barOffset, position } : null);
  beginIntroHold(false, plan, zero);
}

async function rewindAndResume(): Promise<void> {
  const ticket = ++resumeTicket;
  await engine.wake();
  if (ticket !== resumeTicket || game.status !== 'paused') return;
  const rate = effectivePracticeRate('synth', visuals.practiceRate);
  const back = engine.songTime(); // held where the player paused, or where they jumped to since
  const plan = planRewind(songGrid(), back, songSection?.start ?? 0, rate);
  const now = performance.now();
  const clock = engine.clock();
  engine.fadeOutFile(plan.songAt);
  engine.playFile(resolveAsset(trackMeta(trackId).audioSrc), plan.from, { startAt: clock + plan.songAt, openAt: clock + Math.max(plan.go, plan.songAt + 0.4) });
  if (REWIND_SOUND) engine.playCue(resolveAsset(REWIND_SOUND));
  pausedAt = null;
  leadIn = { from: plan.from, shownFrom: back, until: back, startedAt: now, rewindUntil: now + plan.songAt * 1000 };
  app.dataset.rewind = '1';
  startCount(now, plan.three, plan.step, true);
  startCalloutsSuppressed = true;
  game.status = 'playing';
}

/** The next of this dancer's songs: it plays under the results and is picked when the menu returns. */
function nextSong(): TrackId {
  if (guestChart) return trackId;
  if (isOwnId(trackId)) return cycle(ownIds(), trackId, 1);
  return cycle(songsOf(trackMeta(trackId).jacket), trackId, 1);
}

function startResultsMusic(): void {
  if (!menuMusic || mode !== 'synth' || screen !== 'results' || previewingTrack || document.hidden) return;
  if (engine.ctx?.state !== 'running') return;
  startTrackPreview(nextSong(), 0.45, true);
}

// Start-of-run countdown call-outs (staged timing fix).
// Planned from the chart: GO's spoken onset lands on the first note, and 3, 2, 1
// land one beat apart before it. Independent of the on-screen countdown text,
// which is gated by difficulty approach time and used to cut the sequence short.
// ---------------------------------------------------------------------------
let startCalloutPlan: StartCallout[] = [];
let startCalloutFired: boolean[] = [];
let startCalloutNotes: readonly unknown[] | null = null;
let startCalloutFirstTime = -1;
let startCalloutBpm = -1;
let startCalloutLastChartTime = -1;
let startCalloutDone = false;
/** Set when the run is paused: leftover intro calls never play after the resume countdown. */
let startCalloutsSuppressed = false;

function resetStartCallouts(): void {
  startCalloutPlan = [];
  startCalloutFired = [];
  startCalloutNotes = null;
  startCalloutFirstTime = -1;
  startCalloutBpm = -1;
  startCalloutLastChartTime = -1;
  startCalloutDone = false;
  startCalloutsSuppressed = false;
}

function updateStartCallouts(chartTime: number): void {
  if (game.status !== 'playing' || resumeCountdownUntil > 0 || startCalloutsSuppressed) return;
  const first = game.notes.find((note) => !note.skipped);
  if (!first) return;
  // New run, rebuilt chart, or a seek/loop back to the start: plan again.
  const rewound = startCalloutLastChartTime >= 0 && chartTime < startCalloutLastChartTime - 0.5 && chartTime < first.time;
  const chartChanged = startCalloutFirstTime !== first.time || startCalloutBpm !== game.bpm;
  if (startCalloutNotes !== game.notes || chartChanged || rewound) {
    // A rebuilt chart with the same first note and BPM keeps its progress so nothing replays.
    const keepProgress = startCalloutNotes !== null && !chartChanged && !rewound;
    if (rewound) barks.cancelCallouts();
    startCalloutNotes = game.notes;
    if (!keepProgress) {
    startCalloutFirstTime = first.time;
    startCalloutBpm = game.bpm;
    startCalloutPlan = planStartCallouts(first.time, game.bpm);
      startCalloutFired = startCalloutPlan.map(() => false);
      startCalloutDone = false;
    }
  }
  startCalloutLastChartTime = chartTime;
  if (startCalloutDone) return;
  // Don't schedule against a clock that isn't moving yet (YouTube still buffering at 0:00).
  if (mode === 'youtube' && !yt.isPlaying()) return;
  if (mode === 'soundcloud' && chartTime <= 0.001) return;
  const rate = effectivePracticeRate(mode, visuals.practiceRate);
  let allDone = true;
  for (let i = 0; i < startCalloutPlan.length; i += 1) {
    if (startCalloutFired[i]) continue;
    const call = startCalloutPlan[i];
    const action = calloutAction(call.playAt, chartTime, rate);
    if (action === 'wait') {
      allDone = false;
      continue;
    }
    startCalloutFired[i] = true;
    if (action === 'fire') {
      barks.scheduleCallout(countdownVocal(call.step), calloutDelaySec(call.playAt, chartTime, rate));
    }
  }
  if (allDone) startCalloutDone = true;
}

function paintCountdown(): void {
  let text = '';
  const since = countIn ? (performance.now() - countIn.threeAt) / 1000 : 0;
  if (countIn && since > 3 * (countIn.stepMs / 1000) + 0.7) countIn = null;
  if (countIn && game.status === 'playing') {
    text = countWord(since, countIn.stepMs / 1000);
    if (!text && leadIn && leadIn.rewindUntil > performance.now()) text = '◀◀';
  } else if (resumeCountdownUntil > 0 && game.status === 'paused') {
    const remaining = resumeCountdownUntil - performance.now();
    if (remaining > 0 && !resumeReadyActive) {
      text = resumeCountdownLabel(performance.now() - resumeCountdownStartedAt);
    }
  } else if (introHoldActive && game.status === 'playing') {
    text = introReadyActive ? '' : countdownLabelFor(performance.now() - introHoldStartedAt, introHoldStepMs);
  } else if (game.status === 'playing') {
    const chartTime = currentChartTime();
    if (mode === 'youtube' && yt.error && !yt.isPlaying()) text = '';
    else if (mode === 'youtube' && !yt.isPlaying() && chartTime < 0.35) text = 'Waiting for video';
    else if (startCalloutsSuppressed) {
      // Lead-in countdown already showed 3, 2, 1, GO before the song started.
      text = '';
    } else {
      const first = game.notes.find((note) => !note.skipped);
      if (first && chartTime < first.time - APPROACH[difficulty] * 0.82) {
        const beats = Math.ceil((first.time - Math.max(0, chartTime)) / (60 / Math.max(1, game.bpm)));
        if (beats >= 1 && beats <= 4) text = String(beats);
      }
    }
  }
  countEl.classList.toggle('wordy', text.length > 2);
  if (countEl.textContent !== text) {
    countEl.textContent = text;
  }
}

/** Calm Background, Focus Mode or the device's own setting: nothing extra moves. */
const calmNow = (): boolean => (calmOn() || visuals.focusMode) || reducedMotion();

let padBeat = -1;
/** The pads breathe with the song: once a beat, strongest on the first beat of a bar. */
function pulsePads(beat: number): void {
  const at = Math.floor(beat);
  if (at === padBeat) return;
  padBeat = at;
  if (at < 0 || calmNow()) return;
  const strong = at % 4 === 0 ? 0.85 : 0.45;
  for (const pad of pads) pad.animate?.([{ opacity: strong }, { opacity: 0 }], { duration: 420, easing: 'ease-out', pseudoElement: '::before' });
}

const NO_FLOORS = [null, null] as const;
function paintPads(): void {
  pads.forEach((pad, lane) => {
    const hot = input.pressed[lane] ? '1' : '0';
    if (pad.dataset.hot !== hot) pad.dataset.hot = hot;
  });
}

function blurFocus(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

let lastStageDrawAt = 0;

function frame(now: number): void {
  if (!looping) return;
  const dt = Math.min(0.05, lastNow ? (now - lastNow) / 1000 : 0.016);
  lastNow = now;
  if (screen === 'menu') syncRoom(now);
  backdrop.frame(now, dt, sceneNow());
  const elsewhere = Boolean(localSplit?.playing || battle?.playing);
  renderer.rest(elsewhere);
  // Between songs those modes stand over the menu's lights; in one, nothing of the menu shows.
  if (elsewhere && !(localSplit?.active ? localSplit.scene : battle?.scene)) stageMenu?.rest();
  if (screen === 'menu') {
    pip.stop();
    menuFrame(now, dt);
    requestAnimationFrame(frame);
    return;
  }
  if (resumeCountdownUntil > 0 && now >= resumeCountdownUntil) {
    finishResumeCountdown();
  }
  if (introHoldActive && now >= introHoldUntil) {
    finishIntroHold();
  }
  if (mode === 'youtube') yt.poll();
  else if (mode === 'soundcloud') sc.poll();
  const chartTime = currentChartTime();
  pollGamepadInput();
  if (leadIn && leadIn.rewindUntil <= now && currentSongTime() >= leadIn.until) {
    leadIn = null;
    delete app.dataset.rewind;
    game.easeHolds(chartTime);
  }
  if (game.status === 'playing' && !leadIn) {
    maybeUpgradeDuration();
    if (shouldTriggerAbLoop(abLoop, chartTime)) {
      jumpToLoopA();
    } else {
      if (visuals.autoPlay) {
        const autoHits = collectAutoPlayHits(game.notes, chartTime);
        for (const note of autoHits) {
          game.hitExact(note);
          syncFeedback();
        }
      }
      if (tutorial?.coach) {
        tutorial.coach.update(dt);
        tutorialPanel.paint(tutorial.coach.view());
      }
      game.update(currentChartTime(), input.pressed); // read again: the tutorial may have looped the song
      tour?.frame(chartTime, game.duration);
      if (chartTime >= 0 && chartTime - lastGhostSampleSec >= 0.5 && ghostSamples.length < 240) {
        lastGhostSampleSec = Math.floor(chartTime * 2) / 2;
        ghostSamples.push({
          t: lastGhostSampleSec,
          s: game.score.score,
          c: game.score.combo,
          g: Math.round(game.score.groove),
        });
      }
      if (mode === 'youtube' && yt.consumeEnded() && game.status === 'playing') game.finish(chartTime);
      if (mode === 'soundcloud' && sc.consumeEnded() && game.status === 'playing') game.finish(chartTime);
      if (game.status === 'playing' && game.score.groove >= 80) {
        runReachedPeak = true;
        if (!peakVocalPlayedThisRun) {
          peakVocalPlayedThisRun = true;
          barks.play(characterPeakVocal(characterId));
        }
      }
    }
  }
  syncFeedback();
  const renderBpm = game.status === 'idle' ? bpm : game.bpm;
  const renderFirstBeat = mode === 'synth' ? trackMeta(trackId).barOffset : 0;
  const activeGhost = activeGhostForCurrentTrack();
  let ghostFrame: { characterId: CharacterId; groove: number; ahead: boolean } | null = null;
  let syncState = null;
  if (visuals.showGhost && activeGhost && game.status === 'playing') {
    const gs = ghostStateAt(activeGhost, chartTime);
    ghostFrame = {
      characterId: activeGhost.characterId,
      groove: gs.groove,
      ahead: game.score.score >= gs.score,
    };
    const beatSec = 60 / Math.max(1, renderBpm);
    const beatIdx = Math.floor(Math.max(0, chartTime - renderFirstBeat) / beatSec);
    syncTracker.stepDecay(dt);
    syncState = syncTracker.update({
      active: true,
      focusMode: visuals.focusMode,
      beatIndex: beatIdx,
      playerGroove: game.score.groove,
      ghostGroove: gs.groove,
      playerScore: game.score.score,
      ghostScore: gs.score,
    });
    syncBadge.hidden = !syncState.celebrating;
  } else if (!syncBadge.hidden) {
    syncBadge.hidden = true;
  }
  const comboBroken = now - lastRunMissAt < 900;
  lookSong.combo = screen === 'play' ? game.score.combo : 0;
  lookSong.missAt = visuals.missFeedback === 'off' ? -1e9 : lastRunMissAt;
  // Paused and results screens barely change, so redraw them a few times a second instead of every frame.
  const idleScreen = (game.status === 'paused' && resumeCountdownUntil === 0) || game.status === 'results';
  const drawStage = !idleScreen || now - lastStageDrawAt >= 200;
  if (drawStage) lastStageDrawAt = now;
  if (drawStage) renderer.render({
    chartTime,
    bpm: renderBpm,
    firstBeatOffset: renderFirstBeat,
    notes: game.notes,
    hideNotes: introHoldActive,
    swipeKeys: inputDevice === 'keys' && !TOUCH_FIRST,
    moveCue: moveTrial?.style !== 'now',
    board: stageMenu?.boardDrop(now),
    spot: stageMenu?.dancerSpot(now),
    pressed: input.pressed,
    difficulty,
    now,
    dt,
    groove: game.score.groove,
    comboBroken,
    combo: game.score.combo,
    ghost: ghostFrame,
    syncState,
  });
  if (screen === 'play') engine.windUp(slamWindUp(chartTime));
  if (drawStage) comboCutinCanvas.render(now, renderBpm);
  effectsFrame(now, chartTime);
  pipFrame(now, dt, chartTime, renderBpm, renderFirstBeat);
  stageMenu?.frame(now, dt);
  paintHud();
  if (game.status === 'playing') pulsePads(((chartTime - renderFirstBeat) * renderBpm) / 60);
  crew.floors = online?.panelTops ?? NO_FLOORS;
  visualFeedback.frame({
    now,
    chartTime,
    bpm: renderBpm,
    firstBeat: renderFirstBeat,
    tier: visualTier(game.score.groove),
    grooveHalf: grooveHalfTime(renderBpm),
    playing: game.status === 'playing',
    introHold: introHoldActive,
    combo: game.score.combo,
  });
  renderer.crowdJumpCssPx = visualFeedback.crowdJump;
  updateStartCallouts(chartTime);
  paintCountdown();
  paintPads();
  const videoOn = mode === 'youtube' && yt.isPlaying() ? 'true' : 'false';
  if (app.dataset.playing !== videoOn) app.dataset.playing = videoOn;
  requestAnimationFrame(frame);
}

/** True when the menu itself takes keys and pads: nothing is open over it. */
function menuIsFront(): boolean {
  return screen === 'menu' && !menuCovered() && !tutorial && visualsModal.hidden && cosmeticsModal.hidden && !backupPanel?.isOpen && storyDialogueRoot.hidden;
}

function menuCovered(): boolean {
  return Boolean(tour?.overlayOpen || online?.active || localSplit?.active || battle?.active || ownSongs?.isOpen || scoresPage?.isOpen || chartsPage?.isOpen || moveDemo?.open);
}

/** Beats into the previewed song, or into a silent count at its tempo so the dancer keeps moving. */
function menuBeat(): number {
  const meta = trackMeta(trackId);
  const at = previewingTrack ? engine.previewTime() : null;
  const bpmNow = mode === 'synth' ? meta.bpm : bpm;
  return at === null ? (performance.now() / 1000) * (bpmNow / 60) : ((at - meta.barOffset) * bpmNow) / 60;
}

/** The menu is the stage with its board lifted away, drawn by the same renderer the song uses. */
function menuFrame(now: number, dt: number): void {
  if (menuCovered()) return;
  const bpmNow = mode === 'synth' ? trackMeta(trackId).bpm : bpm;
  renderer.render({
    chartTime: (menuBeat() * 60) / bpmNow,
    bpm: bpmNow,
    firstBeatOffset: 0,
    notes: [],
    hideNotes: true,
    pressed: MENU_PRESSED,
    difficulty,
    now,
    dt,
    groove: 60,
    board: stageMenu?.boardDrop(now),
    spot: stageMenu?.dancerSpot(now),
  });
  stageMenu?.frame(now, dt);
  paintPads();
}
const MENU_PRESSED = [false, false, false, false];

let menuMusic = (() => {
  try {
    return localStorage.getItem('fourbeat-menu-music') !== '0';
  } catch {
    return true;
  }
})();

function setMenuMusic(on: boolean): void {
  menuMusic = on;
  try {
    localStorage.setItem('fourbeat-menu-music', on ? '1' : '0');
  } catch {
    /* private mode */
  }
  if (on) resumeMenuMusic();
  else stopTrackPreview();
}

/** Plays the picked song's chorus under the menu, once the browser allows sound. */
function resumeMenuMusic(): void {
  if (!menuMusic || !menuIsFront() || mode !== 'synth' || previewingTrack || document.hidden) return;
  if (engine.ctx?.state !== 'running') return;
  startTrackPreview(trackId);
}

const resultsCard = results.querySelector<HTMLElement>('.results-card');
const ownRoot = must<HTMLElement>('own-root');
const scoresRoot = must<HTMLElement>('scores-root');
const chartsRoot = must<HTMLElement>('charts-root');
const pauseCard = pauseLayer.querySelector<HTMLElement>('.pause-card');

/** Beats into whatever music is under the open screen, or into a silent count. */
function roomBeat(): number {
  const meta = trackMeta(previewingTrack ?? trackId);
  const at = previewingTrack ? engine.previewTime() : engine.loopTime();
  return at === null ? (performance.now() / 60000) * meta.bpm : ((at - meta.barOffset) * meta.bpm) / 60;
}
danceTo(() => Math.max(0, roomBeat()));

let bins = new Uint8Array(0);
lookSong.source = () => {
  const loop = engine.previewLevels(24) ?? engine.loopLevels(24);
  if (loop) return loop;
  if (mode === 'youtube' || mode === 'soundcloud') return null;
  const { analyser, sampleRate } = engine.visualizerTap();
  if (!analyser) return null;
  if (bins.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(bins);
  return bandsOf(bins, sampleRate / analyser.fftSize);
};

const backdrop = new Backdrop({
  levels: (count) => engine.previewLevels(count) ?? engine.loopLevels(count),
  beat: roomBeat,
  style: () => visuals.noteStyle,
  look: () => visuals.look,
  lanes: () => laneColors(visuals),
  still: calmNow,
  bust: (id) => resolveAsset(`ui/menu/bust-${id}.webp`),
  venue: (id) => resolveAsset(`./backdrops/stage-${id}.webp?v=1`),
});

/** The open screen that borrows the menu's lights, if any. */
function sceneNow(): Scene | null {
  if (tour?.overlayOpen) {
    const { root, stageDancer } = tour;
    return { root, who: stageDancer, venue: stageDancer, board: root.querySelector('.tour-page') };
  }
  if (scoresPage?.isOpen) return { root: scoresRoot, who: characterId, venue: characterId, board: scoresRoot };
  if (chartsPage?.isOpen) return { root: chartsRoot, who: characterId, venue: characterId, board: chartsRoot };
  if (ownSongs?.isOpen) return { root: ownRoot, who: characterId, venue: characterId, board: ownRoot };
  if (online?.active) return online.scene;
  if (localSplit?.active) return localSplit.scene;
  if (battle?.active) return battle.scene;
  if (screen === 'results' && !results.hidden) return { root: results, who: characterId, venue: characterId, board: resultsCard, inside: true, shade: 0.84 };
  if (!pauseLayer.hidden) return { root: pauseLayer, who: characterId, board: pauseCard, inside: true, see: true, shade: 0.9 };
  return null;
}

/** The screen that covers the menu, and the song that belongs to it. Null where silence or a song comes next. */
function roomNow(): Room | null {
  if (tour?.overlayOpen) return tour.roomMusic(trackId);
  if (online?.active) return online.roomMusic(trackId);
  if (localSplit?.active) return localSplit.betweenSongs ? { track: trackId, place: 'lobby' } : null;
  if (battle?.active) return battle.betweenSongs ? { track: trackId, place: 'lobby' } : null;
  if (ownSongs?.isOpen) return ownSongs.editing || ownPlaying ? null : { track: trackId, place: 'workshop' };
  if ((scoresPage?.isOpen || chartsPage?.isOpen) && screen === 'menu') return { track: trackId, place: 'lobby' };
  return null;
}

let roomKey = '';
let roomAt = 0;
/** Keeps the music going behind Tour, versus and Your songs, and opens it up again on the menu. */
function syncRoom(now: number): void {
  if (now - roomAt < 120) return;
  roomAt = now;
  const room = menuMusic && mode === 'synth' && !document.hidden ? roomNow() : null;
  if (!room) {
    if (!roomKey) return;
    roomKey = '';
    if (menuIsFront() && previewingTrack === trackId) {
      engine.setPreviewTone(OPEN_TONE);
      engine.setPreviewLevel(1);
    } else {
      leaveRoom();
      resumeMenuMusic();
    }
    return;
  }
  if (engine.ctx?.state !== 'running') {
    void engine.wake();
    return;
  }
  const key = `${room.track}|${room.place}`;
  if (key === roomKey && previewingTrack === room.track) return;
  const sound = ROOM_SOUND[room.place];
  if (previewingTrack !== room.track) startTrackPreview(room.track, sound.level, true);
  if (previewingTrack !== room.track) return; // the browser is waiting for a tap
  roomKey = key;
  engine.setPreviewTone(sound.tone);
  engine.setPreviewLevel(sound.level);
}

/** A song is about to start: the room fades under it. */
function leaveRoom(): void {
  roomKey = '';
  if (!previewingTrack) return;
  previewingTrack = null;
  engine.fadeOutPreview(0.45);
  syncPreviewButtons();
  menuEq.sync();
}

function startLoop(): void {
  if (looping) return;
  looping = true;
  lastNow = 0;
  requestAnimationFrame(frame);
}



function syncKeybindLabels(): void {
  app.dataset.hints = inputDevice === 'pad' ? 'pad' : 'keys';
  const arrows = ['Left', 'Down', 'Up', 'Right'];
  pads.forEach((pad, lane) => {
    const label = formatKeyLabel(visuals.keybinds[lane] ?? DEFAULT_KEYBINDS[lane]);
    const hint = inputDevice === 'pad' ? padButtonNames(padName)[lane] : label;
    const small = pad.querySelector('small');
    if (small) small.textContent = hint;
    for (const kbd of document.querySelectorAll(`[data-lane-hint="${lane}"]`)) kbd.textContent = hint;
    pad.setAttribute('aria-label', `Lane ${lane + 1}, ${label} or ${arrows[lane]} arrow`);
  });
  rebindBtns.forEach((btn) => {
    const lane = Number(btn.dataset.rebindLane);
    const b = btn.querySelector('b');
    if (b && lane >= 0 && lane < 4) {
      b.textContent = rebindingLane === lane ? '…' : formatKeyLabel(visuals.keybinds[lane] ?? DEFAULT_KEYBINDS[lane]);
    }
    btn.dataset.listening = rebindingLane === lane ? '1' : '0';
  });
}

function beginKeybindCapture(lane: number): void {
  rebindingLane = lane;
  input.setCapturingKeybind(true);
  visKeyHint.textContent = `Listening for Lane ${lane + 1}… press any key (Esc to cancel).`;
  syncKeybindLabels();
}

function cancelKeybindCapture(): void {
  rebindingLane = null;
  input.setCapturingKeybind(false);
  visKeyHint.textContent = 'Pick a lane, then press a key.';
  syncKeybindLabels();
}

let previewWaiting: (() => void) | null = null;
function startTrackPreview(id: TrackId, level = 1, slowIn = false): void {
  if (previewWaiting) document.removeEventListener('pointerup', previewWaiting);
  previewWaiting = null;
  // A touch counts as permission to play sound only when the finger lifts, and the pads act on the way down.
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean; hasBeenActive: boolean } }).userActivation;
  if (activation && !activation.hasBeenActive) {
    previewWaiting = () => {
      previewWaiting = null;
      if (menuIsFront() && mode === 'synth') startTrackPreview(trackId);
    };
    document.addEventListener('pointerup', previewWaiting, { once: true });
    return;
  }
  const meta = trackMeta(id);
  const win = CHORUS_PREVIEWS[id] ?? { startSec: meta.chorusPreview?.[0] ?? 0, endSec: meta.chorusPreview?.[1] ?? meta.duration, fadeSec: 0.35 };
  previewingTrack = id;
  engine.startChorusPreview(resolveAsset(meta.audioSrc), win, level, slowIn);
  syncPreviewButtons();
  menuEq.sync();
}

function stopTrackPreview(): void {
  previewingTrack = null;
  engine.stopChorusPreview();
  syncPreviewButtons();
  menuEq.sync();
}

function syncPreviewButtons(): void {
  for (const btn of previewBtns) {
    const active = btn.dataset.previewTrack === previewingTrack;
    btn.setAttribute('aria-pressed', String(active));
    btn.innerHTML = active ? '&#9632; Stop' : '&#9654; Chorus';
  }
}

function renderPbBadges(): void {
  syncTutorialBadge();
  syncMenuTicker();
  for (const el of pbBadges) {
    const tid = el.dataset.pbTrack as TrackId | undefined;
    if (!tid) continue;
    const pb = personalBests[pbKey(tid, difficulty)];
    if (!pb) {
      el.textContent = 'No PB yet';
      el.dataset.hasPb = '0';
    } else {
      const tag = pb.clear === 'ap' ? ' · AP' : pb.clear === 'fc' ? ' · FC' : '';
      el.textContent = `PB ${pb.grade} · ${pb.score.toLocaleString('en-US')}${tag}`;
      el.dataset.hasPb = '1';
    }
  }
}

function renderSavedPlaylists(): void {
  ytFavList.innerHTML = '';
  for (const item of savedPlaylists) {
    const row = document.createElement('div');
    row.className = 'yt-fav-item';

    const title = document.createElement('span');
    title.className = 'yt-fav-item-title';
    title.textContent = item.label;
    title.title = item.url;

    const actions = document.createElement('div');
    actions.className = 'yt-fav-actions';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.textContent = 'Load';
    loadBtn.addEventListener('click', () => {
      ytUrl.value = item.url;
      void loadFromInput();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'yt-fav-del';
    delBtn.textContent = '✕';
    delBtn.setAttribute('aria-label', `Remove ${item.label}`);
    delBtn.addEventListener('click', () => {
      savedPlaylists = removeSavedPlaylist(savedPlaylists, item.id);
      saveSavedPlaylists(savedPlaylists);
      renderSavedPlaylists();
    });

    actions.append(loadBtn, delBtn);
    row.append(title, actions);
    ytFavList.append(row);
  }
}

function startOffsetWizard(): void {
  stopOffsetWizard();
  engine.unlock();
  wizRunning = true;
  wizBeatIndex = 0;
  wizDeltas = [];
  wizComputedOffset = null;
  offsetWizardPanel.hidden = false;
  visWizardOpen.textContent = 'Hide Offset Wizard';
  wizCount.textContent = `0 / ${WIZ_TARGET_TAPS} taps`;
  wizResult.textContent = 'Tap on each beat (8 taps)…';
  wizApplyBtn.disabled = true;
  wizAnchorMs = performance.now() + 350;

  const fireBeat = () => {
    if (!wizRunning) return;
    const isDownbeat = wizBeatIndex % 4 === 0;
    engine.playMetronomeBeat(isDownbeat);
    wizPulse.classList.add('beat');
    window.setTimeout(() => wizPulse.classList.remove('beat'), 110);
    wizBeatIndex += 1;
    if (wizBeatIndex > 20 && wizDeltas.length >= 4) {
      finishWizardEstimate();
    }
  };

  window.setTimeout(() => {
    if (!wizRunning) return;
    wizAnchorMs = performance.now();
    fireBeat();
    wizTimer = window.setInterval(fireBeat, WIZ_BEAT_MS);
  }, 350);
}

function recordWizardTap(): void {
  if (!wizRunning) return;
  const now = performance.now();
  const rel = (now - wizAnchorMs) / WIZ_BEAT_MS;
  const nearestBeat = Math.round(rel);
  const deltaSec = ((rel - nearestBeat) * WIZ_BEAT_MS) / 1000;
  if (Math.abs(deltaSec) > 0.24) return;
  wizDeltas.push(deltaSec);
  const count = Math.min(wizDeltas.length, WIZ_TARGET_TAPS);
  wizCount.textContent = `${count} / ${WIZ_TARGET_TAPS} taps`;
  const res = computeOffsetCalibration(wizDeltas);
  wizComputedOffset = res.offsetMs;
  wizApplyBtn.disabled = wizDeltas.length < 3;
  wizResult.textContent = `Estimated: ${describeOffset(res.offsetMs)} (±${Math.round(res.spreadMs / 2)} ms)`;
  if (wizDeltas.length >= WIZ_TARGET_TAPS) {
    finishWizardEstimate();
  }
}

function finishWizardEstimate(): void {
  if (wizTimer) {
    window.clearInterval(wizTimer);
    wizTimer = 0;
  }
  const res = computeOffsetCalibration(wizDeltas);
  wizComputedOffset = res.offsetMs;
  wizApplyBtn.disabled = wizDeltas.length === 0;
  wizResult.textContent = `Ready to apply: ${describeOffset(res.offsetMs)}`;
}

function stopOffsetWizard(): void {
  wizRunning = false;
  if (wizTimer) {
    window.clearInterval(wizTimer);
    wizTimer = 0;
  }
  wizPulse.classList.remove('beat');
  offsetWizardPanel.hidden = true;
  visWizardOpen.textContent = 'Calibrate Offset (10s Tap Wizard)';
}

let ownSongs: OwnSongs | null = null;
let backupPanel: BackupPanel | null = null;
let scoresPage: ScoresPage | null = null;
let scoreLine: ScoreLine | null = null;
let chartsPage: PlayerChartsPage | null = null;
let makerLine: MakerLine | null = null;
let playerCharts: PlayerCharts | null = null;
/** Playing another player's chart. Leaving the song goes back to the list, with the menu's own pick as it was. */
let guestChart: { row: ChartRow; back: { track: TrackId; level: Difficulty } } | null = null;
/** One id for each version of a chart, so a best on older notes is not shown for new ones. */
const guestId = (row: Pick<ChartRow, 'id' | 'at'>): OwnSong['id'] => `own:net${row.id}${row.at.toString(36)}`;
/** Playing a chart from the editor. Leaving the song goes back there. */
let chartTest: { id: TrackId; from: number } | null = null;
const ownIds = (): TrackId[] => (ownSongs?.list() ?? []).map((s) => s.id as unknown as TrackId);
function pickOwn(id: TrackId): void {
  selectTrack(id);
  if (screen === 'menu' && mode === 'synth' && menuMusic) startTrackPreview(id);
}
function savedTrack(): string {
  try {
    return String((JSON.parse(localStorage.getItem('fourbeat-prefs-v1') ?? '{}') as { track?: unknown }).track ?? '');
  } catch {
    return '';
  }
}

function loadPrefs(): void {
  let prefs: Record<string, unknown> = {};
  try {
    const raw = localStorage.getItem('fourbeat-prefs-v1');
    if (raw) prefs = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    prefs = {};
  }
  visuals = normalizeVisualSettings(prefs);
  personalBests = loadPersonalBests();
  ytVideoMeta = loadYtVideoMeta();
  savedPlaylists = loadSavedPlaylists();
  renderSavedPlaylists();
  selectTrack(normalizeTrackId(prefs.track));
  if (isDifficulty(prefs.difficulty)) {
    setDifficulty(prefs.difficulty);
  } else {
    setDifficulty('normal');
  }
  setTick(prefs.tick !== false);
  setVoice(prefs.voice !== false);
  selectCharacter(isCharacterId(prefs.character) ? prefs.character : DEFAULT_CHARACTER, true);
  applyBpm(typeof prefs.bpm === 'number' ? prefs.bpm : 120, false);
  applyOffset(visuals.offsetMs);
  applyVisualSettings(false);
  ytUrl.value = typeof prefs.ytUrl === 'string' && prefs.ytUrl.trim() ? prefs.ytUrl : DEFAULT_PLAYLIST_URL;
  setMode(prefs.mode === 'youtube' ? 'youtube' : prefs.mode === 'soundcloud' ? 'soundcloud' : 'synth');
  ghostStore = loadGhostStore();
  dailyStreak = loadDailyStreak();
  cosmetics = loadCosmetics();
  renderPbBadges();
  renderStreakAndCosmeticsUi();
  syncPracticeUi();
  syncGhostStatusUi();
  applyUrlHashParams();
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
    return game.notes.map(({ time, lane, hold, held, judged, flick, glide }) => ({ time, lane, hold, held, judged, flick, glide }));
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
  get visuals() {
    return { ...visuals };
  },
  get resumeCountdown() {
    return resumeCountdownUntil > 0 ? Math.max(0, resumeCountdownUntil - performance.now()) : 0;
  },
  restartTrack() {
    restartTrack();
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
  get practiceRate() {
    return visuals.practiceRate;
  },
  get abLoop() {
    return { ...abLoop };
  },
  get autoPlay() {
    return visuals.autoPlay;
  },
  get streak() {
    return { ...dailyStreak };
  },
  get cosmetics() {
    return { ...cosmetics };
  },
  get timingStats() {
    return computeTimingStats(game.hitSamples);
  },
  get activeGhost() {
    return activeGhostForCurrentTrack();
  },
  get outfit() {
    return renderer.outfitName;
  },
  setOutfit(outfit: OutfitId) {
    renderer.setOutfit(outfit);
  },
  get stageBackdropReady() {
    return renderer.stageBackdropReady();
  },
  get duoState() {
    return renderer.duoState;
  },
  get duoFramesReady() {
    const pair = activeDuoPair(characterId, duoPick);
    return pair ? renderer.readyDuoFrames(pair) : 0;
  },
  get boardSkin() {
    return renderer.boardSkinId;
  },
  get syncState() {
    return syncTracker.snapshot();
  },
  setBoardSkinPreview(skinId: 'arcade-default' | 'beat-synced' | 'neon-mode' | 'retro-pixel') {
    app.dataset.boardSkin = skinId;
    app.classList.toggle('skin-retro-pixel', skinId === 'retro-pixel');
    renderer.setBoardSkin(skinId);
  },
  finishNow() {
    if (game.status === 'playing' || game.status === 'paused') game.finish(currentChartTime());
  },
};

// ============================================================================
// Fourbeat v12 UI & Engine Wiring
// ============================================================================

function syncPracticeUi(): void {
  const rateSupported = isRateModSupported(mode);
  const effRate = effectivePracticeRate(mode, visuals.practiceRate);
  pauseRateNote.hidden = rateSupported;
  document.querySelectorAll<HTMLButtonElement>('[data-practice-rate], [data-vis-rate]').forEach((btn) => {
    btn.disabled = !rateSupported;
  });
  const active = isPracticeActive(effRate, abLoop);
  const hasLoop = isAbLoopActive(abLoop);
  practiceBadge.hidden = !active;
  if (active) practiceBadge.textContent = formatPracticeBadge(visuals.practiceRate, abLoop);
  practiceBar.hidden = !active && abLoop.a === null;
  practiceBarRate.textContent = `${visuals.practiceRate}×`;
  const loopText =
    abLoop.a !== null && abLoop.b !== null
      ? `A ${formatTimeMMSS(abLoop.a)} – B ${formatTimeMMSS(abLoop.b)}`
      : abLoop.a !== null
        ? `A ${formatTimeMMSS(abLoop.a)} – B ?`
        : 'A–B Off';
  practiceBarLoop.textContent = loopText;
  pauseLoopStatus.textContent = `${visuals.practiceRate}× · ${hasLoop ? loopText : abLoop.a !== null ? loopText : 'No Loop'}`;
  const canJump = abLoop.a !== null;
  const canClear = abLoop.a !== null || abLoop.b !== null;
  pracJumpA.disabled = !canJump;
  pauseJumpA.disabled = !canJump;
  pracClear.disabled = !canClear;
  pauseClearLoop.disabled = !canClear;
}

function setPracticeRate(rate: PracticeRate): void {
  visuals.practiceRate = clampPracticeRate(rate);
  if (visuals.practiceRate !== 1.0 && game.status === 'playing') runUsedNonLegit = true;
  applyVisualSettings(true);
}

function jumpToLoopA(): void {
  if (abLoop.a === null) return;
  const target = Math.max(0, abLoop.a);
  if (mode === 'synth') engine.seekTo(target);
  else if (mode === 'soundcloud') sc.seekTo(target);
  else yt.seekTo(target);
  game.seekLoop(target);
  shownAt = -1;
}

function handleSetLoopA(): void {
  const t = Math.max(0, currentSongTime());
  abLoop = setLoopPointA(abLoop, t);
  if (isAbLoopActive(abLoop) && game.status === 'playing') runUsedNonLegit = true;
  syncPracticeUi();
  toast(`Loop A set at ${formatTimeMMSS(abLoop.a ?? 0)}`);
}

function handleSetLoopB(): void {
  const t = Math.max(0, currentSongTime());
  const dur = Math.max(1, game.duration || (mode === 'synth' ? trackMeta(trackId).duration : 120));
  abLoop = setLoopPointB(abLoop, t, dur);
  if (isAbLoopActive(abLoop)) {
    runUsedNonLegit = true;
    toast(`A–B loop active: ${formatTimeMMSS(abLoop.a ?? 0)} – ${formatTimeMMSS(abLoop.b ?? 0)}`);
  }
  syncPracticeUi();
}

function handleClearLoop(): void {
  abLoop = { ...EMPTY_AB_LOOP };
  syncPracticeUi();
  toast('A–B loop cleared');
}

function activeGhostForCurrentTrack(): GhostReplay | null {
  const key = mode === 'synth' ? trackId : (chartVideoId || playedVideoId || '');
  if (importedGhost && (!key || importedGhost.trackKey === key)) return importedGhost;
  if (!key) return null;
  return ghostStore[ghostStoreKey(key, difficulty)] ?? null;
}

function syncGhostStatusUi(): void {
  if (importedGhost) {
    ghostActiveStatus.textContent = `Imported Ghost: ${importedGhost.trackTitle} (${importedGhost.difficulty.toUpperCase()} · ${importedGhost.score.toLocaleString('en-US')} · ${importedGhost.grade})`;
    ghostClearBtn.hidden = false;
  } else {
    ghostActiveStatus.textContent = '';
    ghostClearBtn.hidden = true;
  }
}

function renderResultsHeatmap(): void {
  const stats = computeTimingStats(game.hitSamples);
  const sign = stats.meanMs > 0 ? '+' : '';
  resultsTimingMean.textContent = `Mean ${sign}${stats.meanMs.toFixed(1)} ms · σ ${stats.stdDevMs.toFixed(1)} ms`;
  resultsTimingDist.textContent = `Early ${stats.earlyPct}% (${stats.earlyCount}) · Perfect ${stats.perfectPct}% (${stats.perfectCount}) · Late ${stats.latePct}% (${stats.lateCount})`;

  const ctx = resultsHeatmap.getContext('2d');
  if (!ctx) return;
  const w = resultsHeatmap.width;
  const h = resultsHeatmap.height;
  ctx.clearRect(0, 0, w, h);

  const midY = h / 2;
  ctx.fillStyle = 'rgba(46, 233, 255, 0.05)';
  ctx.fillRect(0, 0, w, midY);
  ctx.fillStyle = 'rgba(224, 64, 251, 0.05)';
  ctx.fillRect(0, midY, w, midY);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(w, midY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.setLineDash([4, 4]);
  for (const offset of [-0.45, 0.45]) {
    const y = midY + offset * (h / 2);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(180, 198, 235, 0.65)';
  ctx.font = '9px Outfit, sans-serif';
  ctx.fillText('EARLY (-ms)', 6, 11);
  ctx.fillText('LATE (+ms)', 6, h - 5);

  const dur = Math.max(1, game.duration || (game.hitSamples[game.hitSamples.length - 1]?.time ?? 60));
  const maxMs = 160;
  for (const s of game.hitSamples) {
    const x = Math.max(3, Math.min(w - 3, (s.time / dur) * w));
    if (s.judgement === 'miss') {
      ctx.fillStyle = '#7A8BB0';
      ctx.fillRect(x - 1, h - 9, 2, 7);
      continue;
    }
    const clamped = Math.max(-maxMs, Math.min(maxMs, s.deltaMs));
    const y = midY + (clamped / maxMs) * (h * 0.44);
    ctx.fillStyle =
      s.judgement === 'perfect' ? '#2EE9FF' : s.judgement === 'great' ? '#FFD23F' : '#38F2A8';
    ctx.beginPath();
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderOutfitSwitcher(id: CharacterId): void {
  const alt = ALT_OUTFITS[id];
  const equipped = equippedOutfitFor(cosmetics, id);
  const badge = cosmeticBadgeState(cosmetics, alt.id);
  outfitDefaultBtn.setAttribute('aria-pressed', String(equipped === 'default'));
  outfitAltBtn.setAttribute('aria-pressed', String(equipped === 'alt'));
  outfitAltBtn.dataset.state = badge;
  outfitAltBtn.disabled = badge === 'locked';
  outfitAltLabel.textContent = alt.name;
  outfitAltBadge.dataset.badge = badge;
  outfitAltBadge.textContent = badge === 'new' ? 'NEW!' : badge.toUpperCase();
  outfitUnlockHint.textContent =
    badge === 'locked'
      ? `Unlock alt outfit: ${alt.unlockHint}`
      : equipped === 'alt'
        ? `Equipped: ${alt.name} (100% cosmetic)`
        : `Unlocked! Tap ${alt.name} to equip (100% cosmetic).`;
}

outfitDefaultBtn.addEventListener('click', () => {
  cosmetics = setCharacterOutfit(cosmetics, characterId, 'default');
  saveCosmetics(cosmetics);
  renderStreakAndCosmeticsUi();
  toast(`${characterMeta(characterId).name}: Default outfit equipped`);
  playEquippedLine();
});

outfitAltBtn.addEventListener('click', () => {
  const alt = ALT_OUTFITS[characterId];
  if (!cosmetics.unlocked.includes(alt.id)) return;
  cosmetics = setCharacterOutfit(cosmetics, characterId, 'alt');
  saveCosmetics(cosmetics);
  renderStreakAndCosmeticsUi();
  toast(`Equipped ${alt.name}`);
  playEquippedLine();
});

const unlockReveal = new UnlockReveal(app, resolveAsset);
function renderStreakAndCosmeticsUi(): void {
  streakPill.textContent = `🔥 ${dailyStreak.currentStreak}d Streak`;
  const titleItem = COSMETIC_CATALOG.find((c) => c.id === cosmetics.equippedTitle);
  equippedTitlePill.textContent = titleItem ? titleItem.name : 'Arcade Rookie';
  app.dataset.frame = cosmetics.equippedFrame;
  const activeSkinId = boardSkinIdFromCosmeticId(cosmetics.equippedBoardSkin);
  app.dataset.boardSkin = activeSkinId;
  app.classList.toggle('skin-retro-pixel', activeSkinId === 'retro-pixel');
  renderer.setBoardSkin(activeSkinId);
  renderer.setOutfit(equippedOutfitFor(cosmetics, characterId));
  renderer.setDuoPick(duoPick);
  renderDuoPicker();
  renderer.setPartnerOutfit(duoPartnerOutfit(characterId));
  renderOutfitSwitcher(characterId);
  cosmeticsNewDot.hidden = !hasUnseenCosmetics(cosmetics);

  stCurrent.textContent = `${dailyStreak.currentStreak}d`;
  stBest.textContent = `${dailyStreak.bestStreak}d`;
  stClears.textContent = String(dailyStreak.totalClears);
  stCombo.textContent = String(dailyStreak.bestCombo);

  const renderGroup = (container: HTMLElement, kind: 'frame' | 'title' | 'boardSkin' | 'outfit') => {
    container.innerHTML = '';
    for (const item of COSMETIC_CATALOG.filter((c) => c.kind === kind)) {
      const state = cosmeticBadgeState(cosmetics, item.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cosmetic-item has-art';
      btn.dataset.state = state;
      btn.dataset.cosmeticId = item.id;
      btn.disabled = state === 'locked';
      const badgeLabel = state === 'new' ? 'NEW!' : state.toUpperCase();
      btn.innerHTML = `${unlockArt(item, resolveAsset)}<span class="cosmetic-item-head"><strong>${item.name}</strong><span class="cosmetic-badge" data-badge="${state}">${badgeLabel}</span></span><small>${state === 'locked' ? item.unlockHint : item.description}</small>`;
      btn.addEventListener('click', () => {
        if (state === 'locked') return;
        cosmetics = equipCosmetic(cosmetics, item.id);
        saveCosmetics(cosmetics);
        renderStreakAndCosmeticsUi();
        toast(`Equipped ${item.name}`);
        playEquippedLine();
      });
      container.appendChild(btn);
    }
  };
  renderGroup(cosmeticsOutfits, 'outfit');
  renderGroup(cosmeticsSkins, 'boardSkin');
  renderGroup(cosmeticsFrames, 'frame');
  renderGroup(cosmeticsTitles, 'title');
  for (const [tab, group] of [['outfits', cosmeticsOutfits], ['skins', cosmeticsSkins], ['frames', cosmeticsFrames], ['titles', cosmeticsTitles]] as const) {
    unlockTabs.mark(tab, group.querySelector('[data-state="new"]') !== null);
  }
  stageMenu?.sync();
}

const stickSwipes = new StickSwipes();

function pollGamepadInput(): void {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
  let padsList: readonly (Gamepad | null)[] = [];
  try {
    padsList = navigator.getGamepads() ?? [];
  } catch {
    return;
  }
  const res = gamepadPoller.poll(padsList);
  if (res.connected !== gamepadConnected) {
    gamepadConnected = res.connected;
    gamepadBadge.hidden = !gamepadConnected;
    if (gamepadConnected) toast('🎮 Gamepad connected');
  }
  if (!res.connected) return;
  for (const dir of stickSwipes.poll(padsList)) {
    if (!input.canSwipe() || visuals.autoPlay) continue;
    noteDevice('pad', res.connectedName);
    input.onSwipe(dir, true);
  }
  if (res.laneDown.length > 0) noteDevice('pad', res.connectedName);
  for (const lane of res.laneDown) {
    input.pressed[lane] = true;
    if (game.status === 'playing' && !visuals.autoPlay && !tutorial?.coach?.press(lane)) {
      const hit = game.tryHit(lane, currentChartTime());
      if (!hit) game.whiff(lane, currentChartTime());
    }
  }
  for (const lane of res.laneUp) {
    input.pressed[lane] = false;
  }
  if (res.pausePressed) {
    if (game.status === 'playing' || resumeCountdownUntil > 0) pauseRun();
    else if (game.status === 'paused') resumeRun();
  }
}

function copyTextToClipboard(text: string, successMsg: string): void {
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).then(
      () => toast(successMsg),
      () => toast(successMsg),
    );
  } else {
    toast(successMsg);
  }
}

function applyUrlHashParams(): void {
  const hash = window.location.hash || '';
  if (!hash) return;
  const ytSeed = parseYoutubeChartHash(hash);
  if (ytSeed) {
    setMode('youtube');
    setDifficulty(ytSeed.difficulty);
    applyBpm(ytSeed.bpm, false);
    applyOffset(ytSeed.offsetMs);
    ytUrl.value = `https://www.youtube.com/watch?v=${ytSeed.videoId}`;
    ytVideoMeta = upsertYtVideoMeta(ytVideoMeta, ytSeed.videoId, { bpm: ytSeed.bpm, offsetMs: ytSeed.offsetMs });
    saveYtVideoMeta(ytVideoMeta);
    toast(`Loaded shared YouTube chart (${ytSeed.bpm} BPM · ${ytSeed.difficulty})`);
    return;
  }
  if (hash.includes('ghost=')) {
    const decoded = decodeGhostBlob(hash);
    if (decoded) {
      importedGhost = decoded;
      syncGhostStatusUi();
      toast(`👻 Imported Ghost: ${decoded.trackTitle} (${decoded.score.toLocaleString('en-US')})`);
    }
  }
}

for (const btn of pauseRateBtns) {
  btn.addEventListener('click', () => setPracticeRate(clampPracticeRate(Number(btn.dataset.practiceRate))));
}
for (const btn of visRateBtns) {
  btn.addEventListener('click', () => setPracticeRate(clampPracticeRate(Number(btn.dataset.visRate))));
}
pracSetA.addEventListener('click', handleSetLoopA);
pauseSetA.addEventListener('click', handleSetLoopA);
pracSetB.addEventListener('click', handleSetLoopB);
pauseSetB.addEventListener('click', handleSetLoopB);
pracJumpA.addEventListener('click', jumpToLoopA);
pauseJumpA.addEventListener('click', () => {
  jumpToLoopA();
  resumeRun();
});
pracClear.addEventListener('click', handleClearLoop);
pauseClearLoop.addEventListener('click', handleClearLoop);

visCharStingsBtn.addEventListener('click', () => {
  visuals.characterStings = !visuals.characterStings;
  applyVisualSettings(true);
});
visShowGhostBtn.addEventListener('click', () => {
  visuals.showGhost = !visuals.showGhost;
  applyVisualSettings(true);
});
visPipBtn.addEventListener('click', () => {
  visuals.pip = !visuals.pip;
  applyVisualSettings(true);
});
visLiteBtn.addEventListener('click', () => {
  visuals.lite = !visuals.lite;
  applyVisualSettings(true);
});
visNeonCrewBtn.addEventListener('click', () => {
  visuals.neonCrew = !visuals.neonCrew;
  applyVisualSettings(true);
});
visAutoPlayBtn.addEventListener('click', () => {
  visuals.autoPlay = !visuals.autoPlay;
  applyVisualSettings(true);
  if (visuals.autoPlay) toast('Auto-Play Showcase ON (excluded from PB/streak)');
});
for (const btn of duoModeBtns) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.duoMode;
    if (val !== 'solo' && val !== 'auto' && val !== 'always') return;
    visuals.duoMode = val;
    applyVisualSettings(true);
  });
}

ghostCopyBtn.addEventListener('click', () => {
  if (!lastRunGhost) return;
  const blob = encodeGhostBlob(lastRunGhost);
  const url = `${window.location.origin}${window.location.pathname}#ghost=${blob}`;
  copyTextToClipboard(url, '👻 Ghost replay link copied!');
});

ghostOpenImport.addEventListener('click', () => {
  results.hidden = true;
  optionTabs.show('practice');
  openVisualsModal();
  ghostImportInput.focus();
});

ghostImportBtn.addEventListener('click', () => {
  const decoded = decodeGhostBlob(ghostImportInput.value);
  if (!decoded) {
    toast('Invalid ghost code or link');
    return;
  }
  importedGhost = decoded;
  ghostImportInput.value = '';
  syncGhostStatusUi();
  toast(`👻 Loaded Ghost: ${decoded.trackTitle} (${decoded.score.toLocaleString('en-US')})`);
});

ghostClearBtn.addEventListener('click', () => {
  importedGhost = null;
  syncGhostStatusUi();
  toast('Imported ghost cleared');
});

ytCopyChartBtn.addEventListener('click', () => {
  const parsed = parseYouTubeInput(ytUrl.value);
  const id = yt.videoId || (parsed?.kind === 'video' ? parsed.id : '');
  if (!id) {
    toast('Load a YouTube video first to copy its chart link');
    return;
  }
  const hash = encodeYoutubeChartHash({ videoId: id, bpm, offsetMs, difficulty });
  const url = `${window.location.origin}${window.location.pathname}${hash}`;
  copyTextToClipboard(url, '🔗 YouTube Chart-Seed link copied!');
});

cosmeticsBtn.addEventListener('click', () => {
  renderStreakAndCosmeticsUi();
  // Closing this page marks everything as seen, so open it on whatever is new.
  const fresh = cosmeticsModal.querySelector('[data-state="new"].cosmetic-item')?.closest<HTMLElement>('[data-panel]');
  if (fresh) unlockTabs.show(fresh.dataset.panel!);
  cosmeticsModal.hidden = false;
});
cosmeticsClose.addEventListener('click', () => {
  cosmetics = markCosmeticsSeen(cosmetics);
  saveCosmetics(cosmetics);
  cosmeticsModal.hidden = true;
  renderStreakAndCosmeticsUi();
});
cosmeticsModal.addEventListener('click', (event) => {
  if (event.target === cosmeticsModal) {
    cosmetics = markCosmeticsSeen(cosmetics);
    saveCosmetics(cosmetics);
    cosmeticsModal.hidden = true;
    renderStreakAndCosmeticsUi();
  }
});

(window as unknown as { __fourbeat: typeof debug }).__fourbeat = debug;

// ---------------------------------------------------------------------------
// Online versus (staged v16). Only where a relay is configured.
// ---------------------------------------------------------------------------
let online: OnlineVersus | null = null;
let onlineHeld: {
  mode: Mode;
  trackId: TrackId;
  difficulty: Difficulty;
  visuals: Pick<VisualSettings, 'autoPlay' | 'practiceRate' | 'noFail' | 'roomyTiming' | 'showGhost' | 'duoMode'>;
  abLoop: AbLoop;
} | null = null;

/** Versus result line for the local player's dancer. A take is only dealt when it can be heard. */
function playVersusCallout(id: CharacterId, result: VersusResult, delayMs: number): void {
  window.clearTimeout(versusCalloutTimer);
  versusCalloutTimer = window.setTimeout(() => {
    versusCalloutTimer = 0;
    if (!barks.enabled || visuals.voiceVolume <= 0 || visuals.focusMode) return;
    barks.play(versusCallouts.next(id, result));
  }, delayMs);
}

/** Leaving the versus results cancels a waiting line and cuts off a playing one. */
function stopVersusCallout(): void {
  window.clearTimeout(versusCalloutTimer);
  versusCalloutTimer = 0;
  barks.stopLine();
}

let readyLineAt = -Infinity;

/** Say these dancers' names, one after the other. */
function speakNames(ids: CharacterId[]): void {
  if (barks.enabled && visuals.voiceVolume > 0) barks.playSequence(ids.map(characterNameVocal));
}

/** What the versus and Tour effects need from the game. */
const effectHost: EffectHost = {
  calm: () => calmOn() || reducedMotion(),
  focus: () => visuals.focusMode,
  sound: (name, side) => engine.effect(name, side),
  duck: (to, hold) => engine.duck(to, hold),
  say: (line) => {
    if (line && visuals.voiceVolume > 0 && !visuals.focusMode) barks.play(line);
  },
  broken: (id) => {
    const src = NAME_CALLOUT_SRCS[id];
    if (src && barks.enabled) engine.brokenLine(resolveAsset(src), visuals.voiceVolume / 100);
  },
  window: (channel, cast, delay) => {
    if (channel === 'static') pip.hijack(cast);
    else if (cast) pip.show(channel, cast, delay);
  },
};
const versusFx = new VersusEffects(effectHost);
const tourFx = new TourEffects(effectHost);
renderer.backWall = (scene) => {
  if (online?.inMatch) versusFx.show.wall(scene);
};

/** Between the notes and the end of a versus song or Tour stop. */
function effectsFrame(now: number, chartTime: number): void {
  if (!versusFx.running && !tourFx.show.running) return;
  if (game.status !== 'playing') {
    versusFx.show.hide();
    tourFx.show.hide();
    return;
  }
  const first = trackMeta(trackId).firstBeatOffset;
  if (tour?.inSong) tour.effects(now, chartTime, songEnd(game.notes), game.bpm, first);
  else if (online?.inMatch) versusFx.frame(now, chartTime, game.bpm, first, songEnd(game.notes));
}

/** The free part of the row above the board on a phone, and the rival's panel beside it on a wide screen. */
function pipSpot(): PipSpot | null {
  const board = stage.getBoundingClientRect();
  const under = [...document.querySelectorAll<HTMLElement>('.ph-hud, .tour-hud')].filter((el) => el.offsetParent !== null).map((el) => el.getBoundingClientRect().top);
  return placePip({
    view: window.innerWidth,
    board,
    floor: online?.panelTops[1] ?? null,
    row: { left: 16 + comboEl.parentElement!.getBoundingClientRect().right, right: must<HTMLElement>('pause-btn').getBoundingClientRect().left, bottom: Math.min(board.top, ...under) },
  });
}

function pipFrame(now: number, dt: number, chartTime: number, beatBpm: number, first: number): void {
  crew.ceiling = pip.ceiling;
  const row = pip.inRow ? '1' : '0';
  if (app.dataset.pip !== row) app.dataset.pip = row;
  if (game.status !== 'playing') {
    if (game.status === 'paused') pip.rest();
    else pip.stop();
    return;
  }
  pip.frame({
    now,
    dt,
    beat: ((chartTime - first) * beatBpm) / 60,
    combo: game.score.combo,
    look: visuals.look,
    still: effectHost.calm(),
    taken: versusFx.show.taken || tourFx.show.taken || comboCutinCanvas.isActive,
    spot: pipSpot,
    pose: () => renderer.poseNow,
  });
}

const onlineHost: OnlineGameHost = {
  fx: versusFx,
  callout: playVersusCallout,
  stopCallout: stopVersusCallout,
  names: speakNames,
  leaveRoom,
  readyLine() {
    const ready = menuLineVocal('menu-ready');
    if (!ready) return;
    readyLineAt = performance.now();
    barks.play(ready);
  },
  stopReadyLine() {
    if (performance.now() - readyLineAt < 2000) barks.stopLine();
  },
  selection: () => ({ trackId, difficulty }),
  focus: () => visuals.focusMode,
  laneKeys: () => visuals.keybinds,
  battle: {
    prepare: (settings) => battle!.prepareOnline(settings.difficulty),
    start: (match) => battle!.startOnline(match),
    hear: (events) => battle!.hear(events),
    hearScore: (score) => battle!.hearScore(score),
    retell: () => battle!.retell(),
    rivalAway: (away) => battle!.rivalAway(away),
    rivalLeft: () => battle!.rivalLeft(),
    stepHidden: () => battle!.stepHidden(),
    stats: () => battle!.stats(),
    close: () => battle?.close(),
  },
  character: () => characterId,
  setCharacter: (id) => selectCharacter(id, true),
  async prepare(settings) {
    const held = onlineHeld ?? {
      mode,
      trackId,
      difficulty,
      visuals: {
        autoPlay: visuals.autoPlay,
        practiceRate: visuals.practiceRate,
        noFail: visuals.noFail,
        roomyTiming: visuals.roomyTiming,
        showGhost: visuals.showGhost,
        duoMode: visuals.duoMode,
      },
      abLoop,
    };
    onlineHeld = held;
    Object.assign(visuals, { autoPlay: false, practiceRate: 1, noFail: false, roomyTiming: false, showGhost: false, duoMode: 'auto' });
    abLoop = { ...EMPTY_AB_LOOP };
    game.noFail = false;
    game.roomy = false;
    renderer.duoDisabled = true;
    if (!roomNow()) stopTrackPreview();
    const id = normalizeTrackId(settings.trackId);
    setMode('synth');
    selectTrack(id);
    setDifficulty(settings.difficulty);
    selectCharacter(characterId, true);
    syncPracticeUi();
    const meta = trackMeta(id);
    // Everyone must build the same chart, so a missing vocal chart is an error here, not a fallback.
    if (meta.chartSrc && !vocalChartCache.has(id)) {
      const response = await fetch(resolveAsset(meta.chartSrc));
      const data = (await response.json()) as VocalChartFileRaw;
      if (!data?.difficulties) throw new Error('Chart unavailable');
      vocalChartCache.set(id, data);
    }
    if (!(await engine.whenReady(resolveAsset(meta.audioSrc)))) throw new Error('Song unavailable');
  },
  start() {
    leaveRoom();
    engine.resume();
    startSynth();
    app.dataset.online = '1';
    pauseBtn.textContent = 'Leave match';
  },
  moves: () => visuals.swipeNotes,
  stats: () => ({
    score: game.score.score,
    accuracy: judgedCount(game.score) > 0 ? accuracyOf(game.score) : 0,
    combo: game.score.combo,
    maxCombo: game.score.maxCombo,
    groove: game.score.groove,
  }),
  beat: () => Math.max(0, (currentChartTime() * (game.bpm || 120)) / 60),
  restore() {
    const held = onlineHeld;
    if (!held) return;
    delete app.dataset.online;
    quitToMenu();
    Object.assign(visuals, held.visuals);
    abLoop = held.abLoop;
    game.noFail = held.visuals.noFail;
    game.roomy = held.visuals.roomyTiming;
    renderer.duoDisabled = false;
    selectTrack(held.trackId);
    setDifficulty(held.difficulty);
    setMode(held.mode);
    selectCharacter(characterId, true);
    syncPracticeUi();
    onlineHeld = null;
    save();
  },
  toast,
};

const relay = relayUrl(window.location.hostname, import.meta.env.VITE_VERSUS_RELAY);
const onlineBtn = must<HTMLButtonElement>('online-btn');
if (relay) {
  online = new OnlineVersus(onlineHost, relay);
  onlineBtn.hidden = false;
  onlineBtn.addEventListener('click', () => {
    onlineBtn.blur();
    barks.unlockCallouts();
    online?.open();
  });
  const scores = new Scores(relay, calloutStore);
  scoresPage = new ScoresPage(scoresRoot, scores, {
    toast,
    bust: (id) => resolveAsset(`ui/menu/bust-${id}.webp`),
    closed: () => {
      if (screen !== 'menu') return;
      stageMenu?.sync();
      resumeMenuMusic();
    },
  });
  scoreLine = new ScoreLine(must<HTMLElement>('results-board'), scores, () => scoresPage?.open(trackId, difficulty));
  playerCharts = new PlayerCharts(relay, scores);
  chartsPage = new PlayerChartsPage(chartsRoot, playerCharts, {
    toast,
    best: (row, level) => personalBests[pbKey(guestId(row) as unknown as TrackId, level)]?.grade ?? '',
    make: () => ownSongs?.open(),
    play: (row, chart, at, level) => {
      const base = row.track as TrackId;
      const meta = trackMeta(base);
      const id = guestId({ id: row.id, at });
      guestChart = { row, back: { track: trackId, level: difficulty } };
      // Notes are counted in beats, so they follow the song's timing as this version of the game has it.
      ownSongs?.host({
        v: 1, id, title: meta.title, artist: `Chart by ${row.name}`, file: '', size: 0, duration: meta.duration, bpm: meta.bpm, offset: meta.firstBeatOffset,
        steadiness: 1, preview: [...(meta.chorusPreview ?? [0, 20] as const)], hits: packHits(buildTrack(base).accents), charts: chart.charts, base, added: at,
      });
      if (mode !== 'synth') setMode('synth');
      selectTrack(id as unknown as TrackId);
      setDifficulty(level);
      playBtn.click();
    },
    closed: () => {
      if (screen !== 'menu') return;
      stageMenu?.sync();
      resumeMenuMusic();
    },
  });
  makerLine = new MakerLine(must<HTMLElement>('results-board'), playerCharts, { toast, reported: (id) => chartsPage?.forget(id) });
}

// ==================== Local split-screen (staged) ====================
/** Loads a song and its chart for a match on this device, with the player's own settings held until restore(). */
async function prepareVersusSong(id: string, level: Difficulty): Promise<SplitChart> {
  engine.unlock();
  await onlineHost.prepare({ trackId: id, difficulty: level });
  const track = buildTrack(trackId);
  const vocal = vocalChartCache.get(trackId);
  const parsed = vocal ? parseVocalChartNotes(vocal, difficulty) : [];
  const notes = parsed.length > 0 ? parsed : builtInNotes(track, difficulty) ?? chartFromAccents(track.accents, difficulty, `synth:${track.id}`, track.bpm, paceFrom(track));
  engine.stop();
  return { title: track.title, notes, bpm: track.bpm, duration: track.duration, firstBeatOffset: trackMeta(trackId).barOffset };
}
const localSplitHost: SplitHost = {
  character: () => characterId,
  selection: () => ({ trackId, difficulty, title: trackMeta(trackId).title }),
  async prepare() {
    const chart = await prepareVersusSong(trackId, difficulty);
    return { ...chart, notes: withSwipes(chart.notes, chart.bpm, `synth:${trackId}`, trackMeta(trackId).firstBeatOffset, false) };
  },
  flick: (flick, chain) => engine.flick(flick, chain),
  glide: (step, lane) => engine.glide(step, lane),
  windUp: (amount) => engine.windUp(amount),
  leaveRoom,
  count: (step, delaySec) => barks.scheduleCallout(countdownVocal(step), delaySec),
  stopCount: () => barks.cancelCallouts(),
  names: speakNames,
  play() {
    engine.resume();
    engine.setPlaybackRate(1);
    engine.playFile(resolveAsset(trackMeta(trackId).audioSrc));
  },
  time: () => engine.songTime() + offsetMs / 1000,
  pause: () => engine.pause(),
  resume: () => engine.resumePlayback(),
  sound: (name, lane, empty) => engine.accent(name, lane, empty),
  visuals: () => renderer.getSettings(),
  songOver: () => engine.fadeOutFile(1.4),
  restore: () => {
    onlineHost.restore();
    // Leaving from the pause panel finds the audio clock stopped, and the menu music needs it.
    void engine.wake().then(resumeMenuMusic);
  },
  callout: playVersusCallout,
  stopCallout: stopVersusCallout,
  toast,
  fx: versusFx,
};
let localSplit: LocalSplit | null = null;
let battle: BattleMode | null = null;
const localBtn = must<HTMLButtonElement>('local-btn');
// Two players on one keyboard, so this one needs a wide screen.
if (window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) {
  localSplit = new LocalSplit(localSplitHost);
  (window as unknown as { __fourbeatSplit?: LocalSplit }).__fourbeatSplit = localSplit; // desktop checks
  localBtn.hidden = false;
  localBtn.addEventListener('click', () => {
    localBtn.blur();
    barks.unlockCallouts();
    localSplit?.open();
  });
}

// ==================== Battle against the computer ====================
battle = new BattleMode({
  character: () => characterId,
  difficulty: () => difficulty,
  prepare: prepareVersusSong,
  play(from) {
    engine.resume();
    engine.setPlaybackRate(1);
    engine.playFile(resolveAsset(trackMeta(trackId).audioSrc), from);
  },
  time: localSplitHost.time,
  pause: localSplitHost.pause,
  resume: localSplitHost.resume,
  seek: (time) => engine.seekTo(time),
  wake: () => engine.wake(),
  offset: () => offsetMs / 1000,
  hit: localSplitHost.sound,
  flick: (flick, chain) => engine.flick(flick, chain),
  cue: (name, step) => engine.battle(name, step),
  visuals: localSplitHost.visuals,
  songOver: localSplitHost.songOver,
  restore: localSplitHost.restore,
  callout: playVersusCallout,
  stopCallout: stopVersusCallout,
  names: speakNames,
  leaveRoom,
});
const battleBtn = must<HTMLButtonElement>('battle-btn');
battleBtn.addEventListener('click', () => {
  battleBtn.blur();
  engine.unlock();
  barks.unlockCallouts();
  battle?.open();
});
(window as unknown as { __fourbeatBattle?: BattleMode }).__fourbeatBattle = battle; // scripted checks

// ==================== Tour mode (roguelike) =============
let duoPickBeforeTour: DuoPairId | null = null;
let characterBeforeTour: CharacterId | null = null;
let tourPrepare = 0;
const tourHost: TourHost = {
  character: () => characterId,
  difficulty: () => difficulty,
  outfit: (id) => equippedOutfitFor(cosmetics, id),
  async prepare(stop) {
    if (characterBeforeTour === null) {
      characterBeforeTour = characterId;
      duoPickBeforeTour = duoPick;
    }
    const ticket = ++tourPrepare;
    // Same borrowing as versus: assists off, the player's own settings held until restore().
    await onlineHost.prepare({ trackId: stop.trackId, difficulty: stop.difficulty });
    if (ticket !== tourPrepare) return; // left the tour while the song was loading
    if (onlineHeld?.visuals.duoMode === 'solo') visuals.duoMode = 'solo'; // a guest still lends her power
    renderer.setSettings(drawnVisuals(visuals));
    const pair = stop.guest ? (DUO_PAIR_LIST.find((id) => duoIncludesCharacter(id, stop.lead) && duoIncludesCharacter(id, stop.guest!)) ?? null) : null;
    duoPick = pair;
    renderer.duoDisabled = pair === null;
    selectCharacter(stop.lead, true);
    // Each stop is a night in the hall of the dancer whose song it is.
    const hall = trackMeta(stop.trackId).jacket;
    renderer.setVenue(hall === stop.lead ? null : hall);
  },
  start(section, rules) {
    songSection = section;
    game.rules = rules;
    leaveRoom();
    engine.resume();
    startSynth();
  },
  outcome: () => ({
    score: game.score.score,
    accuracy: judgedCount(game.score) > 0 ? accuracyOf(game.score) : 0,
    maxCombo: game.score.maxCombo,
    misses: game.score.miss,
    strays: game.score.stray ?? 0,
    perfects: game.score.perfect,
    combo: game.score.combo,
    groove: game.score.groove,
    failed: game.failed,
  }),
  stopSong() {
    quitToMenu();
    songSection = null;
    game.rules = null;
  },
  restore() {
    tourPrepare += 1;
    renderer.setVenue(null);
    songSection = null;
    game.rules = null;
    const lead = characterBeforeTour;
    const pair = duoPickBeforeTour;
    characterBeforeTour = null;
    duoPick = pair;
    if (lead) characterId = lead;
    onlineHost.restore();
    if (pair) saveDuoPick(pair);
  },
  unlockOutfit(id) {
    const outfit = ALT_OUTFITS[id];
    if (cosmetics.unlocked.includes(outfit.id)) return null;
    cosmetics = { ...cosmetics, unlocked: [...cosmetics.unlocked, outfit.id] };
    saveCosmetics(cosmetics);
    renderStreakAndCosmeticsUi();
    return outfit.name;
  },
  act: (act) => {
    renderer.stageAct = act;
  },
  musicFade: (level) => engine.setMusicVolume(visuals.musicVolume * level),
  toast,
  names: speakNames,
  callout: playVersusCallout,
  fx: tourFx,
  unlockAudio() {
    engine.unlock();
    engine.resume();
    barks.unlock();
    barks.unlockCallouts();
  },
};
tour = new TourMode(tourHost, app);
const tourBtn = must<HTMLButtonElement>('tour-btn');
tourBtn.addEventListener('click', () => {
  if (tutorial || online?.active || localSplit?.active || battle?.active) return;
  tourBtn.blur();
  engine.unlock();
  tour?.open();
});
window.addEventListener('pagehide', () => tour?.checkpoint());

// ==================== Move demo ====================
function leaveMoveTrial(accuracy: number | null): void {
  const trial = moveTrial;
  moveTrial = null;
  onlineHost.restore();
  songSection = null;
  if (trial) moveDemo?.back(trial.id, trial.style, accuracy);
}

if (import.meta.env.VITE_MOVE_DEMO) {
  void import('./menu/move-demo').then(({ MoveDemo: Demo }) => {
    moveDemo = new Demo({
      title: (id) => trackMeta(id).title,
      timing: (done) => {
        stopTrackPreview();
        timingSetup.ask(done);
      },
      async play(loop, level, style) {
        engine.unlock();
        engine.resume();
        barks.unlock();
        wantSongAssets();
        characterId = loop.id.split('-')[0] as CharacterId;
        await onlineHost.prepare({ trackId: loop.id, difficulty: level });
        const meta = trackMeta(loop.id);
        const bar = 240 / meta.bpm;
        moveTrial = { id: loop.id, style };
        const first = meta.firstBeatOffset + (firstBarStep(loop.id) / 16) * bar;
        songSection = { start: first + loop.bars[0] * bar, end: first + loop.bars[1] * bar };
        leaveRoom();
        engine.resume();
        startSynth();
        toast(style === 'new' ? 'New moves' : 'Current moves');
      },
    }, app);
    stopTrackPreview();
  });
}

// ==================== Tutorial ====================
const tutorialPanel = new TutorialPanel(must<HTMLElement>('tutorial-panel'), pads);
const tutorialBtn = must<HTMLButtonElement>('tutorial-btn');
const tutorialPlay = must<HTMLButtonElement>('tutorial-play');

function syncTutorialBadge(): void {
  must<HTMLElement>('tutorial-new').hidden = tutorialDone() || Object.keys(personalBests).length > 0;
}

async function openTutorial(): Promise<void> {
  if (tutorial || tour?.active || online?.active || localSplit?.active || battle?.active || game.status !== 'idle') return;
  const session: TutorialSession = { coach: null };
  tutorial = session;
  tutorialBtn.disabled = true;
  engine.resume();
  barks.unlock();
  try {
    // Borrowed settings are never saved, and quitToMenu() puts them back.
    await onlineHost.prepare({ trackId: TUTORIAL_TRACK, difficulty: 'chill' });
    if (tutorial === session) beginTutorialRun();
  } catch {
    if (tutorial === session) quitToMenu();
    toast('The tutorial song did not load. Check your connection and try again.');
  } finally {
    tutorialBtn.disabled = false;
  }
}

function beginTutorialRun(): void {
  if (!tutorial) return;
  visuals.noFail = true;
  app.dataset.tutorial = '1';
  tutorialPanel.open(IDOL_PROFILES[characterId].portrait);
  startSynth();
  game.noFail = true;
  // The first lesson has no notes, so it needs no 3, 2, 1.
  barks.cancelCallouts();
  finishIntroHold();
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const meta = trackMeta(trackId);
  tutorial.coach = new TutorialCoach({
    time: currentChartTime,
    bpm: meta.bpm,
    firstBeat: meta.barOffset,
    duration: meta.duration,
    setNotes: (notes) => game.replaceNotes(notes),
    samples: () => game.hitSamples,
    score: () => game.score,
    setGroove: (value) => {
      game.score.groove = value;
    },
    seek: (time) => engine.seekTo(time),
    tapFx: (lane) => {
      engine.accent('perfect', lane, false);
      renderer.impact(lane, 'perfect', game.score.groove);
      renderer.strike('perfect', lane, 1, performance.now());
    },
    keys: () => (touch ? null : visuals.keybinds.map(formatKeyLabel)),
    controller: () => gamepadConnected,
    holds: !holdsAsTaps(),
    judgeWord: (name) => judgeDisplayText(name, characterId).toUpperCase(),
    onDone: () => {
      markTutorialDone();
      syncTutorialBadge();
      if (tutorial?.coach) tutorialPanel.paint(tutorial.coach.view());
      tutorialPlay.focus();
    },
  });
  tutorialPanel.paint(tutorial.coach.view());
}

tutorialBtn.addEventListener('click', () => void openTutorial());
must<HTMLButtonElement>('tutorial-skip').addEventListener('click', () => {
  if (game.status === 'playing') tutorial?.coach?.skip();
  blurFocus();
});
tutorialPlay.addEventListener('click', () => {
  quitToMenu();
  setMode('synth');
  setDifficulty('chill');
  void onPlay();
});
must<HTMLButtonElement>('tutorial-again').addEventListener('click', () => restartTrack());
must<HTMLButtonElement>('tutorial-exit').addEventListener('click', () => quitToMenu());

/** An invite link: open the friend's room, and clear the address so a reload does not join again. */
function openInviteLink(): boolean {
  const code = inviteCode(window.location.hash);
  if (!code) return false;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  if (!online) toast('Online versus is not available here.');
  else if (tutorial || tour?.active || localSplit?.active || ownSongs?.isOpen || scoresPage?.isOpen || chartsPage?.isOpen || timingSetup.open || screen !== 'menu') toast(`Finish here first, then join room ${code} from Online versus.`);
  else {
    stopTrackPreview();
    online.openInvite(code);
  }
  return true;
}

window.addEventListener('hashchange', () => {
  if (openInviteLink()) return;
  if (screen === 'menu' && ownSongs?.offer(window.location.hash)) {
    stopTrackPreview();
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } else applyUrlHashParams();
});

// ==================== Stage menu ====================
must<HTMLElement>('sm-ticker').append(tickerTopEl);
tickerTopEl.classList.add('in-header');
const wantedTrack = savedTrack();
loadPrefs();
stageMenu = new StageMenu({
  app,
  stage,
  state: () => ({ mode, trackId, character: characterId, difficulty, visuals, previewing: previewingTrack !== null, menuMusic }),
  best: (id) => personalBests[pbKey(id, difficulty)],
  ownSongs: ownIds,
  pickOwn,
  openOwn: () => {
    if (tutorial || online?.active || localSplit?.active || battle?.active) return;
    ownSongs?.open();
  },
  openBackup: () => backupPanel?.open(),
  openScores: () => {
    if (tutorial || online?.active || localSplit?.active || battle?.active) return;
    scoresPage?.open(trackId, difficulty);
  },
  openCharts: () => {
    if (tutorial || online?.active || localSplit?.active || battle?.active) return;
    chartsPage?.open();
  },
  beat: menuBeat,
  levels: (count) => engine.previewLevels(count),
  hitLine: () => renderer.hitLine,
  setMenuMusic,
  covered: menuCovered,
  resolveAsset,
});
/** One of the player's own files is being heard, so the room keeps quiet. */
let ownPlaying = false;
backupPanel = new BackupPanel(app, { toast });
ownSongs = new OwnSongs(ownRoot, {
  play: (url, from, rate = 1) => {
    ownPlaying = true;
    leaveRoom();
    engine.setPlaybackRate(clampPracticeRate(rate));
    engine.playFile(url, from);
  },
  stop: () => {
    ownPlaying = false;
    engine.stop();
    engine.setPlaybackRate(1);
  },
  tick: (lane) => engine.editTick(lane),
  flick: (flick) => engine.flick(flick, 1),
  lanes: () => laneColors(visuals),
  keys: () => visuals.keybinds,
  late: () => offsetMs / 1000,
  level: () => difficulty,
  shipped: (id) => resolveAsset(trackMeta(id).audioSrc),
  test: (id, level, from) => {
    selectTrack(id);
    setDifficulty(level);
    stopTrackPreview();
    chartTest = { id, from };
    songSection = { start: Math.max(0, from - 2), end: trackMeta(id).duration };
    engine.resume();
    startSynth();
  },
  changed: (id, level) => {
    const key = pbKey(id, level);
    if (!personalBests[key]) return;
    const { [key]: _old, ...others } = personalBests;
    personalBests = others;
    savePersonalBests(personalBests);
  },
  songTime: () => engine.songTime(),
  click: (at, strong) => engine.clickAt(at, strong),
  unlock: () => {
    engine.unlock();
    engine.resume();
  },
  setTracks: (tracks) => {
    setOwnTracks(tracks);
    stageMenu?.sync();
  },
  pick: (id) => {
    if (mode !== 'synth') setMode('synth');
    selectTrack(id);
  },
  start: (id) => {
    if (mode !== 'synth') setMode('synth');
    selectTrack(id);
    playBtn.click();
  },
  dropped: (id) => {
    if (trackId === id) selectTrack('neon-01');
  },
  closed: () => {
    ownPlaying = false;
    stageMenu?.sync();
    resumeMenuMusic();
  },
  toast,
  post: playerCharts && {
    name: () => playerCharts!.name,
    send: async (chart) => {
      try {
        return (await playerCharts!.post(chart)) ? 'Posted. It replaced your earlier chart for this song.' : 'Posted. Your chart is in Player charts now.';
      } catch (error) {
        return whyChart(error);
      }
    },
  },
});
openInviteLink();
void ownSongs.ready.then(() => {
  if (online?.active) return;
  if (ownSongs?.offer(window.location.hash)) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return;
  }
  // The saved pick was one of these, and they only arrive after the menu is up.
  if (ownSongs?.get(wantedTrack) && screen === 'menu' && !tour?.active && !tutorial) {
    selectTrack(wantedTrack as TrackId);
    if (previewingTrack) startTrackPreview(trackId);
  }
});
for (const type of ['dragover', 'dragleave', 'drop'] as const) {
  window.addEventListener(type, (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const over = type === 'dragover' && screen === 'menu';
    document.documentElement.classList.toggle('own-drop', over);
    if (type === 'drop' && (menuIsFront() || ownSongs?.isOpen)) {
      stopTrackPreview();
      void ownSongs?.addFiles([...event.dataTransfer.files].filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)));
    }
  });
}
renderer.behindDancer = (ctx, x, y, size, mix) => stageMenu?.drawBehindDancer(ctx, x, y, size, mix);
startLoop();
renderer.resize();
registerShell();

function registerShell(): void {
  if (!('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL || './';
  const url = new URL('sw.js', new URL(base, window.location.href)).href;
  // The offline copy is about 12 MB, so it waits until the game itself has loaded.
  if (!navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', keepLoadedFiles, { once: true });
  }
  const register = (): void => void window.setTimeout(() => void navigator.serviceWorker.register(url).catch(() => undefined), 4000);
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/**
 * On a first visit the menu loads before the service worker takes over, so its pictures and fonts
 * were never stored. Asking again hands them over from the browser's own cache.
 */
function keepLoadedFiles(): void {
  for (const { name } of performance.getEntriesByType('resource')) {
    const url = new URL(name);
    const sheet = url.host === 'fonts.googleapis.com';
    const ours = url.origin === location.origin && /\.(png|webp|json)$/.test(url.pathname);
    if (ours || sheet || url.host === 'fonts.gstatic.com') {
      void fetch(name, { cache: 'force-cache', mode: sheet ? 'no-cors' : 'cors' }).catch(() => undefined);
    }
  }
}

// ==================== Fourbeat v13.1 Wiring ====================

function loadSavedPlaylistsFromKey(key: string): SavedPlaylist[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPlaylist =>
        Boolean(item) && typeof item.id === 'string' && typeof item.label === 'string' && typeof item.url === 'string',
    );
  } catch {
    return [];
  }
}

function saveScPlaylists(): void {
  try {
    localStorage.setItem('fourbeat-sc-playlists-v1', JSON.stringify(scPlaylists));
  } catch {
    /* ignore */
  }
}

function renderScFavorites(): void {
  scFavList.innerHTML = '';
  if (scPlaylists.length === 0) return;
  for (const fav of scPlaylists) {
    const chip = document.createElement('div');
    chip.className = 'yt-fav-chip';
    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'yt-fav-load';
    loadBtn.textContent = fav.label;
    loadBtn.title = fav.url;
    loadBtn.addEventListener('click', () => {
      scUrl.value = fav.url;
      void loadSoundCloudFromInput();
    });
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'yt-fav-del';
    delBtn.setAttribute('aria-label', `Remove ${fav.label}`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      scPlaylists = removeSavedPlaylist(scPlaylists, fav.id);
      saveScPlaylists();
      renderScFavorites();
    });
    chip.append(loadBtn, delBtn);
    scFavList.appendChild(chip);
  }
}

function currentScTarget(): ScTarget | null {
  const raw = scUrl.value.trim();
  if (scResolvedTarget && scResolvedTarget.input === raw) return scResolvedTarget.target;
  return parseSoundCloudAny(raw);
}

function showScError(message: string): void {
  scError.textContent = message;
  scError.hidden = false;
  toast(message);
}

/**
 * v14.1: resolve on.soundcloud.com/<token> mobile share links client-side via
 * SoundCloud oEmbed into the canonical api.soundcloud.com/tracks|playlists/<id>.
 * Permalink / m.soundcloud.com inputs are also upgraded to the canonical ID when
 * oEmbed answers, so short links and canonical links share saved BPM/offset.
 * Never throws.
 */
async function resolveScTargetFromInput(): Promise<ScTarget | null> {
  const raw = scUrl.value.trim();
  if (scResolvedTarget && scResolvedTarget.input === raw) return scResolvedTarget.target;
  const short = normalizeShortSoundCloudUrl(raw);
  const direct = short ? null : parseSoundCloudAny(raw);
  if (!short && !direct) return null;
  if (direct && /^https:\/\/api\.soundcloud\.com\//.test(direct.url)) return direct;
  const seq = ++scResolveSeq;
  if (short) toast('Resolving SoundCloud share link…');
  const { target, error } = await resolveSoundCloudViaOEmbed(short ?? direct!.url);
  if (seq !== scResolveSeq || scUrl.value.trim() !== raw) return target ?? direct;
  if (target) {
    scResolvedTarget = { input: raw, target };
    return target;
  }
  if (short) {
    showScError(error ?? "That SoundCloud share link couldn't be resolved.");
    return null;
  }
  // oEmbed unavailable for a normal permalink: fall back to the permalink itself.
  return direct;
}

/** What the SoundCloud player holds, and the link it came from. */
let scLoaded: { input: string; target: ScTarget } | null = null;

async function loadSoundCloudFromInput(): Promise<void> {
  const raw = scUrl.value.trim();
  if (detectExternalSource(raw) === 'youtube') {
    ytUrl.value = raw;
    setMode('youtube');
    await loadFromInput();
    return;
  }
  if (normalizeShortSoundCloudUrl(raw)) {
    scCard.hidden = false;
    scError.hidden = true;
  }
  let target: ScTarget | null = null;
  try {
    target = await resolveScTargetFromInput();
  } catch {
    target = null;
  }
  if (!target) {
    if (!normalizeShortSoundCloudUrl(raw)) toast('Paste a public soundcloud.com track, /sets/ playlist, or on.soundcloud.com share link.');
    return;
  }
  scSkipGuard.reset();
  scCard.hidden = false;
  scError.hidden = true;
  try {
    await sc.ensure(target);
    scLoaded = { input: raw, target };
    toast(target.kind === 'playlist' ? 'SoundCloud playlist ready' : 'SoundCloud track ready');
  } catch {
    /* error banner already visible */
  }
}

async function startSoundCloud(): Promise<void> {
  // Already loaded: go straight to play(), because waiting for a lookup would use up the tap.
  let target: ScTarget | null = scLoaded?.input === scUrl.value.trim() ? scLoaded.target : null;
  try {
    target ??= await resolveScTargetFromInput();
  } catch {
    target = null;
  }
  if (!target) {
    if (!normalizeShortSoundCloudUrl(scUrl.value)) toast('Paste a public soundcloud.com track, /sets/ playlist, or on.soundcloud.com share link.');
    return;
  }
  scCard.hidden = false;
  try {
    if (!sc.sameTarget(target)) await sc.ensure(target);
    scLoaded = { input: scUrl.value.trim(), target };
  } catch {
    return;
  }
  renderer.resetRun();
  syncTracker.reset();
  syncBadge.hidden = true;
  results.hidden = true;
  pauseLayer.hidden = true;
  visualsModal.hidden = true;
  pauseBtn.textContent = '❚❚ Pause';
  setScreen('play');
  sc.seekZero();
  sc.play();
  beginSoundCloudChart(sc.trackKey || target.canonicalKey, sc.duration() || 120);
  beginIntroHold();
  blurFocus();
}

scLoad.addEventListener('click', () => void loadSoundCloudFromInput());
scUrl.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  void loadSoundCloudFromInput();
});
scSaveFav.addEventListener('click', () => {
  void (async () => {
    let target: ScTarget | null = null;
    try {
      target = await resolveScTargetFromInput();
    } catch {
      target = null;
    }
    if (!target) {
      if (!normalizeShortSoundCloudUrl(scUrl.value)) toast('Paste a valid SoundCloud URL before saving.');
      return;
    }
    const label = scFavLabel.value.trim() || sc.title || (target.kind === 'playlist' ? 'SoundCloud Playlist' : 'SoundCloud Track');
    scPlaylists = addSavedPlaylist(scPlaylists, label, target.url);
    saveScPlaylists();
    scFavLabel.value = '';
    renderScFavorites();
    toast(`Saved "${label}"`);
  })();
});
scPrev.addEventListener('click', () => {
  if (sc.isPlaylist) sc.prev();
});
scNext.addEventListener('click', () => {
  if (sc.isPlaylist) sc.next();
});
scPlay.addEventListener('click', () => {
  if (sc.isPlaying()) sc.pause();
  else sc.play();
});
renderScFavorites();

// ============================================================================
// v15 Part 5: Strictly SILENT Borderless Animated Arcade Combo Cut-Ins
// ============================================================================
/** Detach first: clearing src raises another error event, which would run the handlers forever. */
function discardImage(img: HTMLImageElement): void {
  img.onload = img.onerror = null;
  img.src = '';
}

function releaseResidentCutinStrip(): void {
  if (residentCutinImg) {
    discardImage(residentCutinImg);
    residentCutinImg = null;
  }
  residentCutinKey = '';
  residentCutinUrl = '';
  residentCutinDecoded = Promise.resolve();
}


/** Decodes the strip fully, then draws it once offscreen so its first visible draw uploads nothing. */
function decodeThenWarm(img: HTMLImageElement, key: string | null): Promise<void> {
  const warm = () => {
    if (key !== null && residentCutinKey !== key) return;
    comboCutinCanvas.warmTexture(img);
    warmImageOffscreen(img);
  };
  if (typeof img.decode !== 'function') {
    warm();
    return Promise.resolve();
  }
  return img.decode().then(warm, warm);
}

let cutinWarmCanvas: HTMLCanvasElement | null = null;
function warmImageOffscreen(img: HTMLImageElement): void {
  if (!img.complete || img.naturalWidth < 2) return;
  try {
    const canvas = (cutinWarmCanvas ||= document.createElement('canvas'));
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.globalAlpha = 0.01;
    ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, 4, 4);
  } catch {
    /* ignore */
  }
}

/**
 * Before play: make sure the selected character's cut-in strip is fetched, decoded and warmed.
 * Resolves when ready or after timeoutMs. Never rejects and never blocks the start.
 */
function ensureCutinReadyBeforePlay(timeoutMs = 6000): Promise<void> {
  scheduleCutinStripPreload(characterId, equippedOutfitFor(cosmetics, characterId));
  warmCutinFallbackPortrait(characterId);
  const fallback = residentCutinFallbackImg;
  const waits: Promise<unknown>[] = [residentCutinDecoded];
  if (fallback && typeof fallback.decode === 'function') waits.push(fallback.decode().then(() => warmImageOffscreen(fallback), () => undefined));
  return settleWithin(waits, timeoutMs);
}

/** Selected characters' crowd, duo and cut-in assets, decoded and warmed before the song starts. */
function preloadSessionBeforePlay(): void {
  // Deferred a microtask: the boot-time character selection runs before the cut-in state below is initialised.
  queueMicrotask(() => {
    if (!songAssetsWanted) return;
    void renderer.preloadSessionAssets();
    void ensureCutinReadyBeforePlay();
  });
}

function scheduleCutinStripPreload(id: CharacterId, outfit: 'default' | 'alt'): void {
  const key = `${id}:${outfit}`;
  if (residentCutinKey === key && residentCutinUrl) return;
  const run = () => {
    if (characterId !== id) return;
    releaseResidentCutinStrip();
    residentCutinKey = key;
    const candidates = cutinStripCandidates(id, outfit);
    let idx = 0;
    const tryNext = () => {
      if (residentCutinKey !== key || idx >= candidates.length) return;
      const url = resolveAsset(candidates[idx++]!);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (residentCutinKey !== key) {
          discardImage(img);
          return;
        }
        if (img.naturalWidth >= 1000 && img.naturalHeight >= 256) {
          residentCutinImg = img;
          residentCutinUrl = url;
          residentCutinDecoded = decodeThenWarm(img, key);
        } else {
          discardImage(img);
          tryNext();
        }
      };
      img.onerror = () => {
        discardImage(img);
        tryNext();
      };
      img.src = url;
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    };
    tryNext();
  };
  // v15.1.4: start fetch + decode immediately (never defer, never wait for combo 50).
  run();
}

/** v15.1.5: Preload fallback portrait image off-DOM so canvas cut-in never mutates DOM. */
function warmCutinFallbackPortrait(id: CharacterId): void {
  const src = resolveAsset(portraitSrc(id));
  if (residentCutinFallbackImg && residentCutinFallbackImg.src === src) return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    residentCutinFallbackImg = img;
    void decodeThenWarm(img, null);
  };
  img.src = src;
  if (typeof img.decode === 'function') img.decode().catch(() => {});
}

function hideComboCheer(): void {
  if (comboCheerTimer) {
    window.clearTimeout(comboCheerTimer);
    comboCheerTimer = 0;
  }
  comboCutinCanvas.hide();
}

function zipOutComboCheer(): void {
  if (!comboCutinCanvas.isActive) return;
  comboCutinCanvas.zipOut(performance.now());
}

/** v15.1.5: Zero-hitch 60fps canvas combo cut-in (ZERO DOM mutations at combo 50!). */
function showSilentComboCheer(cheer: ComboCheerEvent): void {
  // Hard invariant: NEVER plays audio (cheer.silent === true)
  if (!cheer.silent) return;
  const meta = characterMeta(cheer.character);
  const still = reducedMotion();
  const isCompactUpscroll =
    window.innerWidth <= 960 && visuals.compactPlayUi && visuals.scrollDirection === 'upscroll';

  comboCutinCanvas.trigger(cheer, {
    primary: meta.primary,
    accent: meta.accent,
    stripImg: residentCutinImg,
    fallbackImg: residentCutinFallbackImg,
    dancerOpacity: visuals.dancerOpacity,
    focusMode: visuals.focusMode,
    calmBackground: calmOn(),
    reducedMotion: still,
    compactUpscroll: isCompactUpscroll,
    now: performance.now(),
  });
}

// ============================================================================
// v15 Results Victory Loop (Lazy-loaded 4-frame 512x512 animation, 8 fps)
// ============================================================================
function stopResultsVictoryLoop(evict: boolean): void {
  if (victoryLoopTimer) {
    window.clearInterval(victoryLoopTimer);
    victoryLoopTimer = 0;
  }
  if (evict && residentVictoryImgs.length > 0) {
    for (const img of residentVictoryImgs) img.src = '';
    residentVictoryImgs = [];
  }
}

function startResultsVictoryLoop(id: CharacterId, outfit: 'default' | 'alt'): void {
  stopResultsVictoryLoop(true);
  const urls = victoryFrameSrcs(id, outfit);
  resultsVictoryImg.src = portraitSrc(id);
  resultsVictoryImg.alt = `${characterMeta(id).name} victory pose`;
  if (urls.length === 0) return;

  const resolved = urls.map((u) => resolveAsset(u));
  residentVictoryImgs = resolved.map((src) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    return img;
  });

  const still = reducedMotion();
  let frameIdx = 0;
  const tick = () => {
    const img = residentVictoryImgs[frameIdx];
    if (img && img.complete && img.naturalWidth >= 2) {
      resultsVictoryImg.src = img.src;
    }
    if (!still) {
      frameIdx = (frameIdx + 1) % residentVictoryImgs.length;
    }
  };
  victoryLoopTimer = window.setInterval(tick, 125); // 8 fps = 500ms/cycle
}

// Opt-In Story Beats UI (Character Profile + Unlock Gallery)
const storyDialogue = createStoryDialogue(
  storyDialogueRoot,
  (beat) => {
    // Back to the beat list the player came from, on the same card.
    const list = cosmeticsModal.hidden ? idolStoryList : cosmeticsStories;
    list.querySelector<HTMLButtonElement>(`[data-story-beat="${beat.id}"]`)?.focus({ preventScroll: true });
  },
  // Spoken story line for the line on screen, only once that recording is delivered. Closing stops it.
  (beat, index) => {
    if (index === null) barks.stopLine();
    else {
      const spoken = storyLineVocal(beat.id, index);
      if (spoken) barks.play(spoken);
      else barks.stopLine();
    }
  },
);

function openStoryBeat(beat: StoryBeat): void {
  storyProgress = markStoryBeatRead(storyProgress, beat.id);
  saveStoryProgress(storyProgress);
  renderCharacterStoryBeats(characterId);
  renderStoryGallery();
  storyDialogue.open(beat);
}

function renderCharacterStoryBeats(id: CharacterId): void {
  storyNewDot.hidden = !hasUnseenStoryBeats(storyProgress, id);
  idolStoryList.innerHTML = '';
  const beats = storyBeatsForCharacter(id);
  for (const beat of beats) {
    const state = storyBeatBadgeState(storyProgress, beat.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'story-beat-card';
    btn.dataset.state = state;
    btn.dataset.storyBeat = beat.id;
    btn.disabled = state === 'locked';
    const label = state === 'new' ? 'NEW!' : state.toUpperCase();
    btn.innerHTML = `<span class="story-beat-head"><strong>Beat ${beat.index}: ${beat.title}</strong><span class="story-badge" data-badge="${state}">${label}</span></span><small>${state === 'locked' ? beat.unlockHint : beat.tag}</small>`;
    btn.addEventListener('click', () => {
      if (state === 'locked') return;
      openStoryBeat(beat);
    });
    idolStoryList.appendChild(btn);
  }
}

/** Whose stories the Unlocks page lists. */
let storyWho: CharacterId = characterId;
const storyCast = must<HTMLElement>('story-cast');
storyCast.innerHTML = CHARACTER_LIST.map(
  (id) => `<button type="button" data-story-who="${id}" aria-label="${characterMeta(id).name}"><img loading="lazy" src="${resolveAsset(`ui/menu/bust-${id}.webp`)}" alt="" /><i class="new-dot" hidden aria-hidden="true"></i></button>`,
).join('');
storyCast.addEventListener('click', (event) => {
  const who = (event.target as Element).closest<HTMLElement>('[data-story-who]')?.dataset.storyWho as CharacterId | undefined;
  if (!who) return;
  storyWho = who;
  renderStoryGallery();
});

function renderStoryGallery(): void {
  const fresh = (id: CharacterId): boolean => STORY_BEATS.some((beat) => beat.character === id && storyBeatBadgeState(storyProgress, beat.id) === 'new');
  for (const btn of storyCast.querySelectorAll<HTMLElement>('[data-story-who]')) {
    const id = btn.dataset.storyWho as CharacterId;
    btn.setAttribute('aria-pressed', String(id === storyWho));
    btn.querySelector<HTMLElement>('.new-dot')!.hidden = !fresh(id);
  }
  unlockTabs.mark('stories', CHARACTER_LIST.some(fresh));
  cosmeticsStories.innerHTML = '';
  for (const beat of STORY_BEATS.filter((each) => each.character === storyWho)) {
    const state = storyBeatBadgeState(storyProgress, beat.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'story-beat-card';
    btn.dataset.state = state;
    btn.dataset.storyBeat = beat.id;
    btn.disabled = state === 'locked';
    const label = state === 'new' ? 'NEW!' : state.toUpperCase();
    const who = characterMeta(beat.character).name;
    btn.innerHTML = `<span class="story-beat-head"><strong>${who} #${beat.index} · ${beat.title}</strong><span class="story-badge" data-badge="${state}">${label}</span></span><small>${state === 'locked' ? beat.unlockHint : beat.tag}</small>`;
    btn.addEventListener('click', () => {
      if (state === 'locked') return;
      openStoryBeat(beat);
    });
    cosmeticsStories.appendChild(btn);
  }
}

storyToggle.addEventListener('click', () => {
  const open = idolStoryPanel.hidden;
  idolStoryPanel.hidden = !open;
  storyToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    storyProgress = markStoryBeatsSeen(storyProgress, characterId);
    saveStoryProgress(storyProgress);
    renderCharacterStoryBeats(characterId);
  }
});
cosmeticsBtn.addEventListener('click', () => {
  storyWho = characterId;
  renderStoryGallery();
});
renderCharacterStoryBeats(characterId);
renderStoryGallery();


// v15.1.5: Keep combo cut-in canvas sized to viewport and stage right-edge on resize
comboCutinCanvas.resize(stage);
window.addEventListener('resize', () => { comboCutinCanvas.resize(stage); menuEq.resize(); });
syncMenuTicker();

// Read-only runtime telemetry for live WebKit & automated QA verification
(window as unknown as { __fourbeatDebug?: unknown }).__fourbeatDebug = {
  crew,
  pip,
  get visualFeedback() {
    return {
      sideEvery: visualFeedback.sideEvery,
      layer: visualFeedback.telemetry,
      visualizer: visualFeedback.visualizerReport,
      venue: visualFeedback.venueReport,
      strobe: visualFeedback.strobeReport,
      jostle: visualFeedback.jostleOffset,
      crowdJump: visualFeedback.crowdJump,
      stageTransform: stage.style.transform,
      padsTransform: must<HTMLElement>('pads').style.transform,
      log: visualFeedback.log.slice(),
    };
  },
  get cutin() {
    return comboCutinCanvas.getTelemetry();
  },
  get dancer() {
    return renderer.choreographyTelemetry;
  },
  get callouts() {
    return barks.calloutLog.slice();
  },
  get voiceGain() {
    return { sliderPercent: visuals.voiceVolume, enabled: barks.enabled, ...barks.voiceGainTelemetry() };
  },
  bpmPanel: {
    open() {
      openBpmSuggestPanel();
    },
    showResult(result: LookupResult) {
      openBpmSuggestPanel();
      bpmSuggestPanel.showResult(result);
    },
    setProvider(provider: BpmLookupProvider) {
      bpmSuggestProvider = provider;
    },
    get state() {
      return { ...bpmSuggestPanel.state, applyCalls: bpmSuggestPanel.applyCalls, hidden: bpmSuggestRoot.hidden };
    },
  },
  get chartClock() {
    return { chartTime: currentChartTime(), status: game.status, bpm: game.bpm };
  },
  triggerCutinPreview(milestone = 50) {
    const cheer = comboCheerTracker.onCombo(milestone, characterId, {
      focusMode: visuals.focusMode,
      calmBackground: calmOn(),
    });
    if (cheer) {
      showSilentComboCheer(cheer);
      comboCutinCanvas.render(performance.now() + 260, game.bpm);
      return true;
    }
    return false;
  },
};


// ---------------------------------------------------------------------------
// BPM suggestion panel (staged review): looks up the imported YouTube/SoundCloud
// title and suggests a BPM. Never changes the BPM until the player confirms.
// ---------------------------------------------------------------------------
var bpmSuggestReady = false;
function notifyBpmSuggestSongChanged(): void {
  if (bpmSuggestReady) bpmSuggestPanel.songChanged();
}
const bpmSuggestRoot = must<HTMLElement>('bpm-suggest-panel');
const bpmSuggestOpen = must<HTMLButtonElement>('bpm-suggest-open');
let bpmSuggestProvider: BpmLookupProvider = defaultBpmProvider();

function currentImportedSong(): ImportedSong | null {
  if (mode === 'youtube' && yt.videoId) {
    const saved = ytVideoMeta[yt.videoId];
    const d = yt.duration();
    return { source: 'youtube', key: yt.videoId, title: yt.title || '', durationSec: d > 0 ? d : undefined, savedBpm: saved ? saved.bpm : null };
  }
  if (mode === 'soundcloud' && sc.trackKey) {
    const saved = scMeta[sc.trackKey];
    const d = sc.duration();
    return {
      source: 'soundcloud',
      key: sc.trackKey,
      title: sc.title || '',
      artistHint: sc.artistHint || undefined,
      isrc: sc.isrc || undefined,
      durationSec: d > 0 ? d : undefined,
      savedBpm: saved ? saved.bpm : null,
    };
  }
  return null;
}

const bpmSuggestPanel = new BpmSuggestionPanel(bpmSuggestRoot, {
  provider: {
    get name() {
      return bpmSuggestProvider.name;
    },
    lookup: (query) => bpmSuggestProvider.lookup(query),
  },
  getSong: currentImportedSong,
  getCurrentBpm: () => bpm,
  applyBpm: (next) => {
    applyBpm(next, true);
  },
});

bpmSuggestReady = true;

/**
 * The suggestion panel opens below the fold of the menu scroller, partly under
 * the bottom Play bar. Scroll the menu so the whole panel is visible (or, if the
 * panel is taller than the visible menu area, so its top sits at the top).
 */
function revealBpmSuggestPanel(): void {
  const scroller = document.getElementById('menu-scroll');
  if (!scroller || bpmSuggestRoot.hidden) return;
  const pad = 8;
  const view = scroller.getBoundingClientRect();
  const panel = bpmSuggestRoot.getBoundingClientRect();
  const launch = bpmSuggestOpen.getBoundingClientRect();
  let delta = 0;
  if (panel.bottom > view.bottom - pad) delta = panel.bottom - (view.bottom - pad);
  const top = Math.min(panel.top, launch.top);
  if (top - delta < view.top + pad) delta = top - (view.top + pad);
  if (Math.abs(delta) < 1) return;
  try {
    scroller.scrollBy({ top: delta, behavior: reducedMotion() ? 'auto' : 'smooth' });
  } catch {
    scroller.scrollTop += delta;
  }
}

function openBpmSuggestPanel(): void {
  bpmSuggestPanel.open();
  bpmSuggestOpen.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => revealBpmSuggestPanel());
}

bpmSuggestOpen.addEventListener('click', () => {
  if (bpmSuggestRoot.hidden) openBpmSuggestPanel();
  else {
    bpmSuggestPanel.close();
    bpmSuggestOpen.setAttribute('aria-expanded', 'false');
  }
});
bpmSuggestRoot.addEventListener('click', (ev) => {
  const t = (ev.target as HTMLElement | null)?.closest('[data-bpm-action="close"]');
  if (t) bpmSuggestOpen.setAttribute('aria-expanded', 'false');
});

// ==================== Fuller gamepad support (staged) ====================
// Outside a song, D-pad / left stick move a visible focus, A confirms, B goes back.
// During a song the v12 lane mapping and Start = pause stay exactly as they were.
const gpFocus = new MenuFocus();
const gpNav = new MenuNavPoller();
let gpWasMenu = false;
let gpScopeKey = '';
/** The last input was a controller's, so the next screen shows the focus ring at once. */
let gpDriving = false;

// Safari and older Firefox do not count a controller button as permission to play sound. The song runs on the
// sound clock, so it waits at 0:00 until the player touches the screen or presses a key. Say so.
const soundWait = document.createElement('div');
soundWait.id = 'sound-wait';
soundWait.className = 'toast';
soundWait.setAttribute('role', 'status');
soundWait.hidden = true;
app.append(soundWait);
let soundWaitSince = 0;

function syncSoundWait(now: number): void {
  const inSong = localSplit?.active ? !localSplit.betweenSongs : mode === 'synth' && game.status === 'playing';
  if (!inSong || !engine.ctx || engine.ctx.state === 'running') {
    soundWaitSince = 0;
    if (!soundWait.hidden) soundWait.hidden = true;
    return;
  }
  soundWaitSince ||= now;
  if (now - soundWaitSince < 700) return;
  // Still nothing well after a real tap or key: there is nowhere to play sound to.
  const allowed = navigator.userActivation?.hasBeenActive ?? false;
  const text = allowed && now - soundWaitSince > 4000 ? 'No sound output found. Connect speakers or headphones.' : 'Touch the screen or press a key to start the sound';
  if (soundWait.textContent !== text) soundWait.textContent = text;
  soundWait.hidden = false;
}

function gpPads(): readonly (Gamepad | null)[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  try {
    return navigator.getGamepads() ?? [];
  } catch {
    return [];
  }
}

function gpScope(): NavScope | null {
  if (timingSetup.open || moveDemo?.open) return null; // it reads the controller itself
  if (scoresPage?.isOpen) return { kind: 'scores', root: scoresRoot };
  if (chartsPage?.isOpen) return { kind: 'scores', root: chartsRoot };
  if (localSplit?.active) return null; // split-screen handles its own pads
  if (battle?.active) return battle.inMatch ? null : { kind: 'online', root: battle.root };
  if (!storyDialogueRoot.hidden) return { kind: 'dialogue', root: storyDialogueRoot };
  if (!visualsModal.hidden) return { kind: 'visuals', root: visualsModal };
  if (tour?.overlayOpen) return { kind: 'tour', root: tour.root };
  if (!cosmeticsModal.hidden) return { kind: 'cosmetics', root: cosmeticsModal };
  if (backupPanel?.isOpen) return { kind: 'cosmetics', root: backupPanel.root };
  const onlineRoot = document.getElementById('online-root');
  if (online?.active && onlineRoot && !onlineRoot.hidden) return { kind: 'online', root: onlineRoot };
  if (online?.inMatch) return null;
  if (tutorial?.coach?.done) return { kind: 'results', root: tutorialPanel.root };
  if (screen === 'play' && game.status === 'playing') return null;
  if (screen === 'play' && resumeCountdownUntil > 0) return null;
  if (screen === 'play' && game.status === 'paused' && !pauseLayer.hidden) return { kind: 'pause', root: pauseLayer };
  if (screen === 'results' && !results.hidden) return { kind: 'results', root: results };
  if (screen === 'menu') return { kind: 'menu', root: stageMenu?.sheet ? stageMenu.sheetRoot : app };
  return null;
}

function gpPreferred(scope: NavScope): HTMLElement | null {
  if (scope.kind === 'tour') return scope.root.querySelector<HTMLElement>('.tour-go:not(:disabled), .tour-card');
  if (scope.root === tutorialPanel.root) return tutorialPlay;
  if (scope.kind === 'visuals') return optionTabs.tab;
  if (scope.root === cosmeticsModal) return unlockTabs.tab;
  const id = scope.kind === 'pause' ? 'resume-btn' : scope.kind === 'results' ? 'retry-btn' : scope.kind === 'menu' ? (stageMenu?.sheet ? 'sm-sheet-close' : 'sm-play') : '';
  return id ? document.getElementById(id) : null;
}

function gpBack(scope: NavScope): void {
  switch (scope.kind) {
    case 'dialogue':
      storyDialogueRoot.querySelector<HTMLButtonElement>('[data-dialogue="close"]')?.click();
      return;
    case 'scores':
      scoresPage?.close();
      chartsPage?.close();
      return;
    case 'visuals':
      closeVisualsModal();
      return;
    case 'cosmetics':
      if (backupPanel?.isOpen) backupPanel.close();
      else cosmeticsClose.click();
      return;
    case 'tour':
      tour?.back();
      return;
    case 'online':
      if (battle?.active) battle.back();
      // Online screens are left with their own on-screen buttons; focus the one that leaves.
      return;
    case 'pause':
      resumeRun();
      return;
    case 'results':
      menuBtn.click();
      return;
    case 'menu':
      if (stageMenu?.closeSheet()) gpFocus.clear();
      return;
  }
}

function gpFrame(now: number): void {
  requestAnimationFrame(gpFrame);
  syncSoundWait(now);
  const pads = gpPads();
  if (localSplit?.active) {
    localSplit.pollGamepads(pads, now);
    if (gpFocus.active) gpFocus.clear();
    gpWasMenu = false;
    return;
  }
  if (battle?.inMatch) battle.pollGamepads(pads);
  const scope = gpScope();
  const ev = gpNav.poll(pads, now);
  // Keep the PAD badge current on the menu, where the song loop (and its poll) is stopped.
  if (screen === 'menu' && ev.connected !== gamepadConnected) {
    gamepadConnected = ev.connected;
    gamepadBadge.hidden = !gamepadConnected;
    if (gamepadConnected) toast('🎮 Gamepad connected');
  }
  if (!scope) {
    if (gpFocus.active) gpFocus.clear();
    gpWasMenu = false;
    gpScopeKey = '';
    return;
  }
  const key = scope.kind;
  if (!gpWasMenu || key !== gpScopeKey) {
    // Entering a menu: a button still held from the song must not act immediately.
    gpScopeKey = key;
    gpWasMenu = true;
    if (gpFocus.active) gpFocus.clear();
    // Not on results: a button meant for the last notes must not restart the song.
    if (gpDriving && key !== 'results') gpFocus.ensure(scope, () => gpPreferred(scope));
    return;
  }
  const acted = ev.dirs.length > 0 || ev.confirm || ev.back || ev.start;
  if (acted) noteDevice('pad', pads.find((pad) => pad?.connected)?.id ?? '');
  if (!acted) {
    if (gpFocus.active && gpFocus.current && !gpFocus.current.isConnected) gpFocus.ensure(scope, () => gpPreferred(scope));
    return;
  }
  gpDriving = true;
  if (!gpFocus.active || !gpFocus.current) {
    // First press only shows the focus ring.
    gpFocus.ensure(scope, () => gpPreferred(scope));
    return;
  }
  for (const d of ev.dirs) gpFocus.move(scope, d);
  if (ev.confirm) gpFocus.confirm(scope);
  if (ev.start) {
    // The same held press must not also pause (or re-pause) the song it starts or resumes.
    gamepadPoller.ignoreHeldStart();
    if (scope.root === tutorialPanel.root) gpFocus.confirm(scope);
    else if (scope.kind === 'menu') playBtn.click();
    else if (scope.kind === 'pause') resumeRun();
    else if (scope.kind === 'results') retryBtn.click();
    else gpFocus.confirm(scope);
  }
  if (ev.back) gpBack(scope);
}

document.addEventListener(
  'pointerdown',
  () => {
    gpDriving = false;
    if (gpFocus.active) gpFocus.clear();
  },
  { capture: true },
);
requestAnimationFrame(gpFrame);

// Clip recording (review build): optional, off by default. Installs only the toggle listener and a hidden button.
const clipRecorder = new ClipRecorder({
  engine,
  barks,
  status: () => game.status,
  mode: () => mode,
});
(window as unknown as { __fourbeatClip?: unknown }).__fourbeatClip = {
  report: () => clipRecorder.report(),
  support: () => clipRecorder.support(),
  lastClip: () => clipRecorder.lastClip(),
};

for (const type of ['pointerdown', 'keydown'] as const) {
  document.addEventListener(type, wantSongAssets, { capture: true, once: true });
}

const menuCuts = new MenuCuts({
  who: () => characterId,
  outfit: () => equippedOutfitFor(cosmetics, characterId),
  look: () => visuals.look,
  lanes: () => laneColors(visuals),
  still: calmNow,
  sound: (name, side) => engine.effect(name, side),
});
wireCuts(menuCuts, app);
menuCuts.warm();
(window as unknown as { __fourbeatCuts?: MenuCuts }).__fourbeatCuts = menuCuts; // scripted checks
