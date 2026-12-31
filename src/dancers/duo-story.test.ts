import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  STORY_BEATS,
  createEmptyStoryProgress,
  loadStoryProgress,
  recordLegitRunForStory,
  saveStoryProgress,
  storyBeatBadgeState,
  STORY_STORAGE_KEY,
} from '../versions/v13_1';
import { DUO_PAIR_LIST, type DuoPairId } from '../versions/v14';

const run = (pairs: DuoPairId[], neonGinger = pairs.includes('neon-ginger')) => ({
  character: 'cadence' as const,
  trackId: null,
  maxCombo: 60,
  accuracy: 95,
  grade: 'S' as const,
  reachedPeak: true,
  triggeredDuoLinkUp: neonGinger,
  triggeredDuoPairs: pairs,
});

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('bonus duo story beats, one per pairing', () => {
  const duoBeats = STORY_BEATS.filter((b) => b.category === 'duo');

  it('ships one bonus duo beat for each of the 15 pairs, with the Narrative copy unchanged', () => {
    expect(duoBeats.map((b) => b.id).sort()).toEqual(DUO_PAIR_LIST.map((p) => `duo-${p}-1`).sort());
    for (const b of duoBeats) {
      expect(b.tag).toBe('Duo Beat');
      expect(b.optInOnly).toBe(true);
      expect(b.lines).toHaveLength(4);
    }
    const md = (() => { try { return readFileSync('/workspace/fourbeat/DUO_STORY_BEATS.md', 'utf8'); } catch { return null; } })();
    if (md) {
      for (const b of duoBeats.filter((x) => x.id !== 'duo-neon-ginger-1' && !x.id.includes('drifa'))) {
        expect(md).toContain(`**Title:** ${b.title}`);
        expect(md).toContain(`**Unlock hint:** ${b.unlockHint}`);
        for (const l of b.lines) expect(md).toContain(`"${l.text}"`);
      }
    }
    const ng = STORY_BEATS.find((b) => b.id === 'duo-neon-ginger-1')!;
    expect(ng.title).toBe('Sync Check: Prism × Rodeo');
    expect(ng.unlockHint).toBe('Trigger the Neon + Ginger 50+ Combo Duo link-up in a legit run');
  });

  it('unlocks only the beat of the pair that linked up', () => {
    for (const pair of DUO_PAIR_LIST) {
      const { next } = recordLegitRunForStory(createEmptyStoryProgress(), run([pair]));
      const unlockedDuo = duoBeats.filter((b) => next.unlocked.includes(b.id)).map((b) => b.id);
      expect(unlockedDuo, pair).toEqual([`duo-${pair}-1`]);
    }
  });

  it('keeps the Neon + Ginger beat on the legacy duoLinkUps count', () => {
    const a = recordLegitRunForStory(createEmptyStoryProgress(), run(['neon-ginger'])).next;
    expect(a.duoLinkUps).toBe(1);
    expect(a.unlocked).toContain('duo-neon-ginger-1');
    const b = recordLegitRunForStory(createEmptyStoryProgress(), run(['cadence-neon'])).next;
    expect(b.duoLinkUps).toBe(0);
    expect(b.unlocked).not.toContain('duo-neon-ginger-1');
  });

  it('keeps an existing save that unlocked Neon + Ginger unlocked, and unlocks no other duo beat from the old total', () => {
    const s = mem();
    s.setItem(STORY_STORAGE_KEY, JSON.stringify({ duoLinkUps: 2, unlocked: ['duo-neon-ginger-1'], clearedTracks: [] }));
    const loaded = loadStoryProgress(s);
    expect(storyBeatBadgeState(loaded, 'duo-neon-ginger-1')).not.toBe('locked');
    const after = recordLegitRunForStory(loaded, { ...run([], false) }).next;
    expect(after.unlocked).toContain('duo-neon-ginger-1');
    for (const b of duoBeats.filter((x) => x.id !== 'duo-neon-ginger-1')) expect(after.unlocked).not.toContain(b.id);
    saveStoryProgress(after, s);
    expect(loadStoryProgress(s).unlocked).toContain('duo-neon-ginger-1');
  });

  it('migrates an old save whose link-up count was recorded but whose beat list is missing it', () => {
    const s = mem();
    s.setItem(STORY_STORAGE_KEY, JSON.stringify({ duoLinkUps: 1, unlocked: [] }));
    const loaded = loadStoryProgress(s);
    const after = recordLegitRunForStory(loaded, run([], false)).next;
    expect(after.unlocked).toContain('duo-neon-ginger-1');
  });
});
