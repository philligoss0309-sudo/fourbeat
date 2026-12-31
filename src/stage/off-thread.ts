/**
 * Unpacks pictures in a worker. Safari unpacks an image bitmap on the thread that asks for it: one crowd loop
 * froze the game for about 0.2 seconds there, in the middle of a song. Chrome and Firefox never did.
 */
export interface Cut { x: number; y: number; w: number; h: number }

/** Runs in the worker, on its own: it can use nothing from this file. */
const WORK = `onmessage = async ({ data: { id, blob, cuts } }) => {
  const out = [];
  try {
    const sheet = await createImageBitmap(blob);
    if (!cuts) out.push(sheet);
    else {
      for (const c of cuts) out.push(await createImageBitmap(sheet, c.x, c.y, c.w, c.h));
      sheet.close();
    }
    postMessage({ id, out }, out);
  } catch {
    for (const b of out) b.close();
    postMessage({ id, out: null });
  }
};`;

type Done = (out: ImageBitmap[] | null) => void;
const waiting = new Map<number, Done>();
let worker: Worker | null | undefined;
let last = 0;

function start(): Worker | null {
  if (typeof Worker !== 'function' || typeof createImageBitmap !== 'function' || typeof URL.createObjectURL !== 'function') return null;
  try {
    const url = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = ({ data }: MessageEvent<{ id: number; out: ImageBitmap[] | null }>) => {
      URL.revokeObjectURL(url);
      waiting.get(data.id)?.(data.out);
      waiting.delete(data.id);
    };
    w.onerror = () => {
      // No worker here after all: everyone waiting, and everyone after them, unpacks on the page.
      worker = null;
      for (const done of waiting.values()) done(null);
      waiting.clear();
    };
    return w;
  } catch {
    return null;
  }
}

/** The whole picture as one bitmap, or one bitmap per cut. Null where this can't be done off the main thread. Never rejects. */
export function unpackOffThread(blob: Blob, cuts: readonly Cut[] | null = null): Promise<ImageBitmap[] | null> {
  if (worker === undefined) worker = start();
  const w = worker;
  if (!w) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = ++last;
    waiting.set(id, resolve);
    w.postMessage({ id, blob, cuts });
  });
}

/** One picture ready to draw without a pause, however the browser manages it. Null if it can't be loaded. Never rejects. */
export async function pictureOffThread(src: string): Promise<ImageBitmap | HTMLImageElement | null> {
  try {
    const file = await fetch(src);
    const out = file.ok ? await unpackOffThread(await file.blob()) : null;
    if (out?.[0]) return out[0];
  } catch {
    // The image element below gets its own try.
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  try {
    await img.decode();
  } catch {
    // Some browsers refuse to decode ahead and still draw the picture.
  }
  return img.naturalWidth > 1 ? img : null;
}
