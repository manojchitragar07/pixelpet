/**
 * Activity definitions, readable labels, animation mappings (with documented
 * fallbacks), and personality-driven randomized scheduling.
 */

export const PetActivity = Object.freeze({
  // Basic
  IDLE: "IDLE",
  WALKING: "WALKING",
  RUNNING: "RUNNING",
  SITTING: "SITTING",
  SLEEPING: "SLEEPING",
  JUMPING: "JUMPING",
  STRETCHING: "STRETCHING",
  LOOKING_AROUND: "LOOKING_AROUND",
  BLINKING: "BLINKING",

  // Species-specific
  GROOMING: "GROOMING",
  PLAYFUL_PAW: "PLAYFUL_PAW",
  TAIL_WAGGING: "TAIL_WAGGING",
  SNIFFING: "SNIFFING",
  HOPPING: "HOPPING",
  EAR_TWITCHING: "EAR_TWITCHING",
  WADDLING: "WADDLING",
  FLAPPING_WINGS: "FLAPPING_WINGS",
  EXPLORING: "EXPLORING",
  STANDING_HIND: "STANDING_HIND",
  STOMPING: "STOMPING",
  TAIL_SWINGING: "TAIL_SWINGING",

  // Interactive / lifecycle
  HAPPY: "HAPPY",
  SURPRISED: "SURPRISED",
  FOLLOW_CURSOR: "FOLLOW_CURSOR",
  APPROACH_PET: "APPROACH_PET",
  PLAY_TOGETHER: "PLAY_TOGETHER",
  REST_TOGETHER: "REST_TOGETHER",
  EXITING: "EXITING",
});

export const ACTIVITY_LABELS = Object.freeze({
  [PetActivity.IDLE]: "Chilling",
  [PetActivity.WALKING]: "Walking",
  [PetActivity.RUNNING]: "Running",
  [PetActivity.SITTING]: "Sitting",
  [PetActivity.SLEEPING]: "Sleeping",
  [PetActivity.JUMPING]: "Jumping",
  [PetActivity.STRETCHING]: "Stretching",
  [PetActivity.LOOKING_AROUND]: "Looking around",
  [PetActivity.BLINKING]: "Blinking",
  [PetActivity.GROOMING]: "Grooming",
  [PetActivity.PLAYFUL_PAW]: "Playful paws",
  [PetActivity.TAIL_WAGGING]: "Wagging tail",
  [PetActivity.SNIFFING]: "Sniffing",
  [PetActivity.HOPPING]: "Hopping",
  [PetActivity.EAR_TWITCHING]: "Twitching ears",
  [PetActivity.WADDLING]: "Waddling",
  [PetActivity.FLAPPING_WINGS]: "Flapping wings",
  [PetActivity.EXPLORING]: "Exploring",
  [PetActivity.STANDING_HIND]: "Peeking tall",
  [PetActivity.STOMPING]: "Tiny stomps",
  [PetActivity.TAIL_SWINGING]: "Tail swinging",
  [PetActivity.HAPPY]: "Happy!",
  [PetActivity.SURPRISED]: "Surprised!",
  [PetActivity.FOLLOW_CURSOR]: "Chasing cursor",
  [PetActivity.APPROACH_PET]: "Saying hi",
  [PetActivity.PLAY_TOGETHER]: "Playing together",
  [PetActivity.REST_TOGETHER]: "Resting together",
  [PetActivity.EXITING]: "Leaving",
});

export const MOVING_ACTIVITIES = new Set([
  PetActivity.WALKING,
  PetActivity.RUNNING,
  PetActivity.HOPPING,
  PetActivity.WADDLING,
  PetActivity.EXPLORING,
  PetActivity.FOLLOW_CURSOR,
  PetActivity.APPROACH_PET,
  PetActivity.EXITING,
]);

export const AIRBORNE_ACTIVITIES = new Set([
  PetActivity.JUMPING,
  PetActivity.HOPPING,
]);

// Preferred clip keys + documented fallback chain when a species omits a specialized sheet
export const ACTIVITY_CLIP_PREFERENCE = Object.freeze({
  [PetActivity.IDLE]: ["idle", "base"],
  [PetActivity.WALKING]: ["walk", "idle"],
  [PetActivity.RUNNING]: ["run", "walk"],
  [PetActivity.SITTING]: ["sit", "idle"],
  [PetActivity.SLEEPING]: ["sleep", "sit", "idle"],
  [PetActivity.JUMPING]: ["jump", "play", "idle"],
  [PetActivity.STRETCHING]: ["stretch", "sit", "idle"],
  [PetActivity.LOOKING_AROUND]: ["look", "idle"],
  [PetActivity.BLINKING]: ["idle"],
  [PetActivity.GROOMING]: ["groom", "sit", "idle"],
  [PetActivity.PLAYFUL_PAW]: ["play", "happy", "stretch", "idle"],
  [PetActivity.TAIL_WAGGING]: ["play", "happy", "idle"],
  [PetActivity.SNIFFING]: ["look", "walk", "idle"],
  [PetActivity.HOPPING]: ["jump", "run", "walk"],
  [PetActivity.EAR_TWITCHING]: ["idle", "look"],
  [PetActivity.WADDLING]: ["walk", "idle"],
  [PetActivity.FLAPPING_WINGS]: ["flap", "happy", "jump"],
  [PetActivity.EXPLORING]: ["explore", "walk", "look"],
  [PetActivity.STANDING_HIND]: ["explore", "look", "idle"],
  [PetActivity.STOMPING]: ["stomp", "walk", "jump"],
  [PetActivity.TAIL_SWINGING]: ["stomp", "idle"],
  [PetActivity.HAPPY]: ["happy", "jump", "idle"],
  [PetActivity.SURPRISED]: ["surprised", "jump", "idle"],
  [PetActivity.FOLLOW_CURSOR]: ["run", "walk"],
  [PetActivity.APPROACH_PET]: ["walk", "run"],
  [PetActivity.PLAY_TOGETHER]: ["play", "happy", "jump"],
  [PetActivity.REST_TOGETHER]: ["sit", "sleep", "idle"],
  [PetActivity.EXITING]: ["walk", "run"],
});

function randomRange(min, max, rng) {
  return min + (max - min) * rng();
}

export class ActivityScheduler {
  constructor(species, personality, rng = Math.random) {
    this.species = species;
    this.personality = personality;
    this.rng = rng;
  }

  _buildCandidateWeights(currentActivity) {
    const p = this.personality;
    const type = this.species.speciesType;

    const weights = [
      [PetActivity.IDLE, 1.4 + (1 - p.energy) * 1.1],
      [PetActivity.WALKING, 2.5 + p.energy * 1.6],
      [PetActivity.RUNNING, 0.5 + p.energy * 1.9],
      [PetActivity.SITTING, 1.1 + (1 - p.energy) * 1.3],
      [PetActivity.SLEEPING, 0.4 + p.sleepiness * 2.1],
      [PetActivity.JUMPING, 0.5 + p.playfulness * 1.5],
      [PetActivity.LOOKING_AROUND, 0.8 + p.curiosity * 1.3],
      [PetActivity.BLINKING, 0.65],
    ];

    if (type === "cat") {
      weights.push(
        [PetActivity.GROOMING, 1.1 + (1 - p.energy) * 1.2],
        [PetActivity.STRETCHING, 0.95],
        [PetActivity.PLAYFUL_PAW, 0.65 + p.playfulness * 0.9]
      );
    } else if (type === "dog") {
      weights.push(
        [PetActivity.TAIL_WAGGING, 1.2 + p.sociability * 1.1],
        [PetActivity.SNIFFING, 1.1 + p.curiosity * 1.1]
      );
    } else if (type === "rabbit") {
      weights.push(
        [PetActivity.HOPPING, 1.8 + p.playfulness * 1.2],
        [PetActivity.EAR_TWITCHING, 1.1 + p.curiosity * 0.9],
        [PetActivity.GROOMING, 1.0]
      );
    } else if (type === "duck") {
      weights.push(
        [PetActivity.WADDLING, 2.2 + p.energy * 1.2],
        [PetActivity.FLAPPING_WINGS, 1.4 + p.playfulness * 1.2]
      );
    } else if (type === "hamster") {
      weights.push(
        [PetActivity.EXPLORING, 2.0 + p.curiosity * 1.6],
        [PetActivity.STANDING_HIND, 1.3 + p.curiosity * 1.1]
      );
    } else if (type === "dino") {
      weights.push(
        [PetActivity.STOMPING, 1.6 + p.playfulness * 1.2],
        [PetActivity.TAIL_SWINGING, 1.1]
      );
    }

    // Reduce consecutive repetition of sedentary states so pets feel dynamic
    return weights.map(([act, w]) => [
      act,
      act === currentActivity ? Math.max(0.08, w * 0.22) : w,
    ]);
  }

  pickNext(currentActivity = null) {
    const candidates = this._buildCandidateWeights(currentActivity);
    const total = candidates.reduce((acc, [, w]) => acc + w, 0);
    let roll = this.rng() * total;
    for (const [activity, weight] of candidates) {
      roll -= weight;
      if (roll <= 0) {
        return activity;
      }
    }
    return PetActivity.WALKING;
  }

  durationFor(activity) {
    switch (activity) {
      case PetActivity.SLEEPING:
        return randomRange(4.2, 8.5, this.rng);
      case PetActivity.SITTING:
      case PetActivity.GROOMING:
      case PetActivity.REST_TOGETHER:
        return randomRange(2.4, 4.8, this.rng);
      case PetActivity.STRETCHING:
      case PetActivity.BLINKING:
      case PetActivity.EAR_TWITCHING:
        return randomRange(1.4, 2.5, this.rng);
      case PetActivity.JUMPING:
        return 0.65;
      case PetActivity.RUNNING:
      case PetActivity.HOPPING:
        return randomRange(1.8, 3.6, this.rng);
      case PetActivity.WALKING:
      case PetActivity.WADDLING:
      case PetActivity.EXPLORING:
        return randomRange(2.2, 5.2, this.rng);
      default:
        return randomRange(1.8, 3.8, this.rng);
    }
  }
}
