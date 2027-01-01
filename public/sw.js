const CACHE = 'fourbeat-shell-v100';
// Sites on one host share cache storage. Anywhere but the live /fourbeat/ address gets its own store,
// so a test site and the live game never delete or serve each other's files.
const SITE = new URL(self.registration.scope).pathname;
const STORE = SITE === '/fourbeat/' ? CACHE : `${CACHE}@${SITE}`;
const isOldStore = (key) =>
  key.includes('@') ? key !== STORE && key.endsWith(`@${SITE}`) : key !== CACHE && STORE === CACHE;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './dancers/dancer-dismal-1.png?v=7',
  './dancers/dancer-dismal-2.png?v=7',
  './dancers/dancer-dismal-3.png?v=7',
  './dancers/dancer-dismal-4.png?v=7',
  './dancers/dancer-dismal-5.png?v=7',
  './dancers/dancer-dismal-6.png?v=7',
  './dancers/dancer-neutral-1.png?v=7',
  './dancers/dancer-neutral-2.png?v=7',
  './dancers/dancer-neutral-3.png?v=7',
  './dancers/dancer-neutral-4.png?v=7',
  './dancers/dancer-neutral-5.png?v=7',
  './dancers/dancer-neutral-6.png?v=7',
  './dancers/dancer-high-1.png?v=7',
  './dancers/dancer-high-2.png?v=7',
  './dancers/dancer-high-3.png?v=7',
  './dancers/dancer-high-4.png?v=7',
  './dancers/dancer-high-5.png?v=7',
  './dancers/dancer-high-6.png?v=7',
  './dancers/dancer-high-7.png?v=7',
  './dancers/dancer-high-8.png?v=7',
  './dancers/dancer-high-9.png?v=7',
  './dancers/dancer-high-10.png?v=7',
  './dancers/dancer-high-11.png?v=7',
  './dancers/dancer-high-12.png?v=7',
  './dancers/dancer-peak-1.png?v=7',
  './dancers/dancer-peak-2.png?v=7',
  './dancers/dancer-peak-3.png?v=7',
  './dancers/dancer-peak-4.png?v=7',
  './dancers/dancer-peak-5.png?v=7',
  './dancers/dancer-peak-6.png?v=7',
  './dancers/dancer-peak-7.png?v=7',
  './dancers/dancer-peak-8.png?v=7',
  './dancers/dancer-peak-9.png?v=7',
  './dancers/dancer-peak-10.png?v=7',
  './dancers/dancer-peak-11.png?v=7',
  './dancers/dancer-peak-12.png?v=7',
  './dancers/dancer-peak-13.png?v=7',
  './dancers/dancer-peak-14.png?v=7',
  './dancers/dancer-peak-15.png?v=7',
  './dancers/dancer-peak-16.png?v=7',
  './dancers/ginger-dismal-1.png?v=7',
  './dancers/ginger-dismal-2.png?v=7',
  './dancers/ginger-dismal-3.png?v=7',
  './dancers/ginger-dismal-4.png?v=7',
  './dancers/ginger-dismal-5.png?v=7',
  './dancers/ginger-dismal-6.png?v=7',
  './dancers/ginger-neutral-1.png?v=7',
  './dancers/ginger-neutral-2.png?v=7',
  './dancers/ginger-neutral-3.png?v=7',
  './dancers/ginger-neutral-4.png?v=7',
  './dancers/ginger-neutral-5.png?v=7',
  './dancers/ginger-neutral-6.png?v=7',
  './dancers/ginger-high-1.png?v=7',
  './dancers/ginger-high-2.png?v=7',
  './dancers/ginger-high-3.png?v=7',
  './dancers/ginger-high-4.png?v=7',
  './dancers/ginger-high-5.png?v=7',
  './dancers/ginger-high-6.png?v=7',
  './dancers/ginger-high-7.png?v=7',
  './dancers/ginger-high-8.png?v=7',
  './dancers/ginger-high-9.png?v=7',
  './dancers/ginger-high-10.png?v=7',
  './dancers/ginger-high-11.png?v=7',
  './dancers/ginger-high-12.png?v=7',
  './dancers/ginger-peak-1.png?v=7',
  './dancers/ginger-peak-2.png?v=7',
  './dancers/ginger-peak-3.png?v=7',
  './dancers/ginger-peak-4.png?v=7',
  './dancers/ginger-peak-5.png?v=7',
  './dancers/ginger-peak-6.png?v=7',
  './dancers/ginger-peak-7.png?v=7',
  './dancers/ginger-peak-8.png?v=7',
  './dancers/ginger-peak-9.png?v=7',
  './dancers/ginger-peak-10.png?v=7',
  './dancers/ginger-peak-11.png?v=7',
  './dancers/ginger-peak-12.png?v=7',
  './dancers/ginger-peak-13.png?v=7',
  './dancers/ginger-peak-14.png?v=7',
  './dancers/ginger-peak-15.png?v=7',
  './dancers/ginger-peak-16.png?v=7',
  './dancers/cherry-dismal-1.png?v=4',
  './dancers/cherry-dismal-2.png?v=4',
  './dancers/cherry-dismal-3.png?v=4',
  './dancers/cherry-dismal-4.png?v=4',
  './dancers/cherry-dismal-5.png?v=4',
  './dancers/cherry-dismal-6.png?v=4',
  './dancers/cherry-neutral-1.png?v=4',
  './dancers/cherry-neutral-2.png?v=4',
  './dancers/cherry-neutral-3.png?v=4',
  './dancers/cherry-neutral-4.png?v=4',
  './dancers/cherry-neutral-5.png?v=4',
  './dancers/cherry-neutral-6.png?v=4',
  './dancers/cherry-high-1.png?v=4',
  './dancers/cherry-high-2.png?v=4',
  './dancers/cherry-high-3.png?v=4',
  './dancers/cherry-high-4.png?v=4',
  './dancers/cherry-high-5.png?v=4',
  './dancers/cherry-high-6.png?v=4',
  './dancers/cherry-high-7.png?v=4',
  './dancers/cherry-high-8.png?v=4',
  './dancers/cherry-high-9.png?v=4',
  './dancers/cherry-high-10.png?v=4',
  './dancers/cherry-high-11.png?v=4',
  './dancers/cherry-high-12.png?v=4',
  './dancers/cherry-peak-1.png?v=4',
  './dancers/cherry-peak-2.png?v=4',
  './dancers/cherry-peak-3.png?v=4',
  './dancers/cherry-peak-4.png?v=4',
  './dancers/cherry-peak-5.png?v=4',
  './dancers/cherry-peak-6.png?v=4',
  './dancers/cherry-peak-7.png?v=4',
  './dancers/cherry-peak-8.png?v=4',
  './dancers/cherry-peak-9.png?v=4',
  './dancers/cherry-peak-10.png?v=4',
  './dancers/cherry-peak-11.png?v=4',
  './dancers/cherry-peak-12.png?v=4',
  './dancers/cherry-peak-13.png?v=4',
  './dancers/cherry-peak-14.png?v=4',
  './dancers/cherry-peak-15.png?v=4',
  './dancers/cherry-peak-16.png?v=4',
  './dancers/sage-dismal-1.png?v=5',
  './dancers/sage-dismal-2.png?v=5',
  './dancers/sage-dismal-3.png?v=5',
  './dancers/sage-dismal-4.png?v=5',
  './dancers/sage-dismal-5.png?v=5',
  './dancers/sage-dismal-6.png?v=5',
  './dancers/sage-neutral-1.png?v=5',
  './dancers/sage-neutral-2.png?v=5',
  './dancers/sage-neutral-3.png?v=5',
  './dancers/sage-neutral-4.png?v=5',
  './dancers/sage-neutral-5.png?v=5',
  './dancers/sage-neutral-6.png?v=5',
  './dancers/sage-high-1.png?v=5',
  './dancers/sage-high-2.png?v=5',
  './dancers/sage-high-3.png?v=5',
  './dancers/sage-high-4.png?v=5',
  './dancers/sage-high-5.png?v=5',
  './dancers/sage-high-6.png?v=5',
  './dancers/sage-high-7.png?v=5',
  './dancers/sage-high-8.png?v=5',
  './dancers/sage-high-9.png?v=5',
  './dancers/sage-high-10.png?v=5',
  './dancers/sage-high-11.png?v=5',
  './dancers/sage-high-12.png?v=5',
  './dancers/sage-peak-1.png?v=5',
  './dancers/sage-peak-2.png?v=5',
  './dancers/sage-peak-3.png?v=5',
  './dancers/sage-peak-4.png?v=5',
  './dancers/sage-peak-5.png?v=5',
  './dancers/sage-peak-6.png?v=5',
  './dancers/sage-peak-7.png?v=5',
  './dancers/sage-peak-8.png?v=5',
  './dancers/sage-peak-9.png?v=5',
  './dancers/sage-peak-10.png?v=5',
  './dancers/sage-peak-11.png?v=5',
  './dancers/sage-peak-12.png?v=5',
  './dancers/sage-peak-13.png?v=5',
  './dancers/sage-peak-14.png?v=5',
  './dancers/sage-peak-15.png?v=5',
  './dancers/sage-peak-16.png?v=5',
  './portraits/neon-bust.png?v=7',
  './portraits/neon-bust-dialogue.png?v=6',
  './jackets/jacket-neon.png?v=7',
  './jackets/thumb-neon.webp?v=7',
  './portraits/ginger-bust.png?v=7',
  './jackets/jacket-ginger.png?v=7',
  './jackets/thumb-ginger.webp?v=7',
  './portraits/cherry-bust.png?v=4',
  './jackets/jacket-cherry.png?v=4',
  './jackets/thumb-cherry.webp?v=4',
  './portraits/sage-bust.png?v=5',
  './jackets/jacket-sage.png?v=5',
  './jackets/thumb-sage.webp?v=5',
  './dancers/cadence-dismal-1.png?v=3',
  './dancers/cadence-dismal-2.png?v=3',
  './dancers/cadence-dismal-3.png?v=3',
  './dancers/cadence-dismal-4.png?v=3',
  './dancers/cadence-dismal-5.png?v=3',
  './dancers/cadence-dismal-6.png?v=3',
  './dancers/cadence-neutral-1.png?v=3',
  './dancers/cadence-neutral-2.png?v=3',
  './dancers/cadence-neutral-3.png?v=3',
  './dancers/cadence-neutral-4.png?v=3',
  './dancers/cadence-neutral-5.png?v=3',
  './dancers/cadence-neutral-6.png?v=3',
  './dancers/cadence-high-1.png?v=3',
  './dancers/cadence-high-2.png?v=3',
  './dancers/cadence-high-3.png?v=3',
  './dancers/cadence-high-4.png?v=3',
  './dancers/cadence-high-5.png?v=3',
  './dancers/cadence-high-6.png?v=3',
  './dancers/cadence-high-7.png?v=3',
  './dancers/cadence-high-8.png?v=3',
  './dancers/cadence-high-9.png?v=3',
  './dancers/cadence-high-10.png?v=3',
  './dancers/cadence-high-11.png?v=3',
  './dancers/cadence-high-12.png?v=3',
  './dancers/cadence-peak-1.png?v=3',
  './dancers/cadence-peak-2.png?v=3',
  './dancers/cadence-peak-3.png?v=3',
  './dancers/cadence-peak-4.png?v=3',
  './dancers/cadence-peak-5.png?v=3',
  './dancers/cadence-peak-6.png?v=3',
  './dancers/cadence-peak-7.png?v=3',
  './dancers/cadence-peak-8.png?v=3',
  './dancers/cadence-peak-9.png?v=3',
  './dancers/cadence-peak-10.png?v=3',
  './dancers/cadence-peak-11.png?v=3',
  './dancers/cadence-peak-12.png?v=3',
  './dancers/cadence-peak-13.png?v=3',
  './dancers/cadence-peak-14.png?v=3',
  './dancers/cadence-peak-15.png?v=3',
  './dancers/cadence-peak-16.png?v=3',
  './portraits/cadence-bust.png?v=3',
  './jackets/jacket-cadence.png?v=3',
  './jackets/thumb-cadence.webp?v=3',
  './dancers/drifa-dismal-1.png?v=1',
  './dancers/drifa-dismal-2.png?v=1',
  './dancers/drifa-dismal-3.png?v=1',
  './dancers/drifa-dismal-4.png?v=1',
  './dancers/drifa-dismal-5.png?v=1',
  './dancers/drifa-dismal-6.png?v=1',
  './dancers/drifa-neutral-1.png?v=1',
  './dancers/drifa-neutral-2.png?v=1',
  './dancers/drifa-neutral-3.png?v=1',
  './dancers/drifa-neutral-4.png?v=1',
  './dancers/drifa-neutral-5.png?v=1',
  './dancers/drifa-neutral-6.png?v=1',
  './dancers/drifa-high-1.png?v=1',
  './dancers/drifa-high-2.png?v=1',
  './dancers/drifa-high-3.png?v=1',
  './dancers/drifa-high-4.png?v=1',
  './dancers/drifa-high-5.png?v=1',
  './dancers/drifa-high-6.png?v=1',
  './dancers/drifa-high-7.png?v=1',
  './dancers/drifa-high-8.png?v=1',
  './dancers/drifa-high-9.png?v=1',
  './dancers/drifa-high-10.png?v=1',
  './dancers/drifa-high-11.png?v=1',
  './dancers/drifa-high-12.png?v=1',
  './dancers/drifa-peak-1.png?v=1',
  './dancers/drifa-peak-2.png?v=1',
  './dancers/drifa-peak-3.png?v=1',
  './dancers/drifa-peak-4.png?v=1',
  './dancers/drifa-peak-5.png?v=1',
  './dancers/drifa-peak-6.png?v=1',
  './dancers/drifa-peak-7.png?v=1',
  './dancers/drifa-peak-8.png?v=1',
  './dancers/drifa-peak-9.png?v=1',
  './dancers/drifa-peak-10.png?v=1',
  './dancers/drifa-peak-11.png?v=1',
  './dancers/drifa-peak-12.png?v=1',
  './dancers/drifa-peak-13.png?v=1',
  './dancers/drifa-peak-14.png?v=1',
  './dancers/drifa-peak-15.png?v=1',
  './dancers/drifa-peak-16.png?v=1',
  './portraits/drifa-bust.png?v=1',
  './jackets/jacket-drifa.png?v=1',
  './jackets/thumb-drifa.webp?v=1',
  './audio/vocals/countdown-3.mp3',
  './audio/vocals/countdown-2.mp3',
  './audio/vocals/countdown-1.mp3',
  './audio/vocals/countdown-go.mp3',
  './audio/vocals/neon-hype-1.mp3',
  './audio/vocals/neon-peak-1.mp3',
  './audio/vocals/ginger-hype-1.mp3',
  './audio/vocals/ginger-peak-1.mp3',
  './audio/vocals/cherry-hype-1.mp3',
  './audio/vocals/cherry-peak-1.mp3',
  './audio/vocals/sage-hype-1.mp3',
  './audio/vocals/sage-peak-1.mp3',
  './audio/vocals/cadence-hype-1.mp3',
  './audio/vocals/cadence-peak-1.mp3',
  './audio/vocals/drifa-hype-1.mp3',
  './audio/vocals/drifa-peak-1.mp3',
  './audio/names/char-neon.mp3',
  './audio/names/char-ginger.mp3',
  './audio/names/char-cherry.mp3',
  './audio/names/char-sage.mp3',
  './audio/names/char-cadence.mp3',
  './audio/versus/neon-win-1.mp3',
  './audio/versus/neon-win-2.mp3',
  './audio/versus/neon-win-3.mp3',
  './audio/versus/neon-loss-1.mp3',
  './audio/versus/neon-loss-2.mp3',
  './audio/versus/neon-loss-3.mp3',
  './audio/versus/ginger-win-1.mp3',
  './audio/versus/ginger-win-2.mp3',
  './audio/versus/ginger-win-3.mp3',
  './audio/versus/ginger-loss-1.mp3',
  './audio/versus/ginger-loss-2.mp3',
  './audio/versus/ginger-loss-3.mp3',
  './audio/versus/cherry-win-1.mp3',
  './audio/versus/cherry-win-2.mp3',
  './audio/versus/cherry-win-3.mp3',
  './audio/versus/cherry-loss-1.mp3',
  './audio/versus/cherry-loss-2.mp3',
  './audio/versus/cherry-loss-3.mp3',
  './audio/versus/sage-win-1.mp3',
  './audio/versus/sage-win-2.mp3',
  './audio/versus/sage-win-3.mp3',
  './audio/versus/sage-loss-1.mp3',
  './audio/versus/sage-loss-2.mp3',
  './audio/versus/sage-loss-3.mp3',
  './audio/versus/cadence-win-1.mp3',
  './audio/versus/cadence-win-2.mp3',
  './audio/versus/cadence-win-3.mp3',
  './audio/versus/cadence-loss-1.mp3',
  './audio/versus/cadence-loss-2.mp3',
  './audio/versus/cadence-loss-3.mp3',
  './audio/grades/neon-S-1.mp3',
  './audio/grades/neon-S-2.mp3',
  './audio/grades/neon-S-3.mp3',
  './audio/grades/neon-A-1.mp3',
  './audio/grades/neon-A-2.mp3',
  './audio/grades/neon-A-3.mp3',
  './audio/grades/neon-B-1.mp3',
  './audio/grades/neon-B-2.mp3',
  './audio/grades/neon-B-3.mp3',
  './audio/grades/neon-C-1.mp3',
  './audio/grades/neon-C-2.mp3',
  './audio/grades/neon-C-3.mp3',
  './audio/grades/neon-D-1.mp3',
  './audio/grades/neon-D-2.mp3',
  './audio/grades/neon-D-3.mp3',
  './audio/grades/ginger-S-1.mp3',
  './audio/grades/ginger-S-2.mp3',
  './audio/grades/ginger-S-3.mp3',
  './audio/grades/ginger-A-1.mp3',
  './audio/grades/ginger-A-2.mp3',
  './audio/grades/ginger-A-3.mp3',
  './audio/grades/ginger-B-1.mp3',
  './audio/grades/ginger-B-2.mp3',
  './audio/grades/ginger-B-3.mp3',
  './audio/grades/ginger-C-1.mp3',
  './audio/grades/ginger-C-2.mp3',
  './audio/grades/ginger-C-3.mp3',
  './audio/grades/ginger-D-1.mp3',
  './audio/grades/ginger-D-2.mp3',
  './audio/grades/ginger-D-3.mp3',
  './audio/grades/cherry-S-1.mp3',
  './audio/grades/cherry-S-2.mp3',
  './audio/grades/cherry-S-3.mp3',
  './audio/grades/cherry-A-1.mp3',
  './audio/grades/cherry-A-2.mp3',
  './audio/grades/cherry-A-3.mp3',
  './audio/grades/cherry-B-1.mp3',
  './audio/grades/cherry-B-2.mp3',
  './audio/grades/cherry-B-3.mp3',
  './audio/grades/cherry-C-1.mp3',
  './audio/grades/cherry-C-2.mp3',
  './audio/grades/cherry-C-3.mp3',
  './audio/grades/cherry-D-1.mp3',
  './audio/grades/cherry-D-2.mp3',
  './audio/grades/cherry-D-3.mp3',
  './audio/grades/sage-S-1.mp3',
  './audio/grades/sage-S-2.mp3',
  './audio/grades/sage-S-3.mp3',
  './audio/grades/sage-A-1.mp3',
  './audio/grades/sage-A-2.mp3',
  './audio/grades/sage-A-3.mp3',
  './audio/grades/sage-B-1.mp3',
  './audio/grades/sage-B-2.mp3',
  './audio/grades/sage-B-3.mp3',
  './audio/grades/sage-C-1.mp3',
  './audio/grades/sage-C-2.mp3',
  './audio/grades/sage-C-3.mp3',
  './audio/grades/sage-D-1.mp3',
  './audio/grades/sage-D-2.mp3',
  './audio/grades/sage-D-3.mp3',
  './audio/grades/cadence-S-1.mp3',
  './audio/grades/cadence-S-2.mp3',
  './audio/grades/cadence-S-3.mp3',
  './audio/grades/cadence-A-1.mp3',
  './audio/grades/cadence-A-2.mp3',
  './audio/grades/cadence-A-3.mp3',
  './audio/grades/cadence-B-1.mp3',
  './audio/grades/cadence-B-2.mp3',
  './audio/grades/cadence-B-3.mp3',
  './audio/grades/cadence-C-1.mp3',
  './audio/grades/cadence-C-2.mp3',
  './audio/grades/cadence-C-3.mp3',
  './audio/grades/cadence-D-1.mp3',
  './audio/grades/cadence-D-2.mp3',
  './audio/grades/cadence-D-3.mp3',
  './audio/names/char-drifa.mp3',
  './audio/tracks/neon-01-hyperdrive-neon.mp3?v=2',
  './audio/tracks/neon-02-overclocked-rush.mp3?v=2',
  './audio/tracks/ginger-01-booty-bounce-blueprint.mp3?v=2',
  './audio/tracks/ginger-02-subwoofer-rodeo.mp3?v=2',
  './audio/tracks/cherry-01-midnight-velvet.mp3?v=2',
  './audio/tracks/cherry-02-crimson-afterhours.mp3?v=2',
  './audio/tracks/sage-01-sunlit-liquid.mp3?v=2',
  './audio/tracks/sage-02-barefoot-drift.mp3?v=2',
  './audio/tracks/cadence-02-round-three.mp3?v=2',
  './audio/tracks/cadence-03-split-decision.mp3?v=2',
  // Approved vocal set: story dialogue, menu lines, Drífa grade and versus callouts.
  './audio/grades/drifa-A-1.mp3',
  './audio/grades/drifa-A-2.mp3',
  './audio/grades/drifa-A-3.mp3',
  './audio/grades/drifa-B-1.mp3',
  './audio/grades/drifa-B-2.mp3',
  './audio/grades/drifa-B-3.mp3',
  './audio/grades/drifa-C-1.mp3',
  './audio/grades/drifa-C-2.mp3',
  './audio/grades/drifa-C-3.mp3',
  './audio/grades/drifa-D-1.mp3',
  './audio/grades/drifa-D-2.mp3',
  './audio/grades/drifa-D-3.mp3',
  './audio/grades/drifa-S-1.mp3',
  './audio/grades/drifa-S-2.mp3',
  './audio/grades/drifa-S-3.mp3',
  './audio/menu/menu-equipped.mp3',
  './audio/menu/menu-locked.mp3',
  './audio/menu/menu-open.mp3',
  './audio/menu/menu-ready.mp3',
  './audio/story/cadence-beat-1/cadence-beat-1-1-cadence.mp3',
  './audio/story/cadence-beat-1/cadence-beat-1-2-neon.mp3',
  './audio/story/cadence-beat-1/cadence-beat-1-3-cadence.mp3',
  './audio/story/cadence-beat-1/cadence-beat-1-4-cadence.mp3',
  './audio/story/cadence-beat-2/cadence-beat-2-1-cherry.mp3',
  './audio/story/cadence-beat-2/cadence-beat-2-2-cadence.mp3',
  './audio/story/cadence-beat-2/cadence-beat-2-3-ginger.mp3',
  './audio/story/cadence-beat-2/cadence-beat-2-4-cadence.mp3',
  './audio/story/cadence-beat-3/cadence-beat-3-1-sage.mp3',
  './audio/story/cadence-beat-3/cadence-beat-3-2-cadence.mp3',
  './audio/story/cadence-beat-3/cadence-beat-3-3-sage.mp3',
  './audio/story/cadence-beat-3/cadence-beat-3-4-cadence.mp3',
  './audio/story/cherry-beat-1/cherry-beat-1-1-cherry.mp3',
  './audio/story/cherry-beat-1/cherry-beat-1-2-ginger.mp3',
  './audio/story/cherry-beat-1/cherry-beat-1-3-cherry.mp3',
  './audio/story/cherry-beat-1/cherry-beat-1-4-cherry.mp3',
  './audio/story/cherry-beat-2/cherry-beat-2-1-cherry.mp3',
  './audio/story/cherry-beat-2/cherry-beat-2-2-sage.mp3',
  './audio/story/cherry-beat-2/cherry-beat-2-3-cherry.mp3',
  './audio/story/cherry-beat-2/cherry-beat-2-4-sage.mp3',
  './audio/story/cherry-beat-3/cherry-beat-3-1-cherry.mp3',
  './audio/story/cherry-beat-3/cherry-beat-3-2-neon.mp3',
  './audio/story/cherry-beat-3/cherry-beat-3-3-cherry.mp3',
  './audio/story/cherry-beat-3/cherry-beat-3-4-cherry.mp3',
  './audio/story/crew-encore-finale/crew-encore-finale-1-neon.mp3',
  './audio/story/crew-encore-finale/crew-encore-finale-2-ginger.mp3',
  './audio/story/crew-encore-finale/crew-encore-finale-3-cherry.mp3',
  './audio/story/crew-encore-finale/crew-encore-finale-4-sage.mp3',
  './audio/story/crew-encore-finale/crew-encore-finale-5-neon.mp3',
  './audio/story/drifa-beat-1/drifa-beat-1-1-drifa.mp3',
  './audio/story/drifa-beat-1/drifa-beat-1-2-neon.mp3',
  './audio/story/drifa-beat-1/drifa-beat-1-3-drifa.mp3',
  './audio/story/drifa-beat-1/drifa-beat-1-4-drifa.mp3',
  './audio/story/drifa-beat-2/drifa-beat-2-1-cherry.mp3',
  './audio/story/drifa-beat-2/drifa-beat-2-2-drifa.mp3',
  './audio/story/drifa-beat-2/drifa-beat-2-3-cherry.mp3',
  './audio/story/drifa-beat-2/drifa-beat-2-4-drifa.mp3',
  './audio/story/drifa-beat-3/drifa-beat-3-1-cadence.mp3',
  './audio/story/drifa-beat-3/drifa-beat-3-2-drifa.mp3',
  './audio/story/drifa-beat-3/drifa-beat-3-3-sage.mp3',
  './audio/story/drifa-beat-3/drifa-beat-3-4-drifa.mp3',
  './audio/story/duo-cadence-cherry-1/duo-cadence-cherry-1-1-cherry.mp3',
  './audio/story/duo-cadence-cherry-1/duo-cadence-cherry-1-2-cadence.mp3',
  './audio/story/duo-cadence-cherry-1/duo-cadence-cherry-1-3-cherry.mp3',
  './audio/story/duo-cadence-cherry-1/duo-cadence-cherry-1-4-cadence.mp3',
  './audio/story/duo-cadence-ginger-1/duo-cadence-ginger-1-1-ginger.mp3',
  './audio/story/duo-cadence-ginger-1/duo-cadence-ginger-1-2-cadence.mp3',
  './audio/story/duo-cadence-ginger-1/duo-cadence-ginger-1-3-ginger.mp3',
  './audio/story/duo-cadence-ginger-1/duo-cadence-ginger-1-4-cadence.mp3',
  './audio/story/duo-cadence-neon-1/duo-cadence-neon-1-1-neon.mp3',
  './audio/story/duo-cadence-neon-1/duo-cadence-neon-1-2-cadence.mp3',
  './audio/story/duo-cadence-neon-1/duo-cadence-neon-1-3-neon.mp3',
  './audio/story/duo-cadence-neon-1/duo-cadence-neon-1-4-cadence.mp3',
  './audio/story/duo-cadence-sage-1/duo-cadence-sage-1-1-sage.mp3',
  './audio/story/duo-cadence-sage-1/duo-cadence-sage-1-2-cadence.mp3',
  './audio/story/duo-cadence-sage-1/duo-cadence-sage-1-3-sage.mp3',
  './audio/story/duo-cadence-sage-1/duo-cadence-sage-1-4-cadence.mp3',
  './audio/story/duo-cherry-sage-1/duo-cherry-sage-1-1-cherry.mp3',
  './audio/story/duo-cherry-sage-1/duo-cherry-sage-1-2-sage.mp3',
  './audio/story/duo-cherry-sage-1/duo-cherry-sage-1-3-cherry.mp3',
  './audio/story/duo-cherry-sage-1/duo-cherry-sage-1-4-sage.mp3',
  './audio/story/duo-drifa-cadence-1/duo-drifa-cadence-1-1-cadence.mp3',
  './audio/story/duo-drifa-cadence-1/duo-drifa-cadence-1-2-drifa.mp3',
  './audio/story/duo-drifa-cadence-1/duo-drifa-cadence-1-3-cadence.mp3',
  './audio/story/duo-drifa-cadence-1/duo-drifa-cadence-1-4-drifa.mp3',
  './audio/story/duo-drifa-cherry-1/duo-drifa-cherry-1-1-cherry.mp3',
  './audio/story/duo-drifa-cherry-1/duo-drifa-cherry-1-2-drifa.mp3',
  './audio/story/duo-drifa-cherry-1/duo-drifa-cherry-1-3-cherry.mp3',
  './audio/story/duo-drifa-cherry-1/duo-drifa-cherry-1-4-drifa.mp3',
  './audio/story/duo-drifa-ginger-1/duo-drifa-ginger-1-1-ginger.mp3',
  './audio/story/duo-drifa-ginger-1/duo-drifa-ginger-1-2-drifa.mp3',
  './audio/story/duo-drifa-ginger-1/duo-drifa-ginger-1-3-ginger.mp3',
  './audio/story/duo-drifa-ginger-1/duo-drifa-ginger-1-4-drifa.mp3',
  './audio/story/duo-drifa-neon-1/duo-drifa-neon-1-1-neon.mp3',
  './audio/story/duo-drifa-neon-1/duo-drifa-neon-1-2-drifa.mp3',
  './audio/story/duo-drifa-neon-1/duo-drifa-neon-1-3-neon.mp3',
  './audio/story/duo-drifa-neon-1/duo-drifa-neon-1-4-drifa.mp3',
  './audio/story/duo-drifa-sage-1/duo-drifa-sage-1-1-sage.mp3',
  './audio/story/duo-drifa-sage-1/duo-drifa-sage-1-2-drifa.mp3',
  './audio/story/duo-drifa-sage-1/duo-drifa-sage-1-3-sage.mp3',
  './audio/story/duo-drifa-sage-1/duo-drifa-sage-1-4-drifa.mp3',
  './audio/story/duo-ginger-cherry-1/duo-ginger-cherry-1-1-ginger.mp3',
  './audio/story/duo-ginger-cherry-1/duo-ginger-cherry-1-2-cherry.mp3',
  './audio/story/duo-ginger-cherry-1/duo-ginger-cherry-1-3-ginger.mp3',
  './audio/story/duo-ginger-cherry-1/duo-ginger-cherry-1-4-cherry.mp3',
  './audio/story/duo-ginger-sage-1/duo-ginger-sage-1-1-ginger.mp3',
  './audio/story/duo-ginger-sage-1/duo-ginger-sage-1-2-sage.mp3',
  './audio/story/duo-ginger-sage-1/duo-ginger-sage-1-3-ginger.mp3',
  './audio/story/duo-ginger-sage-1/duo-ginger-sage-1-4-sage.mp3',
  './audio/story/duo-neon-cherry-1/duo-neon-cherry-1-1-cherry.mp3',
  './audio/story/duo-neon-cherry-1/duo-neon-cherry-1-2-neon.mp3',
  './audio/story/duo-neon-cherry-1/duo-neon-cherry-1-3-cherry.mp3',
  './audio/story/duo-neon-cherry-1/duo-neon-cherry-1-4-neon.mp3',
  './audio/story/duo-neon-ginger-1/duo-neon-ginger-1-1-neon.mp3',
  './audio/story/duo-neon-ginger-1/duo-neon-ginger-1-2-ginger.mp3',
  './audio/story/duo-neon-ginger-1/duo-neon-ginger-1-3-neon.mp3',
  './audio/story/duo-neon-ginger-1/duo-neon-ginger-1-4-ginger.mp3',
  './audio/story/duo-neon-sage-1/duo-neon-sage-1-1-neon.mp3',
  './audio/story/duo-neon-sage-1/duo-neon-sage-1-2-sage.mp3',
  './audio/story/duo-neon-sage-1/duo-neon-sage-1-3-neon.mp3',
  './audio/story/duo-neon-sage-1/duo-neon-sage-1-4-sage.mp3',
  './audio/story/ginger-beat-1/ginger-beat-1-1-ginger.mp3',
  './audio/story/ginger-beat-1/ginger-beat-1-2-neon.mp3',
  './audio/story/ginger-beat-1/ginger-beat-1-3-ginger.mp3',
  './audio/story/ginger-beat-1/ginger-beat-1-4-ginger.mp3',
  './audio/story/ginger-beat-2/ginger-beat-2-1-ginger.mp3',
  './audio/story/ginger-beat-2/ginger-beat-2-2-sage.mp3',
  './audio/story/ginger-beat-2/ginger-beat-2-3-cherry.mp3',
  './audio/story/ginger-beat-2/ginger-beat-2-4-ginger.mp3',
  './audio/story/ginger-beat-3/ginger-beat-3-1-ginger.mp3',
  './audio/story/ginger-beat-3/ginger-beat-3-2-neon.mp3',
  './audio/story/ginger-beat-3/ginger-beat-3-3-ginger.mp3',
  './audio/story/ginger-beat-3/ginger-beat-3-4-ginger.mp3',
  './audio/story/neon-beat-1/neon-beat-1-1-neon.mp3',
  './audio/story/neon-beat-1/neon-beat-1-2-ginger.mp3',
  './audio/story/neon-beat-1/neon-beat-1-3-neon.mp3',
  './audio/story/neon-beat-1/neon-beat-1-4-sage.mp3',
  './audio/story/neon-beat-2/neon-beat-2-1-cherry.mp3',
  './audio/story/neon-beat-2/neon-beat-2-2-neon.mp3',
  './audio/story/neon-beat-2/neon-beat-2-3-cherry.mp3',
  './audio/story/neon-beat-2/neon-beat-2-4-neon.mp3',
  './audio/story/neon-beat-3/neon-beat-3-1-neon.mp3',
  './audio/story/neon-beat-3/neon-beat-3-2-ginger.mp3',
  './audio/story/neon-beat-3/neon-beat-3-3-neon.mp3',
  './audio/story/neon-beat-3/neon-beat-3-4-neon.mp3',
  './audio/story/sage-beat-1/sage-beat-1-1-sage.mp3',
  './audio/story/sage-beat-1/sage-beat-1-2-neon.mp3',
  './audio/story/sage-beat-1/sage-beat-1-3-sage.mp3',
  './audio/story/sage-beat-1/sage-beat-1-4-sage.mp3',
  './audio/story/sage-beat-2/sage-beat-2-1-ginger.mp3',
  './audio/story/sage-beat-2/sage-beat-2-2-sage.mp3',
  './audio/story/sage-beat-2/sage-beat-2-3-cherry.mp3',
  './audio/story/sage-beat-2/sage-beat-2-4-sage.mp3',
  './audio/story/sage-beat-3/sage-beat-3-1-sage.mp3',
  './audio/story/sage-beat-3/sage-beat-3-2-cherry.mp3',
  './audio/story/sage-beat-3/sage-beat-3-3-sage.mp3',
  './audio/story/sage-beat-3/sage-beat-3-4-sage.mp3',
  './audio/versus/drifa-loss-1.mp3',
  './audio/versus/drifa-loss-2.mp3',
  './audio/versus/drifa-loss-3.mp3',
  './audio/versus/drifa-win-1.mp3',
  './audio/versus/drifa-win-2.mp3',
  './audio/versus/drifa-win-3.mp3',
];

// Only the essentials are downloaded at install. Everything else listed in SHELL (songs, voices,
// dancer frames) is cached by the fetch handler the first time it is used.
// The default song, the countdown and the idle dancer frames stay in, so a first visit can play offline.
const INSTALL = SHELL.filter(
  (url) =>
    !/^\.\/(audio|dancers)\/|\/jacket-/.test(url) ||
    /neon-01-hyperdrive|\/countdown-|neutral-\d\.png/.test(url),
);

// The hashed JS and CSS named by index.html, so a first visit can reopen offline.
async function cacheBuildFiles(cache) {
  const page = await cache.match('./index.html');
  if (!page) return;
  const files = [...(await page.text()).matchAll(/(?:src|href)="(\.?\/?[^"]*assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(files);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STORE)
      // Ginger's selection line was replaced at the same URL, so skip the HTTP cache for it.
      .then(async (cache) => {
        await cache.addAll(INSTALL);
        await cacheBuildFiles(cache);
      })
      .then(() => self.skipWaiting()),
  );
});

async function pruneStaleVersionedEntries(cache) {
  const expectedByPath = new Map();
  for (const rel of SHELL) {
    try {
      const u = new URL(rel, self.location.href);
      if (u.searchParams.has('v')) {
        expectedByPath.set(u.pathname, u.search);
      }
    } catch {
      /* ignore */
    }
  }
  const reqs = await cache.keys();
  await Promise.all(
    reqs.map((req) => {
      try {
        const u = new URL(req.url);
        const expectedSearch = expectedByPath.get(u.pathname);
        if (expectedSearch && u.search !== expectedSearch) {
          return cache.delete(req);
        }
      } catch {
        /* ignore */
      }
      return Promise.resolve(false);
    }),
  );
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(isOldStore).map((key) => caches.delete(key))))
      .then(() => caches.open(STORE).then(pruneStaleVersionedEntries))
      .then(() => self.clients.claim()),
  );
});

async function store(request, response) {
  // Cache Storage rejects 206 Partial Content. Media elements (the chorus
  // preview <audio>) send Range requests, so never try to store a partial
  // response, and never let a cache write failure fail the response itself.
  if (response && response.status !== 206 && !request.headers.has('range') && (response.ok || response.type === 'opaque') && (response.type === 'basic' || response.type === 'cors' || response.type === 'opaque')) {
    try {
      const cache = await caches.open(STORE);
      await cache.put(request, response.clone());
    } catch {
      /* quota or unsupported response: still serve it */
    }
  }
  return response;
}

function cacheKeyFor(request) {
  // Range requests are keyed by URL; look the full response up by URL.
  return request.url;
}

async function rangeFromFullResponse(request, full) {
  const range = request.headers.get('range') || '';
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || !full || full.status !== 200) return null;
  const buffer = await full.clone().arrayBuffer();
  const size = buffer.byteLength;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!suffix) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  const headers = new Headers(full.headers);
  headers.set('Accept-Ranges', 'bytes');
  if (start >= size || start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, statusText: 'Range Not Satisfiable', headers });
  }
  const slice = buffer.slice(start, end + 1);
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(slice.byteLength));
  return new Response(slice, { status: 206, statusText: 'Partial Content', headers });
}

async function handleRange(request) {
  const cached = await caches.match(cacheKeyFor(request));
  if (cached) {
    const partial = await rangeFromFullResponse(request, cached);
    if (partial) return partial;
  }
  // Not cached yet: fetch the whole file without the Range header so the
  // network answers 200 (cacheable), store it, then slice the requested range.
  const headers = new Headers(request.headers);
  headers.delete('range');
  try {
    const full = await fetch(request.url, { headers, credentials: 'same-origin' });
    if (full && full.status === 200) {
      await store(new Request(request.url), full.clone());
      const partial = await rangeFromFullResponse(request, full);
      if (partial) return partial;
    }
    if (full) return full;
  } catch {
    /* fall through */
  }
  // Last resort: forward the original range request untouched, without caching.
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  const isGoogleFont = url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com';
  if (url.origin !== self.location.origin && !isGoogleFont) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => store(request, response))
        .catch(async () => (await caches.match('./index.html')) || (await caches.match('./'))),
    );
    return;
  }

  if (request.headers.has('range')) {
    event.respondWith(handleRange(request));
    return;
  }

  // Versioned (?v=) and content-hashed files never change under the same URL: no background refetch.
  const immutable = url.searchParams.has('v') || /\/assets\/.+-[\w-]{8}\.\w+$/.test(url.pathname);

  event.respondWith(
    // ignoreVary: the precached JS and CSS are asked for with an Origin header they were not stored with.
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached && immutable) return cached;
      const fetched = fetch(request)
        .then((response) => store(request, response))
        .catch(() => cached);
      return cached || fetched;
    }),
  );
});
