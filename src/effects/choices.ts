/**
 * The two spots where these effects meet the picture-in-picture window. Patrick has not chosen there yet,
 * so each can go back to what the game did before by changing one word here.
 */
export const EFFECT_CHOICES: {
  /** 'slash': the cut-in with sound, in versus and Tour. 'classic': the silent combo pop-in single player has. */
  streak: 'slash' | 'classic';
  /** 'stamp': the winner takes the screen before the results page. 'classic': straight to the results page. */
  results: 'stamp' | 'classic';
} = { streak: 'slash', results: 'stamp' };
