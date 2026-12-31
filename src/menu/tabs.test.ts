import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stepTab } from './tabs';

const html = readFileSync('index.html').toString('utf8');
const card = (id: string, end: string): string => html.slice(html.indexOf(`<div id="${id}"`), html.indexOf(`<div id="${end}"`));

describe('tabs', () => {
  it('steps along the row with the arrow keys and wraps', () => {
    const names = ['look', 'notes', 'sound'];
    expect(stepTab(names, 'look', 'ArrowRight')).toBe('notes');
    expect(stepTab(names, 'look', 'ArrowLeft')).toBe('sound');
    expect(stepTab(names, 'sound', 'ArrowRight')).toBe('look');
    expect(stepTab(names, 'sound', 'Home')).toBe('look');
    expect(stepTab(names, 'look', 'End')).toBe('sound');
    expect(stepTab(names, 'look', 'Enter')).toBeNull();
  });

  it.each([['visuals-modal', 'timing-setup', 5], ['cosmetics-modal', 'story-dialogue', 5]] as const)('%s has a panel for every tab', (id, end, count) => {
    const part = card(id, end);
    const tabs = [...part.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);
    const panels = [...part.matchAll(/data-panel="([^"]+)"/g)].map((m) => m[1]);
    expect(tabs).toHaveLength(count);
    expect(panels).toEqual(tabs);
  });

  it('keeps every setting in Options', () => {
    const part = card('visuals-modal', 'timing-setup');
    const ids = ['look', 'lite', 'calm', 'focus', 'neon-crew', 'pip', 'compact', 'dancer-opacity', 'scroll', 'dim', 'lift', 'early-late', 'beat-snap', 'mirror', 'vol-music', 'vol-hits', 'vol-voice', 'offset', 'wizard-open', 'char-stings', 'bt-mute', 'haptics', 'lane-slide', 'swipe-notes', 'touch-holds', 'pad-size', 'pad-raise', 'keys-reset', 'nofail', 'roomy', 'autoplay', 'show-ghost', 'record-clips'];
    for (const id of ids) expect(part).toContain(`id="vis-${id}"`);
    for (const id of ['tick-toggle', 'voice-toggle', 'ghost-import-input']) expect(part).toContain(`id="${id}"`);
    for (const choice of ['scroll-dir', 'note-style', 'lane-palette', 'beat-grid', 'miss-feedback', 'hitsound-preset', 'duo-mode', 'feel', 'shake', 'vis-rate', 'rebind-lane']) expect(part).toContain(`data-${choice}="`);
  });
});
