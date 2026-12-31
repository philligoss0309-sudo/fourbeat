/** How long a hidden canvas keeps its pixels. Longer than the gap between two uses in a row. */
const KEEP_MS = 2000;
const freed = new WeakMap<HTMLCanvasElement, readonly [number, number]>();
const timers = new WeakMap<HTMLCanvasElement, ReturnType<typeof setTimeout>>();

/**
 * Shows or hides a full-screen overlay canvas. An empty one still costs the browser a full-screen
 * blend every frame, so overlays stay hidden while they have nothing on them. Hidden for a while, it also
 * gives its pixels back: 5 to 14 MB each, several times over on a phone.
 * True when the canvas was just given pixels again: it is blank, and its context is back to defaults.
 */
export function showLayer(canvas: HTMLCanvasElement, shown: boolean): boolean {
  const value = shown ? '' : 'hidden';
  if (!canvas.style || canvas.style.visibility === value) return false;
  canvas.style.visibility = value;
  clearTimeout(timers.get(canvas));
  if (!shown) {
    timers.set(canvas, setTimeout(() => {
      if (canvas.width * canvas.height < 2) return;
      freed.set(canvas, [canvas.width, canvas.height]);
      canvas.width = canvas.height = 0;
    }, KEEP_MS));
    return false;
  }
  const size = freed.get(canvas);
  freed.delete(canvas);
  if (!size || canvas.width > 0) return false;
  [canvas.width, canvas.height] = size;
  return true;
}
