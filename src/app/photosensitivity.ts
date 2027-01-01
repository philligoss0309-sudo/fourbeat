import { buttonDown, NAV_CONFIRM_BUTTON } from '../rules/gamepad-nav';

export const PHOTOSENSITIVITY_KEY = 'fourbeat-photosensitivity-v1';

export const PHOTOSENSITIVITY_TEXT =
  'This game contains flashing lights and rapidly changing visuals that may trigger seizures in people with photosensitive epilepsy. ' +
  'If you or anyone in your family has epilepsy or has had seizures, consult a doctor before playing. ' +
  'Stop playing right away if you feel dizzy, have altered vision, eye or muscle twitching, disorientation, or any involuntary movement.';

const INPUT_EVENTS = [
  'pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick',
  'touchstart', 'touchend', 'touchcancel', 'keydown', 'keyup', 'keypress',
  'dragenter', 'dragover', 'drop',
];

let open = false;
let gamepadHandoff = false;

export function isPhotosensitivityWarningOpen(): boolean {
  return open;
}

/** The menu's controller handler skips the warning and syncs once after it closes. */
export function photosensitivityWarningBlocksGamepad(): boolean {
  if (open) return true;
  if (!gamepadHandoff) return false;
  gamepadHandoff = false;
  return true;
}

function createWarning(): HTMLElement {
  const root = document.createElement('div');
  root.id = 'photosensitivity-warning';
  root.className = 'visuals-modal';

  const card = document.createElement('div');
  card.className = 'visuals-card';
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'photosensitivity-title');
  card.setAttribute('aria-describedby', 'photosensitivity-text');

  const head = document.createElement('div');
  head.className = 'visuals-head';
  const title = document.createElement('h2');
  title.id = 'photosensitivity-title';
  title.textContent = 'Photosensitivity warning';
  head.appendChild(title);

  const body = document.createElement('div');
  body.className = 'visuals-body';
  const text = document.createElement('p');
  text.id = 'photosensitivity-text';
  text.textContent = PHOTOSENSITIVITY_TEXT;
  body.appendChild(text);

  const foot = document.createElement('div');
  foot.className = 'visuals-foot';
  const button = document.createElement('button');
  button.id = 'photosensitivity-continue';
  button.type = 'button';
  button.textContent = 'Continue';
  foot.appendChild(button);

  card.appendChild(head);
  card.appendChild(body);
  card.appendChild(foot);
  root.appendChild(card);
  document.body.appendChild(root);
  return root;
}

export function showPhotosensitivityWarning(): void {
  if (open) return;
  let acknowledged = false;
  try {
    acknowledged = window.localStorage.getItem(PHOTOSENSITIVITY_KEY) === '1';
  } catch {
    /* Storage is unavailable: ask again on this launch. */
  }
  const existing = document.getElementById('photosensitivity-warning');
  if (acknowledged) {
    existing?.remove();
    document.documentElement.removeAttribute('data-photosensitivity-warning');
    return;
  }

  const root = existing ?? createWarning();
  const button = document.getElementById('photosensitivity-continue') as HTMLButtonElement;
  open = true;
  document.documentElement.setAttribute('data-photosensitivity-warning', '');

  const background: HTMLElement[] = [];
  for (const id of ['app', 'own-root']) {
    const el = document.getElementById(id);
    if (el && !el.inert) {
      el.inert = true;
      background.push(el);
    }
  }

  let heldKey: string | null = null;
  let raf = 0;

  const removeListeners = (): void => {
    for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, true);
    window.removeEventListener('focusin', onFocus, true);
  };

  const dismiss = (): void => {
    if (!open) return;
    try {
      window.localStorage.setItem(PHOTOSENSITIVITY_KEY, '1');
    } catch {
      /* Continue still works when the choice cannot be saved. */
    }
    open = false;
    gamepadHandoff = true;
    if (raf) cancelAnimationFrame(raf);
    button.blur();
    root.remove();
    for (const el of background) el.inert = false;
    document.documentElement.removeAttribute('data-photosensitivity-warning');
    window.removeEventListener('focusin', onFocus, true);
    // Keep guarding the key that dismissed the warning until it is released.
    if (heldKey === null) removeListeners();
  };

  const onFocus = (event: Event): void => {
    if (open && event.target !== button) button.focus({ preventScroll: true });
  };

  const onInput = (event: Event): void => {
    const keyboard = event.type === 'keydown' || event.type === 'keyup' || event.type === 'keypress';
    const key = keyboard ? (event as KeyboardEvent).key : '';
    if (!open) {
      if (keyboard && key === heldKey) {
        if (event.type === 'keydown' && !(event as KeyboardEvent).repeat) {
          heldKey = null;
          removeListeners();
          return;
        }
        event.stopImmediatePropagation();
        event.preventDefault();
        if (event.type === 'keyup') {
          heldKey = null;
          removeListeners();
        }
      }
      return;
    }

    event.stopImmediatePropagation();
    if (event.type === 'click') {
      if (event.target === button || (event.target !== null && button.contains(event.target as Node))) dismiss();
      return;
    }
    if (event.type === 'keydown') {
      if (key === 'Tab') {
        event.preventDefault();
        button.focus({ preventScroll: true });
      } else if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
        if ((event as KeyboardEvent).repeat) {
          event.preventDefault();
        } else {
          heldKey = key;
          if (document.activeElement !== button) {
            // Activate the warning's button even if focus was moved before startup finished.
            event.preventDefault();
            dismiss();
          }
        }
      }
    } else if (event.type === 'keyup' && key === heldKey) {
      // Space activates a native button on key release, so leave its default action alone.
      heldKey = null;
    } else if (event.type === 'drop') {
      event.preventDefault();
    }
  };

  for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, { capture: true, passive: false });
  window.addEventListener('focusin', onFocus, true);
  button.focus({ preventScroll: true });

  const confirmPressed = (): boolean => {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return false;
      return Array.from(navigator.getGamepads() ?? []).some(
        (pad) => Boolean(pad?.connected && buttonDown(pad, NAV_CONFIRM_BUTTON)),
      );
    } catch {
      return false;
    }
  };
  let wasPressed = confirmPressed();
  const poll = (): void => {
    raf = 0;
    if (!open) return;
    const pressed = confirmPressed();
    const confirmed = pressed && !wasPressed;
    wasPressed = pressed;
    if (confirmed) {
      dismiss();
      return;
    }
    raf = requestAnimationFrame(poll);
  };
  raf = requestAnimationFrame(poll);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.getElementById?.('app')) {
  showPhotosensitivityWarning();
}
