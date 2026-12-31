/**
 * Drífa staged narrative copy, from
 * /workspace/fourbeat-drifa-production/narrative/DRIFA_NARRATIVE_STAGED.md (exact copy).
 *
 * Read by IDOL_PROFILES, STORY_BEATS and RESULTS_VICTORY_QUIPS.
 * Gap moe is not in this copy. Story beats are strictly opt-in.
 */
import type { CharacterId } from './characters';

export type DrifaSpeaker = CharacterId | 'drifa';

export const DRIFA_PROFILE = {
  id: 'drifa',
  role: 'Death Metal Ice Queen',
  portrait: './portraits/drifa-bust.png',
  jacket: './jackets/jacket-drifa.png',
  quote: 'Bow to the frost. Then try to keep up.',
  food: 'Icelandic skyr with wild blueberries & dark rye bread',
  blood: 'O',
  likes: 'Frost on the windows, guttural growls, heavy platform boots, holding the last note until the room goes quiet',
  dislikes: 'Lukewarm applause, being told to smile, anyone calling her look "just a costume"',
  crew: "Lets Neon try to win her over and secretly enjoys it, refuses Ginger's bounce lessons but taps one boot on the beat, stares down Cherry until Cherry blinks first, finds Sage's calm funny, and earns Cadence's respect as a senior fighter.",
  summary:
    'Drífa is Fourbeat\'s tallest dancer and its ice queen, an Icelandic death metal powerhouse who steps onstage like she owns Snowdrift Hall. In black-and-white corpse paint, with long platinum blonde hair, black leather, and a build of heavy shoulders, arms, and legs, she stomps, headbangs, and whips her hair through every beat, then settles back into a cold, regal stare. She never breaks her cool, but a tiny smirk after a perfect combo gives away how much she loves the crowd.',
} as const;

export interface DrifaStoryBeat {
  id: string;
  character: 'drifa';
  category: 'solo' | 'duo';
  index: 1 | 2 | 3;
  tag: 'Backstage Intro' | 'Mid-Journey Spark' | 'Alt-Outfit Unlock' | 'Duo Beat';
  title: string;
  outfitConcept?: string;
  unlockHint: string;
  lines: readonly { speaker: DrifaSpeaker; text: string }[];
  readonly optInOnly: true;
}

export const DRIFA_STORY_BEATS: readonly DrifaStoryBeat[] = [
  {
    id: 'drifa-beat-1',
    character: 'drifa',
    category: 'solo',
    index: 1,
    tag: 'Backstage Intro',
    title: 'The Frost Arrives',
    unlockHint: 'Unlocked from start',
    optInOnly: true,
    lines: [
      { speaker: 'drifa', text: 'The hall is cold. Good. Cold keeps the beat sharp.' },
      { speaker: 'neon', text: 'Drífa! Welcome to the crew! High-five?' },
      { speaker: 'drifa', text: '...Perhaps later. First, show me you can keep up.' },
      { speaker: 'drifa', text: 'Stand tall. The frost does not rush.' },
    ],
  },
  {
    id: 'drifa-beat-2',
    character: 'drifa',
    category: 'solo',
    index: 2,
    tag: 'Mid-Journey Spark',
    title: 'Blink First',
    unlockHint: 'Clear 2 songs as Drífa',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: 'Okay, corpse paint? Bold. But the spotlight is still mine, darling.' },
      { speaker: 'drifa', text: 'Then take it. I will still be the last thing they remember.' },
      { speaker: 'cherry', text: "Ugh, why won't you blink?!" },
      { speaker: 'drifa', text: 'Because queens do not blink first.' },
    ],
  },
  {
    id: 'drifa-beat-3',
    character: 'drifa',
    category: 'solo',
    index: 3,
    tag: 'Alt-Outfit Unlock',
    title: 'A Quiet Thaw',
    outfitConcept: 'Frost Court Stage Coat',
    unlockHint: 'Hit 100+ Max Combo as Drífa, or clear two of her songs',
    optInOnly: true,
    lines: [
      { speaker: 'cadence', text: 'You never flinch. How do you stay that calm?' },
      { speaker: 'drifa', text: 'I do not stay calm. I decide when the storm comes.' },
      { speaker: 'sage', text: 'Haha, and then she smiles a tiny bit. I saw it.' },
      { speaker: 'drifa', text: '...You saw nothing. Again.' },
    ],
  },
  {
    id: 'duo-drifa-neon-1',
    character: 'drifa',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Prism Frost',
    unlockHint: 'Trigger the Drífa + Neon 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: 'Drífa! Fifty combo, and your stomp landed right on my drop! That was huge!' },
      { speaker: 'drifa', text: 'Your light is loud. It did not break my frost.' },
      { speaker: 'neon', text: 'So... high-five? Just one?' },
      { speaker: 'drifa', text: '...One. Do not tell the others.' },
    ],
  },
  {
    id: 'duo-drifa-ginger-1',
    character: 'drifa',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Rodeo Frost',
    unlockHint: 'Trigger the Drífa + Ginger 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: 'Ha! Fifty combo, sugar, and you finally tapped that boot on my bounce!' },
      { speaker: 'drifa', text: 'Once. It was a decision, not a bounce.' },
      { speaker: 'ginger', text: 'Sure, sure. Your hair whip nearly took my goggles off!' },
      { speaker: 'drifa', text: 'Then keep up, cowgirl. The storm is not finished.' },
    ],
  },
  {
    id: 'duo-drifa-cherry-1',
    character: 'drifa',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Velvet Frost',
    unlockHint: 'Trigger the Drífa + Cherry 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: "Fifty combo, and somehow we're both the center of attention? Unacceptable. And fabulous." },
      { speaker: 'drifa', text: 'Share the spotlight, Cherry. The frost does not compete. It stays.' },
      { speaker: 'cherry', text: "Fine, but I'm keeping the sparkle." },
      { speaker: 'drifa', text: 'Keep it. I will keep the silence after the last note.' },
    ],
  },
  {
    id: 'duo-drifa-sage-1',
    character: 'drifa',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Moonlit Frost',
    unlockHint: 'Trigger the Drífa + Sage 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'sage', text: 'Fifty combo, and your heavy stomps just slid right into my flow. Wild.' },
      { speaker: 'drifa', text: 'You move like warm air. I move like ice. It held.' },
      { speaker: 'sage', text: 'Haha, ice and breeze. Weirdly cozy.' },
      { speaker: 'drifa', text: 'Do not call it cozy. ...Call it balanced.' },
    ],
  },
  {
    id: 'duo-drifa-cadence-1',
    character: 'drifa',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Bell Frost',
    unlockHint: 'Trigger the Drífa + Cadence 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'cadence', text: 'Fifty combo. Your stomps hit every count I called.' },
      { speaker: 'drifa', text: 'Good guard, Cadence. You did not flinch.' },
      { speaker: 'cadence', text: 'Neither did you. ...Was that a compliment?' },
      { speaker: 'drifa', text: 'It was. Take it, and keep your guard up.' },
    ],
  },
];

/** Unlock rules to add to checkBeatUnlock when her beats move into STORY_BEATS. */
export const DRIFA_BEAT_UNLOCKS = {
  'drifa-beat-1': 'unlocked from start',
  'drifa-beat-2': 'clearsByChar.drifa >= 2',
  'drifa-beat-3': 'bestComboByChar.drifa >= 100 || two distinct drifa songs cleared',
  'duo-drifa-neon-1': "duoLinkUpPairs includes 'drifa-neon'",
  'duo-drifa-ginger-1': "duoLinkUpPairs includes 'drifa-ginger'",
  'duo-drifa-cherry-1': "duoLinkUpPairs includes 'drifa-cherry'",
  'duo-drifa-sage-1': "duoLinkUpPairs includes 'drifa-sage'",
  'duo-drifa-cadence-1': "duoLinkUpPairs includes 'drifa-cadence'",
} as const;

export const DRIFA_RESULTS_VICTORY_QUIPS = {
  s_fc: 'Perfect. The frost held. You may applaud. Briefly.',
  clear: 'Acceptable. Again, and make it heavier.',
  retry: 'The cold slipped. Stand up. We go again.',
} as const;

/**
 * Staged voice files (copied unchanged from /workspace/fourbeat-drifa-production/voice/).
 * Not registered in barks.ts: NAME_CALLOUT_SRCS is keyed by CharacterId and every listed
 * name is preloaded. Limits: cut from unsaved Voice Design preview B (eleven_ttv_v4), not
 * eleven_v4 roster speech; peak has no separate rasp; accent and soft start need SmokeDuck's ear.
 */
export const DRIFA_VOICE_SRCS = {
  name: './audio/names/char-drifa.mp3',
  hype: './audio/vocals/drifa-hype-1.mp3',
  peak: './audio/vocals/drifa-peak-1.mp3',
} as const;
