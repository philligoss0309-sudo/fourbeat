const query = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)');

/** The device asks for less motion. One live query, cheap enough to read every frame. */
export const reducedMotion = (): boolean => query?.matches === true;
