/**
 * Shows or hides a full-screen overlay canvas. An empty one still costs the browser a full-screen
 * blend every frame, so each overlay is hidden while it has nothing on it.
 */
export function showLayer(canvas: HTMLCanvasElement, shown: boolean): void {
  const value = shown ? '' : 'hidden';
  if (canvas.style && canvas.style.visibility !== value) canvas.style.visibility = value;
}
