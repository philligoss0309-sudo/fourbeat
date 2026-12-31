const RAPID_MS = 300;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const field = target.closest('input, textarea');
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return false;
  if (field instanceof HTMLInputElement) {
    const type = field.type;
    if (type === 'range' || type === 'button' || type === 'checkbox' || type === 'radio') return false;
  }
  return true;
}

function inScrollableOverlay(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('#pause-layer, .pause-layer, .pause-overlay, .pause-card, #visuals-modal, #cosmetics-modal, #backup-modal, #results, .results-card');
}

function inPlaySurface(target: EventTarget | null): boolean {
  if (inScrollableOverlay(target)) return false;
  return target instanceof Element && !!target.closest('#play-col, #stage, #pads, #game, .pad');
}

/**
 * iOS Safari ignores user-scalable=no. touch-action does most of the work.
 * preventDefault on a rapid second touchend stops the zoom after pointerdown
 * has already scored the note, so fast pads stay playable. Text fields are
 * left alone so the YouTube link can still be edited.
 */
export function installZoomGuard(doc: Document = document): void {
  let lastEnd = 0;
  let lastX = 0;
  let lastY = 0;

  doc.addEventListener(
    'touchstart',
    (event) => {
      if (isTypingTarget(event.target) || inScrollableOverlay(event.target)) return;
      if (inPlaySurface(event.target)) return;
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    },
    { capture: true, passive: false },
  );

  doc.addEventListener(
    'touchend',
    (event) => {
      if (isTypingTarget(event.target) || inScrollableOverlay(event.target)) return;
      const now = performance.now();
      const touch = event.changedTouches ? event.changedTouches[0] : undefined;
      const x = touch ? touch.clientX : lastX;
      const y = touch ? touch.clientY : lastY;
      const rapid = lastEnd > 0 && now - lastEnd < RAPID_MS;
      const sameSpot = Math.hypot(x - lastX, y - lastY) < 32;
      lastEnd = now;
      lastX = x;
      lastY = y;
      if (rapid && sameSpot && event.cancelable) event.preventDefault();
    },
    { capture: true, passive: false },
  );

  doc.addEventListener(
    'dblclick',
    (event) => {
      if (isTypingTarget(event.target)) return;
      if (event.cancelable) event.preventDefault();
    },
    { capture: true },
  );

  for (const name of ['gesturestart', 'gesturechange', 'gestureend']) {
    doc.addEventListener(
      name,
      (event) => {
        if (event.cancelable) event.preventDefault();
      },
      { capture: true, passive: false },
    );
  }
}
