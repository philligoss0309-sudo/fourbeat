import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BOARD_THEMES,
  CHARACTER_STAGE_IDENTITY,
  DUO_PAIRS,
  DUO_TRANSITION_IN_MS,
  DuoController,
  STAGE_BACKDROP_ASSETS_SHIPPED,
  SYNC_BEATS_REQUIRED,
  SyncGhostTracker,
  boardSkinIdFromCosmeticId,
  boardThemeForSkin,
  characterStageIdentity,
  computeDuoCadence,
  duoPairForCharacter,
  duoPairFrameSrcs,
  shouldFetchStageBackdrop,
} from './v14';
import {
  BOARD_SKIN_COSMETICS,
  COSMETIC_CATALOG,
  DEFAULT_COSMETICS,
  EMPTY_STREAK,
  cosmeticBadgeState,
  equipCosmetic,
  evaluateCosmeticUnlocks,
  loadCosmetics,
} from './v12';
import { DEFAULT_VISUAL_SETTINGS, normalizeVisualSettings } from '../rules/settings';
import { FULL_CHARACTER_LIST } from '../dancers/characters';

describe('Fourbeat v14 Phase 1', () => {
  describe('1. Matched-Entity Duo Choreography (Neon + Ginger, 768x512)', () => {
    it('ships all 16 768x512 Neon+Ginger PNG frames in public/dancers/duo/neon-ginger/ and excludes them from sw.js SHELL precache', () => {
      const files = readdirSync('public/dancers/duo/neon-ginger').filter((f) => f.endsWith('.png')).sort();
      expect(files).toHaveLength(16);
      const urls = duoPairFrameSrcs('neon-ginger');
      expect(urls.in).toHaveLength(4);
      expect(urls.loop).toHaveLength(8);
      expect(urls.out).toHaveLength(4);
      for (const u of urls.all) {
        const clean = u.replace(/^\.\//, '').split('?')[0];
        expect(readFileSync('public/' + clean).length).toBeGreaterThan(1000);
      }
      // Lazy pair preload: NEVER precache Duo frames in sw.js install SHELL
      const sw = String(readFileSync('public/sw.js'));
      expect(sw).toContain("const CACHE = 'fourbeat-shell-v102';");
      expect(sw).not.toContain('dancers/duo/');
      expect(sw).not.toMatch(/neon-ginger-[\w-]*\.png/);
    });

    it('runs beat-quantized SOLO -> ARMED -> LOAD_IN -> COMBINED_LOOP -> LOAD_OUT -> SOLO transitions', () => {
      const duo = new DuoController();
      expect(duo.currentState).toBe('SOLO');
      // Arms at Peak Groove with a sustained 50+ combo (v14.1) when assets are ready
      const s1 = duo.update({
        beatPos: 4.2,
        bpm: 128,
        now: 1000,
        tier: 'peak',
        comboBroken: false,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s1.state).toBe('ARMED');
      expect(s1.duoMix).toBe(0);
      // Quantizes LOAD_IN to next 2-beat boundary (beat 6.0)
      const s2 = duo.update({
        beatPos: 6.0,
        bpm: 128,
        now: 1500,
        tier: 'peak',
        comboBroken: false,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s2.state).toBe('LOAD_IN');
      expect(s2.phase).toBe('in');
      // Equal-power crossfade over 210ms
      const s2Mid = duo.update({
        beatPos: 6.5,
        bpm: 128,
        now: 1500 + DUO_TRANSITION_IN_MS / 2,
        tier: 'peak',
        comboBroken: false,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s2Mid.duoMix).toBeGreaterThan(0.65);
      expect(s2Mid.soloMix).toBeGreaterThan(0.65);
      // Completes 1-beat LOAD_IN into COMBINED_LOOP at beat 7.0
      const s3 = duo.update({
        beatPos: 7.0,
        bpm: 128,
        now: 2000,
        tier: 'peak',
        comboBroken: false,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s3.state).toBe('COMBINED_LOOP');
      expect(s3.phase).toBe('loop');
      expect(s3.duoMix).toBe(1);
      // Dropping out of peak requests graceful LOAD_OUT on next beat boundary (beat 8.0)
      const s4 = duo.update({
        beatPos: 7.4,
        bpm: 128,
        now: 2200,
        tier: 'neutral',
        comboBroken: true,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s4.state).toBe('COMBINED_LOOP');
      expect(s4.exitTintAlpha).toBeGreaterThan(0);
      const s5 = duo.update({
        beatPos: 8.0,
        bpm: 128,
        now: 2500,
        tier: 'neutral',
        comboBroken: true,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s5.state).toBe('LOAD_OUT');
      expect(s5.phase).toBe('out');
      // Completes 1-beat LOAD_OUT back to SOLO at beat 9.0
      const s6 = duo.update({
        beatPos: 9.0,
        bpm: 128,
        now: 3000,
        tier: 'neutral',
        comboBroken: false,
        focusMode: false,
        duoShowcase: false,
        combo: 60,
        assetsReady: true,
      });
      expect(s6.state).toBe('SOLO');
      expect(s6.soloMix).toBe(1);
    });

    it('switches to BPM-adaptive half-time at >=150 BPM with hysteresis and suppresses in Focus Mode', () => {
      const normal = computeDuoCadence(128, false);
      expect(normal.halfTime).toBe(false);
      expect(normal.beatsPerCycle).toBe(2);
      expect(normal.inBeats).toBe(1);

      const fast = computeDuoCadence(168, false);
      expect(fast.halfTime).toBe(true);
      expect(fast.beatsPerCycle).toBe(4);
      expect(fast.inBeats).toBe(2);
      expect(fast.quantizeBeats).toBe(4);

      // Hysteresis keeps half-time at 148 BPM when coming down from >=150 BPM
      expect(computeDuoCadence(148, true).halfTime).toBe(true);
      expect(computeDuoCadence(145, true).halfTime).toBe(false);

      // Always-On Showcase arms even at neutral groove, but Focus Mode suppresses it
      const duo = new DuoController();
      expect(
        duo.update({
          beatPos: 1.1,
          bpm: 128,
          now: 100,
          tier: 'neutral',
          comboBroken: false,
          focusMode: true,
          duoShowcase: true,
          assetsReady: true,
        }).state,
      ).toBe('SOLO');
      expect(
        duo.update({
          beatPos: 1.2,
          bpm: 128,
          now: 200,
          tier: 'neutral',
          comboBroken: false,
          focusMode: false,
          duoShowcase: true,
          assetsReady: true,
        }).state,
      ).toBe('ARMED');
      expect(duoPairForCharacter('neon')).toBe('neon-ginger');
      expect(duoPairForCharacter('ginger')).toBe('neon-ginger');
      expect(duoPairForCharacter('cherry')).toBe('cherry-sage');
      expect(duoPairForCharacter('cadence')).toBeNull();
      expect(DUO_PAIRS['neon-ginger'].width).toBe(768);
      expect(DUO_PAIRS['neon-ginger'].height).toBe(512);
    });

    it('migrates the old duoShowcase switch to the three-way duoMode', () => {
      expect(DEFAULT_VISUAL_SETTINGS.duoMode).toBe('auto');
      expect(normalizeVisualSettings({}).duoMode).toBe('auto');
      expect(normalizeVisualSettings({ duoShowcase: true } as never).duoMode).toBe('always');
      expect(normalizeVisualSettings({ duoShowcase: false } as never).duoMode).toBe('auto');
      expect(normalizeVisualSettings({ duoMode: 'solo', duoShowcase: true } as never).duoMode).toBe('solo');
      expect(normalizeVisualSettings({ duoMode: 'nope' } as never).duoMode).toBe('auto');
    });
  });

  describe('2. Unlockable Board Theme Skins (BOARD_SKINS_PROGRESSION.md)', () => {
    it('registers all 4 board skins in COSMETIC_CATALOG with exact milestones and zero-migration hydration', () => {
      expect(BOARD_SKIN_COSMETICS.map((s) => s.id)).toEqual([
        'skin-default',
        'skin-beat-synced',
        'skin-neon-mode',
        'skin-retro-pixel',
      ]);
      expect(COSMETIC_CATALOG.some((c) => c.id === 'skin-retro-pixel')).toBe(true);
      expect(DEFAULT_COSMETICS.equippedBoardSkin).toBe('skin-default');
      expect(cosmeticBadgeState(DEFAULT_COSMETICS, 'skin-default')).toBe('equipped');
      expect(cosmeticBadgeState(DEFAULT_COSMETICS, 'skin-beat-synced')).toBe('locked');

      // Zero-migration hydration of legacy v12 save lacking equippedBoardSkin
      const legacyStore = {
        getItem: () => JSON.stringify({ unlocked: ['frame-default', 'title-rookie'], seen: ['frame-default', 'title-rookie'], equippedFrame: 'frame-default', equippedTitle: 'title-rookie' }),
      };
      const hydrated = loadCosmetics(legacyStore);
      expect(hydrated.equippedBoardSkin).toBe('skin-default');
      expect(hydrated.unlocked).toContain('skin-default');

      // Unlock Beat-Synced at 3 clears, Neon Overdrive at 125 combo, Retro Pixel at 1 FC
      const { next: s1, newlyUnlocked: u1 } = evaluateCosmeticUnlocks(DEFAULT_COSMETICS, {
        ...EMPTY_STREAK,
        totalClears: 3,
      });
      expect(u1).toContain('skin-beat-synced');
      expect(cosmeticBadgeState(s1, 'skin-beat-synced')).toBe('new');

      const { next: s2, newlyUnlocked: u2 } = evaluateCosmeticUnlocks(s1, {
        ...EMPTY_STREAK,
        totalClears: 3,
        bestCombo: 125,
        fcCount: 1,
      });
      expect(u2).toContain('skin-neon-mode');
      expect(u2).toContain('skin-retro-pixel');

      const equipped = equipCosmetic(s2, 'skin-retro-pixel');
      expect(equipped.equippedBoardSkin).toBe('skin-retro-pixel');
      expect(cosmeticBadgeState(equipped, 'skin-retro-pixel')).toBe('equipped');
      expect(boardSkinIdFromCosmeticId(equipped.equippedBoardSkin)).toBe('retro-pixel');
    });

    it('enforces split-res pixelCrispBoard strictly on retro-pixel skin only', () => {
      expect(boardThemeForSkin('arcade-default').pixelCrispBoard).toBe(false);
      expect(boardThemeForSkin('beat-synced').pixelCrispBoard).toBe(false);
      expect(boardThemeForSkin('neon-mode').pixelCrispBoard).toBe(false);
      expect(boardThemeForSkin('retro-pixel').pixelCrispBoard).toBe(true);
      expect(BOARD_THEMES['retro-pixel'].sparkShape).toBe('pixel-square');
      expect(BOARD_THEMES['retro-pixel'].laneCornerRadius).toBe(0);
    });
  });

  describe('3. Sync-Triggered Celebratory Ghost Dance (§1.4)', () => {
    it('triggers after 8 consecutive in-sync beats at High/Peak groove and resets cleanly on miss or Focus Mode', () => {
      const tracker = new SyncGhostTracker();
      for (let b = 1; b < SYNC_BEATS_REQUIRED; b++) {
        const st = tracker.update({
          active: true,
          focusMode: false,
          beatIndex: b,
          playerGroove: 80,
          ghostGroove: 78,
          playerScore: 10000,
          ghostScore: 10200,
        });
        expect(st.celebrating).toBe(false);
        expect(st.consecutiveBeats).toBe(b);
      }
      const trigger = tracker.update({
        active: true,
        focusMode: false,
        beatIndex: SYNC_BEATS_REQUIRED,
        playerGroove: 85,
        ghostGroove: 80,
        playerScore: 12000,
        ghostScore: 11800,
      });
      expect(trigger.celebrating).toBe(true);
      expect(trigger.syncMeter).toBe(1);

      // Miss resets immediately and sets desyncFlash
      tracker.recordMiss();
      expect(tracker.snapshot().celebrating).toBe(false);
      expect(tracker.snapshot().consecutiveBeats).toBe(0);
      expect(tracker.snapshot().desyncFlash).toBe(1);

      // Focus Mode suppresses sync completely
      const focused = tracker.update({
        active: true,
        focusMode: true,
        beatIndex: 20,
        playerGroove: 95,
        ghostGroove: 95,
        playerScore: 20000,
        ghostScore: 20000,
      });
      expect(focused.celebrating).toBe(false);
      expect(focused.syncMeter).toBe(0);
    });
  });

  describe('4. Per-Character UI Identity, Z0 Backdrop Hook, Combo Fonts & Guardrails', () => {
    it('defines complete stage identity tokens for all 4 characters and avoids 404 backdrop fetches in Phase 1', () => {
      for (const id of FULL_CHARACTER_LIST) {
        const ident = characterStageIdentity(id);
        expect(CHARACTER_STAGE_IDENTITY[id]).toBeDefined();
        expect(ident.deepAnchor).toMatch(/^#[0-9a-f]{6}$/i);
        expect(ident.rimAccent).toMatch(/^#[0-9a-f]{6}$/i);
        expect(ident.backdropSrc).toBe(`./backdrops/stage-${id}.webp?v=1`);
      }
      // Phase 2 ships all 4 2048x2048 WebP backdrops
      expect(STAGE_BACKDROP_ASSETS_SHIPPED).toBe(true);
      expect(shouldFetchStageBackdrop()).toBe(true);
      expect(shouldFetchStageBackdrop(false)).toBe(false);

      const css = String(readFileSync('src/style.css'));
      for (const id of FULL_CHARACTER_LIST) {
        expect(css).toContain(`#app[data-character="${id}"]`);
      }
    });

    it('loads all 4 character combo fonts in index.html and preserves custom PWA icons byte-for-byte', () => {
      const html = String(readFileSync('index.html'));
      expect(html).toContain('Orbitron:wght@900');
      expect(html).toContain('Barlow+Condensed:ital,wght@1,800');
      expect(html).toContain('Playfair+Display:ital,wght@1,900');
      expect(html).toContain('Fredoka:wght@700');

      expect(readFileSync('public/icon-180.png').length).toBe(33460);
      expect(readFileSync('public/icon-192.png').length).toBe(36807);
      expect(readFileSync('public/icon-512.png').length).toBe(165405);
    });
  });
});
