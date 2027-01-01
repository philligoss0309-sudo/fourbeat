// Checks that the documents, the art files and the code still agree. `npm run audit`. What it covers: notes/AUDIT.md
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter((f) => f && existsSync(f));
const errors = [];
const warnings = [];
const count = (path, pattern) => (read(path).match(pattern) ?? []).length;

// The numbers in the bible's table.
const bible = read('GAME_BIBLE.md');
const facts = {
  Dancers: count('src/dancers/characters.ts', /^    kind: 'frames',$/gm),
  'Built-in songs': count('src/songs/tracks.ts', /^    jacket: '/gm),
  Looks: count('src/looks/index.ts', /^  \w+: \{ name: '/gm),
  'Tour stops': Number(/TOUR_STOPS = (\d+)/.exec(read('src/tour/run.ts'))?.[1]),
  'Tour upgrades': count('src/tour/catalog.ts', /^(?:  \{ |    )id: '/gm),
  'Tour story chapters': count('src/tour/story.ts', /^    id: '/gm),
};
for (const [name, actual] of Object.entries(facts)) {
  const written = new RegExp(`^\\| ${name} \\| (\\d+) \\|`, 'm').exec(bible)?.[1];
  if (Number(written) !== actual) errors.push(`GAME_BIBLE.md says ${name}: ${written ?? 'nothing'}, the code has ${actual}`);
}

// Every piece of work is in the version history.
for (const log of tracked.filter((f) => /^notes\/log\/\d.*\.md$/.test(f))) {
  if (!bible.includes(`(${log})`)) errors.push(`${log} is not linked from GAME_BIBLE.md`);
}

// Paths named in the living documents. Logs are history, so they may name files that have moved since.
const docs = ['AGENTS.md', 'ART_BIBLE.md', 'GAME_BIBLE.md', 'README.md', 'STUDIO_NOTES.md', 'notes/AGREEMENT.md', 'notes/ASSETS.md', 'notes/AUDIT.md', 'notes/to-claude.md', 'notes/to-grok.md'];
for (const doc of docs) {
  const text = read(doc);
  const named = [...text.matchAll(/`((?:src|scripts|public|worker|notes)\/[\w./-]+)`/g), ...text.matchAll(/\]\(((?:src|notes|scripts)\/[^)]+)\)/g)];
  for (const path of new Set(named.map((m) => m[1]))) if (!path.includes('..') && !existsSync(path)) errors.push(`${doc} names ${path}, which doesn't exist`);
}

// Dancer colours: the art bible against the game.
const art = read('ART_BIBLE.md');
for (const [, name, rest] of read('src/dancers/characters.ts').matchAll(/^    name: '([^']+)',([\s\S]*?)kind:/gm)) {
  const colours = [...rest.matchAll(/(?:primary|secondary|accent): '(#\w+)'/g)].map((m) => m[1]);
  const heading = art.split('\n').find((line) => line.startsWith(`### ${name}`)) ?? '';
  if (!colours.length || !colours.every((c) => heading.includes(c))) errors.push(`ART_BIBLE.md's colours for ${name} are not the game's: ${colours.join(' ')}`);
}

// Pictures and sounds the code names in full. Names built in code are not seen here.
/** Named on purpose: a picture that falls back to its PNG, and a sound still to be recorded. */
const KNOWN_GAPS = new Set(['cutins/drifa-default-cutin.webp', 'audio/sfx/rewind.mp3']);
const files = new Set(tracked);
for (const source of tracked.filter((f) => f === 'index.html' || f === 'public/sw.js' || (/^src\/.*\.(ts|css)$/.test(f) && !f.endsWith('.test.ts')))) {
  for (const [, asset] of read(source).matchAll(/['"`(]\.?\/?((?:audio|dancers|cutins|crowd|fx|fever|venue|ui|jackets|portraits|backdrops|charts)\/[\w./-]+\.(?:png|webp|mp3|json|jpg|svg))/g)) {
    if (!files.has(`public/${asset}`) && !KNOWN_GAPS.has(asset)) errors.push(`${source} names public/${asset}, which doesn't exist`);
  }
}

// This repo is public.
const secret = /\bsk-[A-Za-z0-9_-]{20,}|\bsk_[a-f0-9]{40,}|\bhf_[A-Za-z0-9]{30,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/;
const email = /[\w.+-]+@(?:gmail|outlook|hotmail|yahoo|icloud|proton|protonmail)\.\w+/i;
for (const file of tracked.filter((f) => /\.(ts|js|mjs|json|jsonc|md|html|css|yml|py|txt|sql|webmanifest)$/.test(f) && !f.endsWith('package-lock.json'))) {
  const text = read(file);
  if (secret.test(text)) errors.push(`${file} seems to hold a key`);
  if (email.test(text) && !/LICENSE/.test(file)) errors.push(`${file} holds a personal email address`);
}

// Small things that go stale.
const cache = /fourbeat-shell-(v\d+)/.exec(read('public/sw.js'))?.[1];
if (!new RegExp(`^### Unreleased.*\\b${cache}$`, 'm').test(bible) && !new RegExp(`^### \\d.*\\b${cache} `, 'm').test(bible)) warnings.push(`the build is ${cache}, and no version heading in GAME_BIBLE.md says so`);
const onDev = (log) => {
  try {
    execFileSync('git', ['cat-file', '-e', `origin/dev:${log}`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
for (const log of tracked.filter((f) => /^notes\/log\/\d.*\.md$/.test(f))) {
  const status = /^- Status: (.*)$/m.exec(read(log))?.[1];
  if (status && /ready for review|in progress/.test(status) && onDev(log)) warnings.push(`${log} is on dev, and its status says "${status.slice(0, 60)}"`);
}

for (const line of warnings) console.log(`warning  ${line}`);
for (const line of errors) console.log(`ERROR    ${line}`);
console.log(`Audit: ${errors.length} errors, ${warnings.length} warnings.`);
process.exit(errors.length ? 1 : 0);
