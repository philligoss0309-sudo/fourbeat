import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeElement {
  id = '';
  className = '';
  type = '';
  textContent = '';
  inert = false;
  parent: FakeElement | null = null;
  children: FakeElement[] = [];
  attrs = new Map<string, string>();
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void { this.attrs.set(name, value); }
  removeAttribute(name: string): void { this.attrs.delete(name); }
  appendChild(child: FakeElement): FakeElement { child.parent = this; this.children.push(child); return child; }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }
  contains(other: FakeElement): boolean { return other === this || this.children.some((child) => child.contains(other)); }
  find(id: string): FakeElement | null {
    if (this.id === id) return this;
    for (const child of this.children) {
      const found = child.find(id);
      if (found) return found;
    }
    return null;
  }
  focus(): void { doc.activeElement = this; }
  blur(): void { if (doc.activeElement === this) doc.activeElement = null; }
}

let doc: {
  documentElement: FakeElement;
  body: FakeElement;
  activeElement: FakeElement | null;
  createElement(tag: string): FakeElement;
  getElementById(id: string): FakeElement | null;
};
let win: EventTarget & { localStorage: Pick<Storage, 'getItem' | 'setItem'> };
let values: Map<string, string>;
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let pressed: boolean;

function dispatch(type: string, target: FakeElement | null, extra: Record<string, unknown> = {}): boolean {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'target', { value: target });
  for (const [key, value] of Object.entries(extra)) Object.defineProperty(event, key, { value });
  return win.dispatchEvent(event);
}

function flushFrames(): void {
  const pending = [...frames.values()];
  frames.clear();
  for (const frame of pending) frame(0);
}

async function launch() {
  vi.resetModules();
  return import('./photosensitivity');
}

beforeEach(() => {
  const html = new FakeElement('html');
  const body = html.appendChild(new FakeElement('body'));
  const app = body.appendChild(new FakeElement('div'));
  app.id = 'app';
  doc = {
    documentElement: html,
    body,
    activeElement: null,
    createElement: (tag) => new FakeElement(tag),
    getElementById: (id) => html.find(id),
  };
  values = new Map();
  win = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    },
  });
  frames = new Map();
  nextFrame = 0;
  pressed = false;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', {
    getGamepads: () => [{ connected: true, buttons: [{ pressed }] }],
  });
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    frames.set(++nextFrame, frame);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id); });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('photosensitivity warning', () => {
  it('shows before the menu and focuses Continue when no key is stored', async () => {
    const warning = await launch();
    expect(doc.getElementById('photosensitivity-warning')).not.toBeNull();
    expect(doc.getElementById('photosensitivity-title')?.textContent).toBe('Photosensitivity warning');
    expect(doc.getElementById('photosensitivity-text')?.textContent).toBe(warning.PHOTOSENSITIVITY_TEXT);
    const button = doc.getElementById('photosensitivity-continue');
    expect(button?.textContent).toBe('Continue');
    expect(doc.activeElement).toBe(button);
    expect(doc.getElementById('app')?.inert).toBe(true);
    expect(warning.isPhotosensitivityWarningOpen()).toBe(true);

    const gameListener = vi.fn();
    win.addEventListener('pointerdown', gameListener);
    dispatch('pointerdown', button);
    expect(gameListener).not.toHaveBeenCalled();
  });

  it('stays hidden when the dismissal is already stored', async () => {
    values.set('fourbeat-photosensitivity-v1', '1');
    const warning = await launch();
    expect(doc.getElementById('photosensitivity-warning')).toBeNull();
    expect(warning.isPhotosensitivityWarningOpen()).toBe(false);
    expect(doc.getElementById('app')?.inert).toBe(false);
    expect(frames.size).toBe(0);
  });

  it('stores the dismissal and removes the warning on Continue, including on the next launch', async () => {
    const warning = await launch();
    const button = doc.getElementById('photosensitivity-continue');
    dispatch('click', doc.getElementById('photosensitivity-title'));
    expect(doc.getElementById('photosensitivity-warning')).not.toBeNull();

    dispatch('keydown', button, { key: 'Enter', repeat: false });
    dispatch('click', button);
    expect(values.get(warning.PHOTOSENSITIVITY_KEY)).toBe('1');
    expect(doc.getElementById('photosensitivity-warning')).toBeNull();
    expect(doc.getElementById('app')?.inert).toBe(false);
    expect(warning.isPhotosensitivityWarningOpen()).toBe(false);
    expect(frames.size).toBe(0);

    expect(dispatch('keydown', button, { key: 'Enter', repeat: true })).toBe(false);
    dispatch('keyup', button, { key: 'Enter' });
    expect(dispatch('keydown', doc.body, { key: 'Enter', repeat: false })).toBe(true);

    await launch();
    expect(doc.getElementById('photosensitivity-warning')).toBeNull();
  });

  it('still dismisses when reading localStorage throws, and shows again on each launch', async () => {
    Object.defineProperty(win, 'localStorage', {
      configurable: true,
      get() { throw new Error('SecurityError'); },
    });
    for (let i = 0; i < 2; i++) {
      const warning = await launch();
      expect(doc.getElementById('photosensitivity-warning')).not.toBeNull();
      dispatch('click', doc.getElementById('photosensitivity-continue'));
      expect(doc.getElementById('photosensitivity-warning')).toBeNull();
      expect(warning.isPhotosensitivityWarningOpen()).toBe(false);
    }
  });

  it('still dismisses when writing localStorage throws', async () => {
    win.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    await launch();
    dispatch('click', doc.getElementById('photosensitivity-continue'));
    expect(doc.getElementById('photosensitivity-warning')).toBeNull();
    expect(values.size).toBe(0);
  });

  it('dismisses on a new gamepad confirm press and holds the menu for one controller poll', async () => {
    const warning = await launch();
    flushFrames();
    expect(warning.isPhotosensitivityWarningOpen()).toBe(true);
    pressed = true;
    flushFrames();
    expect(warning.isPhotosensitivityWarningOpen()).toBe(false);
    expect(values.get(warning.PHOTOSENSITIVITY_KEY)).toBe('1');
    expect(warning.photosensitivityWarningBlocksGamepad()).toBe(true);
    expect(warning.photosensitivityWarningBlocksGamepad()).toBe(false);
  });

  it('prerenders the same warning and hides it before first paint only when dismissed', async () => {
    const html = readFileSync('index.html', 'utf8');
    const warning = await launch();
    const match = html.slice(html.indexOf('<body>')).match(/<script>([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    const script = match![1];
    expect(html).toContain(warning.PHOTOSENSITIVITY_TEXT);
    expect(html.indexOf('id="photosensitivity-warning"')).toBeLessThan(html.indexOf('<div id="app"'));

    const run = (hostname: string, pathname: string, storage: () => Pick<Storage, 'getItem'>) => {
      const root = new FakeElement('html');
      const el = root.appendChild(new FakeElement('div'));
      el.id = 'photosensitivity-warning';
      const contextWindow = {
        location: { hostname, pathname },
        get localStorage() { return storage(); },
      };
      runInNewContext(script, {
        window: contextWindow,
        document: { documentElement: root, getElementById: (id: string) => root.find(id) },
      });
      return { root, shown: root.find('photosensitivity-warning') !== null };
    };

    const store = { getItem: (key: string) => values.get(key) ?? null };
    expect(run('philligoss0309-sudo.github.io', '/fourbeat/', () => store).shown).toBe(true);
    values.set(warning.PHOTOSENSITIVITY_KEY, '1');
    expect(run('philligoss0309-sudo.github.io', '/fourbeat/', () => store).shown).toBe(false);
    expect(run('philligoss0309-sudo.github.io', '/fourbeat-claude/', () => store).shown).toBe(true);
    values.set('/fourbeat-claude/:' + warning.PHOTOSENSITIVITY_KEY, '1');
    expect(run('philligoss0309-sudo.github.io', '/fourbeat-claude/', () => store).shown).toBe(false);
    expect(run('localhost', '/', () => { throw new Error('SecurityError'); }).shown).toBe(true);
  });
});
