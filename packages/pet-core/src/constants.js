/**
 * Shared constants, states, and sprite sheet definitions for Pixel Pet.
 * Framework-agnostic so it can power both web preview and desktop companion windows.
 */

export const PetState = Object.freeze({
  IDLE: "IDLE",
  WALKING: "WALKING",
  JUMPING: "JUMPING",
  SLEEPING: "SLEEPING",
  HAPPY: "HAPPY",
  EATING: "EATING",
  EXITING: "EXITING",
});

export const PetLifecycleStatus = Object.freeze({
  AWAY: "AWAY",
  PLAYING: "PLAYING",
  LEAVING: "LEAVING",
});

export const STATUS_LABELS = Object.freeze({
  [PetLifecycleStatus.AWAY]: "Pet is away.",
  [PetLifecycleStatus.PLAYING]: "Pet is playing.",
  [PetLifecycleStatus.LEAVING]: "Pet is leaving.",
});

export const DEFAULT_ANIMATION_SPECS = Object.freeze({
  [PetState.IDLE]: {
    assetKey: "idle",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 6,
    fps: 5,
    loop: true,
  },
  [PetState.WALKING]: {
    assetKey: "walk",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 8,
    fps: 10,
    loop: true,
  },
  [PetState.JUMPING]: {
    assetKey: "jump",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 6,
    fps: 10,
    loop: false,
  },
  [PetState.SLEEPING]: {
    assetKey: "sleep",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 4,
    fps: 3,
    loop: true,
  },
  [PetState.HAPPY]: {
    assetKey: "happy",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 4,
    fps: 7,
    loop: true,
  },
  [PetState.EATING]: {
    assetKey: "eat",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 6,
    fps: 7,
    loop: true,
  },
  [PetState.EXITING]: {
    assetKey: "walk",
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 8,
    fps: 13,
    loop: true,
  },
});

export const DEFAULT_MOVEMENT_CONFIG = Object.freeze({
  walkSpeed: 74,          // px per second
  exitSpeed: 135,         // px per second when walking off stage
  jumpDuration: 0.62,     // seconds
  jumpHeight: 28,         // peak arc height in px
  jumpHorizontalBoost: 24,
  idlePauseMin: 1.2,      // seconds
  idlePauseMax: 3.4,
  sleepChance: 0.14,
  jumpChance: 0.22,
  popInDuration: 0.36,    // spawn pop-in animation seconds
  exitFadeDuration: 0.28, // fade-out at edge seconds
});
