/** Board names are made from these lists and never typed, so nobody has to police them. The server refuses any other. */
const FIRST = ['TURBO', 'COSMIC', 'NEON', 'FUZZY', 'LUCKY', 'HYPER', 'SLEEPY', 'GROOVY', 'STATIC', 'VELVET', 'PIXEL', 'SUGAR', 'LASER', 'MELLOW', 'ROYAL', 'SPICY', 'MIDNIGHT', 'BOUNCY', 'CHROME', 'SOLAR', 'DIZZY', 'FROSTY', 'GOLDEN', 'MIGHTY'];
const SECOND = ['MANGO', 'DUCK', 'COMET', 'MOCHI', 'PANDA', 'WAFFLE', 'KIWI', 'BOBA', 'FOX', 'LIME', 'NEBULA', 'OTTER', 'TIGER', 'NOODLE', 'PICKLE', 'ROCKET', 'KOALA', 'MUFFIN', 'GECKO', 'CASSETTE', 'BISCUIT', 'DOLPHIN', 'TOASTER', 'PENGUIN'];

const pick = (list: readonly string[], random: () => number): string => list[Math.floor(random() * list.length)]!;

export const makeName = (random: () => number = Math.random): string =>
  `${pick(FIRST, random)} ${pick(SECOND, random)} ${String(Math.floor(random() * 100)).padStart(2, '0')}`;

export function isName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  const [first, second, number, ...rest] = name.split(' ');
  return !rest.length && FIRST.includes(first!) && SECOND.includes(second!) && /^\d{2}$/.test(number ?? '');
}
