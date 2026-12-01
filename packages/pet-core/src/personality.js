/**
 * Generates an individual personality profile for each spawned pet instance,
 * ensuring even pets of the same species behave slightly differently.
 */

function clamp01(value) {
  return Math.max(0.1, Math.min(1, value));
}

function jitter(base, spread, rng) {
  return clamp01(base + (rng() * 2 - 1) * spread);
}

const INSTANCE_QUIRKS = Object.freeze([
  "Daydreamer",
  "Explorer",
  "Zoomy",
  "Cozy",
  "Playful",
  "Gentle",
  "Bouncy",
  "Social",
]);

export function createIndividualPersonality(species, rng = Math.random) {
  const b = species.basePersonality;
  const sleepiness = jitter(b.sleepiness, 0.16, rng);
  const energy = jitter(b.energy, 0.16, rng);
  const curiosity = jitter(b.curiosity, 0.16, rng);
  const playfulness = jitter(b.playfulness, 0.16, rng);
  const sociability = jitter(b.sociability, 0.16, rng);
  const speedMultiplier = Math.max(
    0.76,
    Math.min(1.38, b.speedMultiplier + (rng() * 2 - 1) * 0.14)
  );

  let quirk = b.traitLabel;
  if (rng() < 0.45) {
    if (sleepiness > 0.78) quirk = "Cozy Napper";
    else if (energy > 0.85) quirk = "Zoomy & Active";
    else if (curiosity > 0.85) quirk = "Curious Explorer";
    else if (sociability > 0.85) quirk = "Social Buddy";
    else quirk = INSTANCE_QUIRKS[Math.floor(rng() * INSTANCE_QUIRKS.length)];
  }

  return {
    sleepiness,
    energy,
    curiosity,
    playfulness,
    sociability,
    speedMultiplier,
    traitLabel: quirk,
  };
}
