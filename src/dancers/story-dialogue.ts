import { CHARACTERS, portraitSrc, type CharacterId } from './characters';
import type { StoryBeat } from '../versions/v13_1';

/**
 * Full-screen dialogue screen for opt-in story beats. It only ever opens from a
 * tap on a story beat card: no auto-advance, nothing between songs.
 */

/**
 * Dialogue-only Neon bust with the cyan glowstick necklace. The live
 * portraits/neon-bust.png is left as is for the rest of the game.
 */
export const NEON_DIALOGUE_BUST = './portraits/neon-bust-dialogue.png?v=6';

export function dialogueBustSrc(id: CharacterId): string {
  return id === 'neon' ? NEON_DIALOGUE_BUST : portraitSrc(id);
}

/** Everyone who speaks in the beat, in order of first line. Its length picks the layout. */
export function dialogueCast(beat: StoryBeat): CharacterId[] {
  return [...new Set(beat.lines.map((line) => line.speaker))];
}

export function isLastLine(beat: StoryBeat, index: number): boolean {
  return index >= beat.lines.length - 1;
}

export interface StoryDialogue {
  open(beat: StoryBeat): void;
  close(): void;
}

export function createStoryDialogue(
  root: HTMLElement,
  onClose: (beat: StoryBeat) => void,
  /** Called with the line now shown, and with null when the screen closes. */
  onLine?: (beat: StoryBeat, index: number | null) => void,
): StoryDialogue {
  const part = <T extends HTMLElement>(name: string): T => {
    const el = root.querySelector<T>(`[data-dialogue="${name}"]`);
    if (!el) throw new Error(`Missing story dialogue part: ${name}`);
    return el;
  };
  const tag = part('tag');
  const title = part('title');
  const stage = part('stage');
  const box = part('box');
  const nameplate = part('name');
  const line = part('line');
  const progress = part('progress');
  const hint = part('hint');
  const next = part<HTMLButtonElement>('next');
  const closeButton = part<HTMLButtonElement>('close');

  let beat: StoryBeat | null = null;
  let index = 0;

  const show = (): void => {
    const current = beat?.lines[index];
    if (!beat || !current) return;
    const speaker = CHARACTERS[current.speaker];
    const last = isLastLine(beat, index);
    box.style.setProperty('--speaker', speaker.primary);
    nameplate.textContent = speaker.name;
    line.textContent = current.text;
    line.scrollTop = 0;
    progress.textContent = `Line ${index + 1} / ${beat.lines.length}`;
    hint.textContent = last ? 'Tap Close to return to the beat list' : 'Tap Next, or tap the dialogue window';
    if (beat) onLine?.(beat, index);
    next.textContent = last ? 'Close' : 'Next';
    next.dataset.last = String(last);
    for (const sprite of stage.children) {
      sprite.classList.toggle('speaking', (sprite as HTMLElement).dataset.speaker === current.speaker);
    }
  };

  const close = (): void => {
    const closed = beat;
    if (!closed) return;
    onLine?.(closed, null);
    beat = null;
    root.hidden = true;
    onClose(closed);
  };

  const advance = (): void => {
    if (!beat || isLastLine(beat, index)) return;
    index += 1;
    show();
  };

  next.addEventListener('click', (event) => {
    event.stopPropagation();
    if (beat && isLastLine(beat, index)) close();
    else advance();
  });
  // Tapping the window only advances; leaving always takes a Close button.
  box.addEventListener('click', advance);
  closeButton.addEventListener('click', close);

  window.addEventListener(
    'keydown',
    (event) => {
      if (!beat) return;
      // Keep game and menu shortcuts from firing underneath the overlay.
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        (document.activeElement === next ? closeButton : next).focus();
      } else if (event.key === 'Enter' || event.key === ' ') {
        // A held key must not run through the whole beat.
        if (event.repeat) event.preventDefault();
      }
    },
    { capture: true },
  );

  return {
    close,
    open(nextBeat) {
      beat = nextBeat;
      index = 0;
      const cast = dialogueCast(nextBeat);
      const owner = CHARACTERS[nextBeat.character].name;
      tag.textContent = `${owner} · Beat ${nextBeat.index} · ${nextBeat.tag}`;
      title.textContent = nextBeat.title;
      stage.dataset.cast = String(cast.length);
      stage.replaceChildren(
        ...cast.map((id) => {
          const sprite = document.createElement('figure');
          sprite.className = 'dialogue-sprite';
          sprite.dataset.speaker = id;
          sprite.style.setProperty('--glow', CHARACTERS[id].primary);
          const img = document.createElement('img');
          img.src = dialogueBustSrc(id);
          img.alt = `${CHARACTERS[id].name} portrait`;
          const chip = document.createElement('figcaption');
          chip.textContent = CHARACTERS[id].name;
          sprite.append(img, chip);
          return sprite;
        }),
      );
      root.hidden = false;
      show();
      next.focus({ preventScroll: true });
    },
  };
}
