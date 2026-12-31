/**
 * Safari has no canvas `filter`, so art baked through one came out sharp or fully colored there.
 * These use it where it works and pixels or resizing where it does not.
 */
import { canvasFilterSupported } from '../versions/v15';

/** Draws `img` at 0,0 on an empty canvas with its color turned down to `amount` (0 to 1). */
export function drawSaturated(g: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, amount: number): void {
  if (canvasFilterSupported(g)) {
    g.filter = `saturate(${amount.toFixed(2)})`;
    g.drawImage(img, 0, 0);
    g.filter = 'none';
    return;
  }
  g.drawImage(img, 0, 0);
  const image = g.getImageData(0, 0, g.canvas.width, g.canvas.height);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const grey = (px[i]! * 0.213 + px[i + 1]! * 0.715 + px[i + 2]! * 0.072) * (1 - amount);
    px[i] = px[i]! * amount + grey;
    px[i + 1] = px[i + 1]! * amount + grey;
    px[i + 2] = px[i + 2]! * amount + grey;
  }
  g.putImageData(image, 0, 0);
}

/** Draws `src` at 0,0 blurred by about `radius` pixels, at the context's current alpha. */
export function drawBlurred(g: CanvasRenderingContext2D, src: HTMLCanvasElement, radius: number): void {
  if (canvasFilterSupported(g)) {
    g.filter = `blur(${radius}px)`;
    g.drawImage(src, 0, 0);
    g.filter = 'none';
    return;
  }
  // Halving again and again averages the pixels, and drawing the small copy large smooths them out.
  let from = src;
  for (let size = 2; size <= Math.max(2, radius); size *= 2) {
    const half = document.createElement('canvas');
    half.width = Math.max(1, Math.ceil(from.width / 2));
    half.height = Math.max(1, Math.ceil(from.height / 2));
    const hg = half.getContext('2d');
    if (!hg) break;
    hg.imageSmoothingEnabled = true;
    hg.drawImage(from, 0, 0, half.width, half.height);
    from = half;
  }
  g.imageSmoothingEnabled = true;
  g.drawImage(from, 0, 0, src.width, src.height);
}
