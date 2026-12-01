/**
 * Registry of all 8 Pixel Pet species, their pixel-art sprite sheets,
 * animation frame specs, and species-typical behaviour traits.
 */

function standardClips(prefix, extras = {}) {
  return {
    base: { path: `${prefix}/base.png`, frameCount: 1, fps: 0, loop: false },
    idle: { path: `${prefix}/idle.png`, frameCount: 6, fps: 5, loop: true },
    walk: { path: `${prefix}/walk.png`, frameCount: 6, fps: 10, loop: true },
    run: { path: `${prefix}/run.png`, frameCount: 4, fps: 13, loop: true },
    jump: { path: `${prefix}/jump.png`, frameCount: 6, fps: 10, loop: false },
    sleep: { path: `${prefix}/sleep.png`, frameCount: 4, fps: 3, loop: true },
    sit: { path: `${prefix}/sit.png`, frameCount: 4, fps: 3, loop: true },
    happy: { path: `${prefix}/happy.png`, frameCount: 4, fps: 7, loop: true },
    surprised: { path: `${prefix}/surprised.png`, frameCount: 4, fps: 8, loop: false },
    look: { path: `${prefix}/look.png`, frameCount: 4, fps: 4, loop: true },
    ...extras,
  };
}

export const SPECIES_CATALOG = Object.freeze([
  {
    id: "mochi",
    name: "Mochi",
    speciesType: "cat",
    subtitle: "Orange & cream cat",
    personalityDesc: "Calm & curious. Loves cozy naps and gentle exploring.",
    accentColor: "#f4a261",
    basePersonality: {
      sleepiness: 0.8,
      energy: 0.48,
      curiosity: 0.72,
      playfulness: 0.58,
      sociability: 0.65,
      speedMultiplier: 0.94,
      traitLabel: "Calm & Curious",
    },
    clips: {
      // Original preserved Mochi sheets
      base: { path: "character/base.png", frameCount: 1, fps: 0, loop: false },
      idle: { path: "animations/idle.png", frameCount: 6, fps: 5, loop: true },
      walk: { path: "animations/walk.png", frameCount: 8, fps: 10, loop: true },
      jump: { path: "animations/jump.png", frameCount: 6, fps: 10, loop: false },
      sleep: { path: "animations/sleep.png", frameCount: 4, fps: 3, loop: true },
      eat: { path: "animations/eat.png", frameCount: 6, fps: 7, loop: true },
      happy: { path: "expressions/happy.png", frameCount: 4, fps: 7, loop: true },
      sad: { path: "expressions/sad.png", frameCount: 4, fps: 4, loop: true },
      surprised: { path: "expressions/surprised.png", frameCount: 4, fps: 8, loop: false },
      // Extra Mochi activity sheets
      run: { path: "pets/mochi/run.png", frameCount: 4, fps: 13, loop: true },
      sit: { path: "pets/mochi/sit.png", frameCount: 4, fps: 3, loop: true },
      groom: { path: "pets/mochi/groom.png", frameCount: 4, fps: 5, loop: true },
      stretch: { path: "pets/mochi/stretch.png", frameCount: 4, fps: 4, loop: true },
      look: { path: "pets/mochi/look.png", frameCount: 4, fps: 4, loop: true },
    },
  },
  {
    id: "coco",
    name: "Coco",
    speciesType: "dog",
    subtitle: "Cute brown puppy",
    personalityDesc: "Energetic & playful. Loves zooming and bouncy jumps.",
    accentColor: "#c68b59",
    basePersonality: {
      sleepiness: 0.3,
      energy: 0.92,
      curiosity: 0.78,
      playfulness: 0.94,
      sociability: 0.9,
      speedMultiplier: 1.2,
      traitLabel: "Energetic & Playful",
    },
    clips: standardClips("pets/coco", {
      play: { path: "pets/coco/play.png", frameCount: 4, fps: 9, loop: true },
    }),
  },
  {
    id: "luna",
    name: "Luna",
    speciesType: "cat",
    subtitle: "White & grey cat",
    personalityDesc: "Quiet & elegant. Enjoys sitting gracefully and grooming.",
    accentColor: "#9b72cf",
    basePersonality: {
      sleepiness: 0.62,
      energy: 0.42,
      curiosity: 0.56,
      playfulness: 0.46,
      sociability: 0.44,
      speedMultiplier: 0.9,
      traitLabel: "Quiet & Elegant",
    },
    clips: standardClips("pets/luna", {
      groom: { path: "pets/luna/groom.png", frameCount: 4, fps: 5, loop: true },
      stretch: { path: "pets/luna/stretch.png", frameCount: 4, fps: 4, loop: true },
    }),
  },
  {
    id: "mochi-bunny",
    name: "Mochi Bunny",
    speciesType: "rabbit",
    subtitle: "Small white rabbit",
    personalityDesc: "Gentle & bouncy. Hops about with twitchy ears.",
    accentColor: "#74c69d",
    basePersonality: {
      sleepiness: 0.45,
      energy: 0.74,
      curiosity: 0.76,
      playfulness: 0.75,
      sociability: 0.7,
      speedMultiplier: 1.06,
      traitLabel: "Bouncy & Sweet",
    },
    clips: standardClips("pets/mochi-bunny", {
      groom: { path: "pets/mochi-bunny/groom.png", frameCount: 4, fps: 5, loop: true },
    }),
  },
  {
    id: "piko",
    name: "Piko",
    speciesType: "duck",
    subtitle: "Yellow baby duck",
    personalityDesc: "Active & cheerful. Loves waddling and flapping tiny wings.",
    accentColor: "#ffd644",
    basePersonality: {
      sleepiness: 0.34,
      energy: 0.82,
      curiosity: 0.8,
      playfulness: 0.86,
      sociability: 0.84,
      speedMultiplier: 1.02,
      traitLabel: "Active & Cheerful",
    },
    clips: standardClips("pets/piko", {
      flap: { path: "pets/piko/flap.png", frameCount: 4, fps: 9, loop: true },
    }),
  },
  {
    id: "chippy",
    name: "Chippy",
    speciesType: "hamster",
    subtitle: "Small brown hamster",
    personalityDesc: "Curious & restless. Explores corners and stands tall.",
    accentColor: "#d49a6a",
    basePersonality: {
      sleepiness: 0.28,
      energy: 0.88,
      curiosity: 0.96,
      playfulness: 0.72,
      sociability: 0.6,
      speedMultiplier: 1.15,
      traitLabel: "Curious & Restless",
    },
    clips: standardClips("pets/chippy", {
      explore: { path: "pets/chippy/explore.png", frameCount: 4, fps: 6, loop: true },
    }),
  },
  {
    id: "kiwi",
    name: "Kiwi",
    speciesType: "dino",
    subtitle: "Green little dinosaur",
    personalityDesc: "Playful mini dino. Does tiny stomps and happy hops.",
    accentColor: "#6abe5f",
    basePersonality: {
      sleepiness: 0.42,
      energy: 0.7,
      curiosity: 0.75,
      playfulness: 0.84,
      sociability: 0.74,
      speedMultiplier: 0.96,
      traitLabel: "Stompy & Cheerful",
    },
    clips: standardClips("pets/kiwi", {
      stomp: { path: "pets/kiwi/stomp.png", frameCount: 4, fps: 7, loop: true },
    }),
  },
  {
    id: "snowy",
    name: "Snowy",
    speciesType: "dog",
    subtitle: "White fluffy dog",
    personalityDesc: "Friendly & affectionate. Wags tail and loves company.",
    accentColor: "#4ea8de",
    basePersonality: {
      sleepiness: 0.4,
      energy: 0.78,
      curiosity: 0.7,
      playfulness: 0.85,
      sociability: 0.95,
      speedMultiplier: 1.08,
      traitLabel: "Fluffy & Friendly",
    },
    clips: standardClips("pets/snowy", {
      play: { path: "pets/snowy/play.png", frameCount: 4, fps: 8, loop: true },
    }),
  },
]);

const SPECIES_MAP = new Map(SPECIES_CATALOG.map((s) => [s.id, s]));

export function getSpeciesById(id) {
  return SPECIES_MAP.get(id) || SPECIES_CATALOG[0];
}

export function resolveSpeciesClipUrls(species, assetsRootUrl) {
  const base = assetsRootUrl.replace(/\/+$/, "");
  const urls = {};
  for (const [clipKey, spec] of Object.entries(species.clips)) {
    urls[clipKey] = `${base}/${spec.path}`;
  }
  return urls;
}
