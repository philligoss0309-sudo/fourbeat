import type { CharacterId } from '../dancers/characters';

/**
 * Why Static is on tour, and what the neon signs are. Six short chapters on the Tour screen.
 * Like every story in the game they are opt-in: a chapter only ever opens from a tap on it.
 */

export type StorySpeaker = CharacterId | 'static';

export interface Chapter {
  id: string;
  title: string;
  /** How to open it, shown while it is locked. */
  hint: string;
  /** Whose shape Static wears in this chapter. */
  shape: CharacterId;
  /** 1 while Static is all noise. Lower as it starts to settle. */
  noise: number;
  lines: readonly { speaker: StorySpeaker; text: string }[];
}

/** What the story knows about the player's tours. */
export interface StoryProgress {
  /** Static fights won. */
  restored: number;
  /** Neon signs won back. */
  signs: number;
}

const NEEDS: readonly ((p: StoryProgress) => boolean)[] = [
  () => true,
  (p) => p.restored >= 1,
  (p) => p.restored >= 5,
  (p) => p.signs >= 1,
  (p) => p.signs >= 3,
  (p) => p.signs >= 6,
];

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'lights-out',
    title: 'Lights out',
    hint: '',
    shape: 'cherry',
    noise: 1,
    lines: [
      { speaker: 'neon', text: 'Okay, who turned my sign off? It’s been buzzing over the Prism Arena door since our very first night!' },
      { speaker: 'ginger', text: 'Mine’s out too, sugar. The little boots quit kickin’ right in the middle of soundcheck.' },
      { speaker: 'cherry', text: 'Excuse me. Somebody is on my stage. Somebody with my hair.' },
      { speaker: 'static', text: 'testing. testing. is this one on.' },
      { speaker: 'cadence', text: 'It has my guard. It has my footwork. It doesn’t have the beat.' },
      { speaker: 'neon', text: 'Then we take this on the road! Seven stops, and we get every sign back.' },
    ],
  },
  {
    id: 'after-the-show',
    title: 'After the show',
    hint: 'Restore a dancer’s signal on tour',
    shape: 'sage',
    noise: 1,
    lines: [
      { speaker: 'sage', text: 'So I’m standing there, and my own face tells me to hush. Oh my gosh. So weird.' },
      { speaker: 'static', text: 'it was quiet when you left. it is always quiet when you leave.' },
      { speaker: 'sage', text: 'Wait. That’s where you’re from? The part after the show?' },
      { speaker: 'static', text: 'the lights go off. the crowd goes home. something still hums.' },
      { speaker: 'drifa', text: 'An echo, then. It wears us because we are the last thing it heard.' },
      { speaker: 'neon', text: 'Huh. So it isn’t trying to beat us. It’s trying to be us.' },
    ],
  },
  {
    id: 'four-little-noises',
    title: 'Four little noises',
    hint: 'Restore five signals',
    shape: 'ginger',
    noise: 0.98,
    lines: [
      { speaker: 'cadence', text: 'Scouting report. Skip switches lanes. Mute blocks healing. Hum drains you. Clip shrugs off sloppy hits.' },
      { speaker: 'ginger', text: 'Aw, they’re kinda cute when they’re not stompin’ all over my bass line.' },
      { speaker: 'static', text: 'skip fell off a record. mute was a button. hum lives in the amp. clip was too loud once.' },
      { speaker: 'drifa', text: 'Broken pieces of old songs. It has been carrying them.' },
      { speaker: 'cherry', text: 'Fine, that’s a little sad. I’m still popping them, darling.' },
      { speaker: 'static', text: 'pop them. they like the sound.' },
    ],
  },
  {
    id: 'the-sign-comes-on',
    title: 'The sign comes on',
    hint: 'Win a tour and restore the headliner to win back a neon sign',
    shape: 'neon',
    noise: 0.95,
    lines: [
      { speaker: 'cherry', text: 'Look at it! Look at me! Brighter than before, and I was already a lot.' },
      { speaker: 'ginger', text: 'How’d it light back up? All we did was play.' },
      { speaker: 'drifa', text: 'The signs were never wired to the wall. They burn when a crowd sings back.' },
      { speaker: 'neon', text: 'So that’s why they went dark. The halls were empty, and Static moved in.' },
      { speaker: 'static', text: 'it was warm in there.' },
    ],
  },
  {
    id: 'dead-air',
    title: 'Dead air',
    hint: 'Win back three neon signs',
    shape: 'cadence',
    noise: 0.85,
    lines: [
      { speaker: 'sage', text: 'Hey, you. You’ve been at every single show, and you’ve never clapped once.' },
      { speaker: 'static', text: 'i do not have hands. i have hiss.' },
      { speaker: 'cadence', text: 'You kept time with me for a whole round. That’s not hiss.' },
      { speaker: 'static', text: 'i wanted one song that did not stop.' },
      { speaker: 'ginger', text: 'Well, shoot. Nobody gets that one, sugar. That’s why folks yell for an encore.' },
      { speaker: 'static', text: 'encore.' },
    ],
  },
  {
    id: 'the-seventh-hook',
    title: 'The seventh hook',
    hint: 'Win back all six neon signs',
    shape: 'neon',
    noise: 0.6,
    lines: [
      { speaker: 'neon', text: 'Six dancers, six signs, every hall glowing! So why’s there a seventh hook on the wall?' },
      { speaker: 'drifa', text: 'I put it there.' },
      { speaker: 'static', text: 'that one is empty.' },
      { speaker: 'cherry', text: 'Obviously. We’re waiting on you. Stand up straight. Shoulders, darling.' },
      { speaker: 'static', text: 'it will flicker.' },
      { speaker: 'sage', text: 'It’s supposed to. That’s the pretty part.' },
      { speaker: 'cadence', text: 'You still owe me a round every tour. Don’t go easy.' },
      { speaker: 'static', text: 'same hall tomorrow?' },
    ],
  },
];

export const chapterOpen = (index: number, p: StoryProgress): boolean => NEEDS[index]?.(p) ?? false;
export const openChapters = (p: StoryProgress): number => CHAPTERS.filter((_, i) => chapterOpen(i, p)).length;
export const unreadChapters = (p: StoryProgress, read: readonly string[]): number =>
  CHAPTERS.filter((c, i) => chapterOpen(i, p) && !read.includes(c.id)).length;
