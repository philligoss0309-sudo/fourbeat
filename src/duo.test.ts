import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { duoPickerHtml } from './duo-picker';
import { DUO_PAIRS, DUO_PAIR_LIST, activeDuoPair, duoPairFrameSrcs, duoPartnerFor, loadDuoPick, saveDuoPick } from './v14';
import { DUO_LINK_UP_TAGS } from './v15';

describe('duo pairings (staged)', () => {
  it('has all ten approved pairings with 16 frames each on disk', () => {
    expect(DUO_PAIR_LIST).toHaveLength(10);
    for (const id of DUO_PAIR_LIST) {
      const { all } = duoPairFrameSrcs(id);
      expect(all).toHaveLength(16);
      for (const src of all) expect(existsSync('public/' + src.slice(2).split('?')[0]), src).toBe(true);
      expect(DUO_LINK_UP_TAGS[id].headline).toBe('DUO LINK · ' + DUO_PAIRS[id].name.toUpperCase());
      expect(DUO_LINK_UP_TAGS[id].silent).toBe(true);
    }
    expect(DUO_LINK_UP_TAGS['cadence-neon'].subline).toBe('CADENCE × NEON · SYNCED!');
  });

  it('plays a pairing only when the lead is in it', () => {
    expect(activeDuoPair('neon', null)).toBe('neon-ginger');
    expect(activeDuoPair('sage', null)).toBe('cherry-sage');
    expect(activeDuoPair('cadence', null)).toBe('cadence-neon');
    expect(activeDuoPair('cadence', 'cadence-sage')).toBe('cadence-sage');
    expect(activeDuoPair('ginger', 'cadence-sage')).toBe('cadence-sage');
    expect(duoPartnerFor('neon-cherry', 'cherry')).toBe('neon');
  });

  it('saves the pick and ignores junk', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(loadDuoPick(store)).toBeNull();
    saveDuoPick('ginger-sage', store);
    expect(loadDuoPick(store)).toBe('ginger-sage');
    mem.set('fourbeat.duoPair.v1', 'nope');
    expect(loadDuoPick(store)).toBeNull();
  });

  it('lists all ten in the picker', () => {
    const html = duoPickerHtml({ lead: 'neon', picked: null, open: true });
    expect(html.match(/data-duo="/g)).toHaveLength(10);
    expect(html).toContain('Prism × Rodeo');
    expect(html).not.toMatch(/mockup/i);
    // One paired thumbnail per option plus the header; no portrait placeholders.
    expect(html.match(/class="duo-pair"/g)).toHaveLength(11);
    for (const id of DUO_PAIR_LIST) expect(existsSync('public/ui/duo-picker/pairs/pair-' + id + '.png'), id).toBe(true);
    expect(html).not.toContain('placeholders/');
    // Finished art carries no draft wording and no badge for any selection, Prism × Rodeo included.
    for (const id of DUO_PAIR_LIST) expect(duoPickerHtml({ lead: 'neon', picked: id, open: true })).not.toMatch(/draft/i);
    expect(html).not.toContain('Live art');
    expect(html).not.toContain('duo-badge');
    expect(html.match(/class="duo-group"/g)).toHaveLength(1);
    expect(html).not.toMatch(/Crew duos|Cadence duos/);
  });
});
