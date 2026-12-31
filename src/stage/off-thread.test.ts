import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeWorker {
  static last: FakeWorker;
  sent: { id: number; cuts: unknown }[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { FakeWorker.last = this; }
  postMessage(m: { id: number; cuts: unknown }): void { this.sent.push(m); }
}

describe('unpacking pictures off the main thread', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('says so where there is no worker, so the page unpacks as before', async () => {
    vi.stubGlobal('Worker', undefined);
    const { unpackOffThread } = await import('./off-thread');
    expect(await unpackOffThread(new Blob(['x']))).toBeNull();
  });

  it('gives each caller its own pictures, whatever order they come back in', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('createImageBitmap', () => undefined);
    const { unpackOffThread } = await import('./off-thread');
    const a = unpackOffThread(new Blob(['a']), [{ x: 0, y: 0, w: 1, h: 1 }]);
    const b = unpackOffThread(new Blob(['b']));
    const w = FakeWorker.last;
    w.onmessage!({ data: { id: w.sent[1]!.id, out: ['b'] } });
    w.onmessage!({ data: { id: w.sent[0]!.id, out: ['a'] } });
    expect(await a).toEqual(['a']);
    expect(await b).toEqual(['b']);
  });

  it('lets nobody wait on a worker that fails to run', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('createImageBitmap', () => undefined);
    const { unpackOffThread } = await import('./off-thread');
    const waiting = unpackOffThread(new Blob(['a']));
    FakeWorker.last.onerror!();
    expect(await waiting).toBeNull();
    expect(await unpackOffThread(new Blob(['b']))).toBeNull();
  });
});
