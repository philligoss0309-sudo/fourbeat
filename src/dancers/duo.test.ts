import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { duoPickerHtml } from './duo-picker';
import { DUO_PAIRS, DUO_PAIR_LIST, activeDuoPair, clearDuoPick, duoPairFrameSrcs, duoPartnerFor, duosForCharacter, loadDuoPick, saveDuoPick } from '../versions/v14';
import { CHARACTER_LIST } from './characters';
import { DUO_LINK_UP_TAGS } from '../versions/v15';

describe('duo pairings (staged)', () => {
  it('has all fifteen approved pairings with 16 frames each on disk', () => {
    expect(DUO_PAIR_LIST).toHaveLength(15);
    for (const id of DUO_PAIR_LIST) {
      const { all } = duoPairFrameSrcs(id);
      expect(all).toHaveLength(16);
      for (const src of all) expect(existsSync('public/' + src.slice(2).split('?')[0]), src).toBe(true);
      expect(DUO_LINK_UP_TAGS[id].headline).toBe('DUO LINK · ' + DUO_PAIRS[id].name.toUpperCase());
      expect(DUO_LINK_UP_TAGS[id].silent).toBe(true);
    }
    expect(DUO_LINK_UP_TAGS['cadence-neon'].subline).toBe('CADENCE × NEON · SYNCED!');
    expect(DUO_LINK_UP_TAGS['drifa-neon'].subline).toBe('DRÍFA × NEON · SYNCED!');
  });

  it('plays a pairing only when the lead is in it', () => {
    expect(activeDuoPair('neon', null)).toBe('neon-ginger');
    expect(activeDuoPair('sage', null)).toBe('cherry-sage');
    expect(activeDuoPair('cadence', null)).toBe('cadence-neon');
    expect(activeDuoPair('drifa', null)).toBe('drifa-neon');
    expect(activeDuoPair('cadence', 'cadence-sage')).toBe('cadence-sage');
    // A pick that does not include the equipped character is ignored and falls back to the featured pair.
    expect(activeDuoPair('ginger', 'cadence-sage')).toBe('neon-ginger');
    expect(activeDuoPair('ginger', 'cadence-ginger')).toBe('cadence-ginger');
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

  it('lists only the duos that include the equipped character', () => {
    const html = duoPickerHtml({ lead: 'neon', picked: null, open: true });
    expect(html.match(/data-duo="/g)).toHaveLength(5);
    expect(html).toContain('Duos · 5');
    expect(html).toContain('Prism × Rodeo');
    expect(html).not.toMatch(/mockup/i);
    // One paired thumbnail per option plus the header; no portrait placeholders.
    expect(html.match(/class="duo-pair"/g)).toHaveLength(6);
    for (const id of DUO_PAIR_LIST) expect(existsSync('public/ui/duo-picker/pairs/pair-' + id + '.png'), id).toBe(true);
    expect(html).not.toContain('placeholders/');
    // Finished art carries no draft wording and no badge for any selection, Prism × Rodeo included.
    for (const id of duosForCharacter('neon')) expect(duoPickerHtml({ lead: 'neon', picked: id, open: true })).not.toMatch(/draft/i);
    expect(html).not.toContain('Live art');
    expect(html).not.toContain('duo-badge');
    expect(html.match(/class="duo-group"/g)).toHaveLength(1);
    expect(html).not.toMatch(/Crew duos|Cadence duos/);
  });
});

describe('duo menu filter by equipped character', () => {
  const ids = (html: string) => [...html.matchAll(/data-duo="([^"]+)"/g)].map((m) => m[1]);

  it('lists exactly the five duos each character is in, Drífa included', () => {
    for (const c of CHARACTER_LIST) {
      const listed = ids(duoPickerHtml({ lead: c, picked: null, open: true }));
      expect(listed).toHaveLength(5);
      expect(listed.filter((id) => id!.includes('drifa'))).toHaveLength(c === 'drifa' ? 5 : 1);
      expect(listed).toEqual(duosForCharacter(c));
      for (const id of listed) expect(DUO_PAIRS[id as keyof typeof DUO_PAIRS].members).toContain(c);
      for (const id of DUO_PAIR_LIST) if (!DUO_PAIRS[id].members.includes(c)) expect(listed).not.toContain(id);
    }
  });

  it('refreshes the list when the equipped character changes', () => {
    const neon = ids(duoPickerHtml({ lead: 'neon', picked: 'neon-sage', open: true }));
    const sage = ids(duoPickerHtml({ lead: 'sage', picked: 'neon-sage', open: true }));
    const cadence = ids(duoPickerHtml({ lead: 'cadence', picked: null, open: true }));
    expect(neon).toContain('neon-ginger');
    expect(sage).not.toContain('neon-ginger');
    expect(sage).toContain('neon-sage');
    expect(cadence.every((id) => DUO_PAIRS[id as keyof typeof DUO_PAIRS].members.includes('cadence'))).toBe(true);
  });

  it('shows the featured duo in the header when a stale pick no longer includes the character', () => {
    const html = duoPickerHtml({ lead: 'ginger', picked: 'cadence-sage', open: true });
    expect(html).toContain('Prism × Rodeo');
    expect(html).not.toContain('data-duo="cadence-sage"');
  });

  it('clears the saved pick', () => {
    const mem = new Map<string, string>();
    const store = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    saveDuoPick('cherry-sage', store);
    clearDuoPick(store);
    expect(loadDuoPick(store)).toBeNull();
  });
});
