import { DRIFA_PROFILE } from './drifa-narrative';
import { portraitSrc, jacketSrc, type CharacterId } from './characters';

export interface IdolProfile {
  id: CharacterId;
  role: string;
  portrait: string;
  jacket: string;
  quote: string;
  food: string;
  blood: string;
  likes: string;
  dislikes: string;
  crew: string;
  summary: string;
}

/** Idol profile cards from /workspace/fourbeat/CHARACTER_PROFILES.md (Narrative & Progression). */
export const IDOL_PROFILES: Record<CharacterId, IdolProfile> = {
  neon: {
    id: 'neon',
    role: 'Lead Dancer',
    portrait: portraitSrc('neon'),
    jacket: jacketSrc('neon'),
    quote: 'Opening night starts now. Let’s hit a full combo!',
    food: 'Strawberry parfaits & fizzy berry soda',
    blood: 'O',
    likes: 'Night-time arcade runs, hyping up the crowd, matching glow sticks, nailing a clean full combo',
    dislikes: 'Dead batteries, gloomy rooms, skipping warm-ups',
    crew: 'Adores the whole squad as the unofficial team captain, and loves trading high-fives with Ginger before every set.',
    summary:
      'Neon is Fourbeat\u2019s bright, unstoppable frontwoman who treats every track like opening night at a sold-out arena. Rocking futuristic glow accents and balanced all-around choreography, she turns nervous warm-ups into pure main-stage electric energy the second the beat drops. Whether you\u2019re chasing your first combo or riding a Peak fever streak, she\u2019s always smiling right back at you and cheering you on.',
  },
  ginger: {
    id: 'ginger',
    role: 'Sporty Groove',
    portrait: portraitSrc('ginger'),
    jacket: jacketSrc('ginger'),
    quote: 'Boot-scootin\u2019 warm-ups first, sugar. Then we bring the bass!',
    food: 'Honey-butter biscuits & peach cobbler',
    blood: 'B',
    likes: 'Bass-heavy grooves, boot-scootin\u2019 warm-ups, showing off her hip-shake, sunny road trips',
    dislikes: 'Sitting still, tight dress codes, people who don\u2019t dance at parties',
    crew: 'Best hype-buddies with Neon, and loves teasing Cherry whenever she gets too dramatic before going onstage.',
    summary:
      'Ginger brings warm Texas charm and boundless sporty energy to the Fourbeat stage, goggles pushed up and ponytail bouncing to every bassline. Dressed in her signature orange top, khaki mini-shorts over black spats, and stomping boots, she steals the spotlight with cheeky over-the-shoulder glances and playful hip-shake moves. She\u2019s equal parts down-home sweetheart and fearless show-off who turns every high-tempo track into a backyard block party.',
  },
  cherry: {
    id: 'cherry',
    role: 'Idol Showstopper',
    portrait: portraitSrc('cherry'),
    jacket: jacketSrc('cherry'),
    quote: 'Cameras ready? Good. This one\u2019s my encore!',
    food: 'Chocolate-dipped cherries & iced vanilla lattes',
    blood: 'A',
    likes: 'Camera flashes, dramatic entrances, sparkly lip gloss, knowing everyone is looking at her',
    dislikes: 'Bad lighting, wrinkled ribbons, missing a beat in front of the crowd',
    crew: 'Secretly looks up to Neon\u2019s effortless confidence, banter-sparring with Ginger, and always tries to get Sage to wear matching heels (Sage never does).',
    summary:
      'Cherry is Fourbeat\u2019s resident spotlight queen, serving bubbly Valley Girl drama and classic heart-fluttering idol charm from the very first measure. Styled in her rich red corset top, pleated mini-skirt, and garter thigh-highs, she shifts from a bashful pout on a rough streak to a full winking, kiss-blowing showstopper at Peak. She lives for the cameras and the cheers, making every single combo feel like her own personal encore.',
  },
  sage: {
    id: 'sage',
    role: 'Capoeira Cat-Girl',
    portrait: portraitSrc('sage'),
    jacket: jacketSrc('sage'),
    quote: 'Mmm, this groove is so fun. Let\u2019s just vibe.',
    food: 'Matcha mochi & spicy tuna hand rolls',
    blood: 'AB',
    likes: 'Barefoot dance floors, sunlit naps, wild mid-air spins, vibing to a smooth groove',
    dislikes: 'Wearing shoes, strict rules, anyone killing the mood',
    crew: 'Adores Cherry\u2019s over-the-top hype because it makes her laugh, and loves turning Ginger\u2019s warm-ups into impromptu handstand contests.',
    summary:
      'Sage is Fourbeat\u2019s effortlessly cool cat-girl breakdancer who treats gravity like a polite suggestion and every song like a fun hangout. Barefoot in pink ankle wraps, baggy gray cargos, and her sleek painted-on top, she flows straight from a relaxed capoeira sway into sweeping kicks and one-hand mid-air splits. Her chill, sun-warmed energy keeps the whole crew grounded right up until she flips upside down and steals the entire room.',
  },
  // Shipped. Copy: /workspace/fourbeat/CHARACTER_PROFILES.md.
  cadence: {
    id: 'cadence',
    role: 'Pop-Punk Boxer',
    portrait: portraitSrc('cadence'),
    jacket: jacketSrc('cadence'),
    quote: 'Guard up. Count it with me. One, two, three!',
    food: "Cinnamon churros & horchata",
    blood: "A",
    likes: "Shadowboxing to a fast count, pop-punk guitar riffs, perfectly taped wraps, landing a clean three-punch combo on the beat",
    dislikes: "Being caught smiling mid-round, loose socks, anyone calling her \"cute\" right before a match",
    crew: "Treats Neon like a sparring captain she secretly wants to impress, trades training drills with Ginger, gets flustered whenever Cherry calls her adorable, and respects Sage's calm footwork more than she'll admit.",
    summary: "Cadence is Fourbeat's shortest dancer and its most serious one, a pop-punk boxer who steps onstage like the bell just rang. In an oversized black sleeveless hoodie vest with the hood down, compression shorts, striped mid-calf athletic socks, huge round glasses with thick spiral swirls, and a cross on a chain, she throws exaggerated boxing combinations, slips and ducks on the off-beats, and hits big iconic boxer poses built on muscular arms, abs, back, thighs, and glutes. She holds a dead-serious stare through every combo, then goes bright red the second someone cheers for her, which is exactly why the crowd can't look away.",
  },
  drifa: { ...DRIFA_PROFILE, portrait: portraitSrc('drifa'), jacket: jacketSrc('drifa') },
};

/** Built-in demo track -> character whose jacket fronts that song card. */
export const TRACK_JACKET_OWNER = {
  'neon-01': 'neon',
  'neon-02': 'neon',
  'ginger-01': 'ginger',
  'ginger-02': 'ginger',
  'cherry-01': 'cherry',
  'cherry-02': 'cherry',
  'drifa-01': 'drifa',
  'drifa-02': 'drifa',
  'drifa-03': 'drifa',
  'sage-01': 'sage',
  'sage-02': 'sage',
} as const;
