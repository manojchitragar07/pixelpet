/**
 * Shared asset paths and display configuration for Pixel Pet desktop renderers.
 * Resolved relative to frontend/*.html so Electron loadFile() works offline.
 */

export const SPRITE_DISPLAY_SCALE = 3; // 32px * 3 = 96px crisp pixel pet

export const ASSET_URLS = Object.freeze({
  base: "../assets/character/base.png",
  bodyParts: "../assets/character/body-parts.png",
  idle: "../assets/animations/idle.png",
  walk: "../assets/animations/walk.png",
  jump: "../assets/animations/jump.png",
  sleep: "../assets/animations/sleep.png",
  eat: "../assets/animations/eat.png",
  happy: "../assets/expressions/happy.png",
  sad: "../assets/expressions/sad.png",
  surprised: "../assets/expressions/surprised.png",
});
