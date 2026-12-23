/** 4 characters without the look-alikes 0/O and 1/I/L. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 4;

export function makeRoomCode(random: () => number, taken: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
    if (!taken(code)) return code;
  }
  throw new Error('No free room code');
}

export function cleanCodeInput(raw: string): string {
  return [...raw.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).slice(0, CODE_LENGTH).join('');
}

const WORDS = ['DUCK', 'MANGO', 'PIXEL', 'MOCHI', 'COMET', 'PANDA', 'NEBULA', 'WAFFLE', 'KIWI', 'BOBA', 'FOX', 'LIME'];

export function makeGuestName(random: () => number = Math.random): string {
  const word = WORDS[Math.floor(random() * WORDS.length)];
  return `${word}-${String(Math.floor(random() * 100)).padStart(2, '0')}`;
}

export const isGuestName = (name: unknown): name is string => typeof name === 'string' && /^[A-Z]{2,8}-\d{2}$/.test(name);
