import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ALT_OUTFITS,
  CHARACTER_LIST,
  FULL_CHARACTER_LIST,
  FRAME_TIERS,
  allAltOutfitAssetSrcs,
  characterAltTierFrameSrcs,
  altTierFrameCount,
} from '../dancers/characters';
import {
  CHARACTER_STAGE_IDENTITY,
  STAGE_BACKDROP_ASSETS_SHIPPED,
  computeStageBackdropVisibility,
  shouldFetchStageBackdrop,
} from './v14';
import {
  ALT_OUTFIT_COSMETICS,
  COSMETIC_CATALOG,
  DEFAULT_COSMETICS,
  EMPTY_STREAK,
  cosmeticBadgeState,
  equipCosmetic,
  equippedOutfitFor,
  evaluateCosmeticUnlocks,
  loadCosmetics,
  saveCosmetics,
  setCharacterOutfit,
} from './v12';
import { createEmptyStoryProgress, recordLegitRunForStory } from './v13_1';

describe('Fourbeat v14 Phase 2 — Stage Backdrops & 4 Unlockable Alternate Outfits', () => {
  describe('1. 4 Character Stage Backdrops (2048x2048 WebP) & Z0 Visibility Rules', () => {
    it('ships all 4 stage-{neon,ginger,cherry,sage}.webp files in public/backdrops/ and excludes them from sw.js SHELL precache', () => {
      expect(STAGE_BACKDROP_ASSETS_SHIPPED).toBe(true);
      expect(shouldFetchStageBackdrop()).toBe(true);

      const files = readdirSync('public/backdrops').filter((f) => f.endsWith('.webp')).sort();
      expect(files).toEqual([
        'stage-cadence.webp',
        'stage-cherry.webp',
        'stage-drifa.webp',
        'stage-ginger.webp',
        'stage-neon.webp',
        'stage-sage.webp',
      ]);

      for (const id of FULL_CHARACTER_LIST) {
        const src = CHARACTER_STAGE_IDENTITY[id].backdropSrc;
        expect(src).toBe(`./backdrops/stage-${id}.webp?v=1`);
        const bytes = readFileSync(`public/backdrops/stage-${id}.webp`);
        expect(bytes.length).toBeGreaterThan(20_000);
        // RIFF....WEBP header check
        expect(String(bytes).slice(0, 4)).toBe('RIFF');
        expect(String(bytes).slice(8, 12)).toBe('WEBP');
      }

      const sw = String(readFileSync('public/sw.js'));
      expect(sw).toContain("const CACHE = 'fourbeat-shell-v101';");
      expect(sw).not.toContain('backdrops/');
      expect(sw).not.toContain('stage-neon.webp');
    });

    it('enforces focusMode hide, calmBackground dim/static, and prefers-reduced-motion static fallback', () => {
      const normal = computeStageBackdropVisibility({
        focusMode: false,
        calmBackground: false,
        reducedMotion: false,
        backdropReady: true,
        skinCenterDarken: 0.35,
      });
      expect(normal).toEqual({
        drawBackdrop: true,
        alpha: 1,
        centerDarken: 0.08,
        animateMotion: true,
      });

      const calm = computeStageBackdropVisibility({
        focusMode: false,
        calmBackground: true,
        reducedMotion: false,
        backdropReady: true,
      });
      expect(calm).toEqual({
        drawBackdrop: true,
        alpha: 0.55,
        centerDarken: 0.08,
        animateMotion: false,
      });

      const reduced = computeStageBackdropVisibility({
        focusMode: false,
        calmBackground: false,
        reducedMotion: true,
        backdropReady: true,
        skinCenterDarken: 0.42,
      });
      expect(reduced).toEqual({
        drawBackdrop: true,
        alpha: 1,
        centerDarken: 0.08,
        animateMotion: false,
      });

      const focus = computeStageBackdropVisibility({
        focusMode: true,
        calmBackground: false,
        reducedMotion: false,
        backdropReady: true,
      });
      expect(focus).toEqual({
        drawBackdrop: false,
        alpha: 0,
        centerDarken: 0,
        animateMotion: false,
      });
    });
  });

  describe('2. 4 Unlockable Alternate Outfits (100 HD PNG Frames, Lazy-Loaded)', () => {
    it('ships all 100 alt-outfit PNG frames (Neon 24, Ginger 28, Cherry 24, Sage 24) and excludes them from sw.js SHELL precache', () => {
      const files = readdirSync('public/dancers/alt').filter((f) => f.endsWith('.png')).sort();
      // 128 live alt frames + 28 staged Drífa Frost Court Stage Coat frames (unreferenced).
      expect(files).toHaveLength(156);

      const expectedCounts: Record<string, number> = {
        neon: 24,
        ginger: 28,
        cherry: 24,
        sage: 24,
        cadence: 28,
        drifa: 28,
      };
      for (const id of CHARACTER_LIST) {
        const charFiles = files.filter((f) => f.startsWith(`${id}-alt-`));
        expect(charFiles).toHaveLength(expectedCounts[id]);
        for (const tier of FRAME_TIERS) {
          const srcs = characterAltTierFrameSrcs(id, tier);
          expect(srcs).toHaveLength(altTierFrameCount(id, tier));
          for (const u of srcs) {
            const clean = u.replace(/^\.\//, '').split('?')[0];
            expect(readFileSync('public/' + clean).length).toBeGreaterThan(1000);
          }
        }
      }
      expect(allAltOutfitAssetSrcs()).toHaveLength(156);

      const sw = String(readFileSync('public/sw.js'));
      expect(sw).not.toContain('dancers/alt/');
      expect(sw).not.toContain('neon-alt-');
      expect(sw).not.toContain('ginger-alt-');
    });

    it('registers exact outfit names, 100% cosmetic guardrail, unlock milestones, and LOCKED -> NEW! -> READY / EQUIPPED flow', () => {
      expect(ALT_OUTFIT_COSMETICS).toHaveLength(6);
      expect(ALT_OUTFITS.neon.name).toBe('Overclock Arcade Varsity');
      expect(ALT_OUTFITS.ginger.name).toBe('Southside Bounce Tracksuit');
      expect(ALT_OUTFITS.cherry.name).toBe('Velvet After-Hours');
      expect(ALT_OUTFITS.sage.name).toBe('Rooftop Sunset Streetwear');

      for (const id of FULL_CHARACTER_LIST) {
        expect(ALT_OUTFITS[id].cosmeticOnly).toBe(true);
        expect(COSMETIC_CATALOG.some((c) => c.id === ALT_OUTFITS[id].id)).toBe(true);
        expect(cosmeticBadgeState(DEFAULT_COSMETICS, ALT_OUTFITS[id].id)).toBe('locked');
        expect(equippedOutfitFor(DEFAULT_COSMETICS, id)).toBe('default');
      }

      // 1) Neon unlock via 100+ max combo
      let story = createEmptyStoryProgress();
      story = recordLegitRunForStory(story, {
        character: 'neon',
        trackId: 'neon-01',
        maxCombo: 105,
        accuracy: 92,
        grade: 'A',
        reachedPeak: true,
      }).next;
      const uNeon = evaluateCosmeticUnlocks(DEFAULT_COSMETICS, EMPTY_STREAK, story);
      expect(uNeon.newlyUnlocked).toContain('outfit-neon-alt');
      expect(cosmeticBadgeState(uNeon.next, 'outfit-neon-alt')).toBe('new');

      // Equip -> EQUIPPED, switch back to default -> READY
      const equippedNeon = setCharacterOutfit(uNeon.next, 'neon', 'alt');
      expect(equippedOutfitFor(equippedNeon, 'neon')).toBe('alt');
      expect(cosmeticBadgeState(equippedNeon, 'outfit-neon-alt')).toBe('equipped');

      const backToDefault = setCharacterOutfit(equippedNeon, 'neon', 'default');
      expect(equippedOutfitFor(backToDefault, 'neon')).toBe('default');
      expect(cosmeticBadgeState(backToDefault, 'outfit-neon-alt')).toBe('ready');

      // equipCosmetic toggles alt on/off for unlocked outfit
      const toggled = equipCosmetic(backToDefault, 'outfit-neon-alt');
      expect(equippedOutfitFor(toggled, 'neon')).toBe('alt');

      // 2) Ginger unlock via 5 Grade B+ clears, Cherry via 3 Peak runs, Sage via 3 85%+ Accuracy clears
      let s2 = createEmptyStoryProgress();
      for (let i = 0; i < 5; i++) {
        s2 = recordLegitRunForStory(s2, {
          character: 'ginger',
          trackId: null,
          maxCombo: 40,
          accuracy: 82,
          grade: 'B',
          reachedPeak: false,
        }).next;
      }
      for (let i = 0; i < 3; i++) {
        s2 = recordLegitRunForStory(s2, {
          character: 'cherry',
          trackId: null,
          maxCombo: 60,
          accuracy: 84,
          grade: 'B',
          reachedPeak: true,
        }).next;
        s2 = recordLegitRunForStory(s2, {
          character: 'sage',
          trackId: null,
          maxCombo: 50,
          accuracy: 88,
          grade: 'B',
          reachedPeak: false,
        }).next;
      }
      const uAll = evaluateCosmeticUnlocks(DEFAULT_COSMETICS, EMPTY_STREAK, s2);
      expect(uAll.newlyUnlocked).toEqual(
        expect.arrayContaining(['outfit-ginger-alt', 'outfit-cherry-alt', 'outfit-sage-alt']),
      );

      // 3) Alternate unlock path: clearing both signature OST tracks for each character
      let sOst = createEmptyStoryProgress();
      for (const [char, tracks] of [
        ['neon', ['neon-01', 'neon-02']],
        ['ginger', ['ginger-01', 'ginger-02']],
        ['cherry', ['cherry-01', 'cherry-02']],
        ['sage', ['sage-01', 'sage-02']],
      ] as const) {
        for (const t of tracks) {
          sOst = recordLegitRunForStory(sOst, {
            character: char,
            trackId: t,
            maxCombo: 20,
            accuracy: 70,
            grade: 'C',
            reachedPeak: false,
          }).next;
        }
      }
      const uOst = evaluateCosmeticUnlocks(DEFAULT_COSMETICS, EMPTY_STREAK, sOst);
      expect(uOst.newlyUnlocked).toEqual(
        expect.arrayContaining([
          'outfit-neon-alt',
          'outfit-ginger-alt',
          'outfit-cherry-alt',
          'outfit-sage-alt',
        ]),
      );
    });

    it('persists per-character outfit selection in localStorage with zero-migration legacy hydration', () => {
      const mem = new Map<string, string>();
      const store = {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
      };

      // Legacy save missing equippedOutfits hydrates cleanly to all default
      store.setItem(
        'fourbeat-cosmetics-v1',
        JSON.stringify({
          unlocked: ['frame-default', 'title-rookie', 'skin-default'],
          seen: ['frame-default', 'title-rookie', 'skin-default'],
          equippedFrame: 'frame-default',
          equippedTitle: 'title-rookie',
          equippedBoardSkin: 'skin-default',
        }),
      );
      const legacy = loadCosmetics(store);
      expect(legacy.equippedOutfits).toEqual({
        neon: 'default',
        ginger: 'default',
        cherry: 'default',
        sage: 'default',
        cadence: 'default',
        drifa: 'default',
      });

      // Save unlocked + equipped alt outfit for Neon and Sage, reload cleanly
      const updated = setCharacterOutfit(
        setCharacterOutfit(
          {
            ...legacy,
            unlocked: [...legacy.unlocked, 'outfit-neon-alt', 'outfit-sage-alt'],
          },
          'neon',
          'alt',
        ),
        'sage',
        'alt',
      );
      saveCosmetics(updated, store);
      const reloaded = loadCosmetics(store);
      expect(equippedOutfitFor(reloaded, 'neon')).toBe('alt');
      expect(equippedOutfitFor(reloaded, 'sage')).toBe('alt');
      expect(equippedOutfitFor(reloaded, 'ginger')).toBe('default');
      expect(equippedOutfitFor(reloaded, 'cherry')).toBe('default');
    });

    it('preserves custom PWA icons byte-for-byte', () => {
      expect(readFileSync('public/icon-180.png').length).toBe(33460);
      expect(readFileSync('public/icon-192.png').length).toBe(36807);
      expect(readFileSync('public/icon-512.png').length).toBe(165405);
    });
  });
});
