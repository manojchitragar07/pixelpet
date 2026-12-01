/**
 * Shared asset paths and public client configuration for Pixel Pet.
 * Only public Supabase URL and publishable key are kept here; secret keys
 * never leave Electron's main process.
 */

export const SPRITE_DISPLAY_SCALE = 3; // 32px * 3 = 96px crisp pixel pet

export const PUBLIC_SUPABASE_CONFIG = Object.freeze({
  url: "https://angzxwmcllgdibrwymsi.supabase.co",
  publishableKey: "sb_publishable_H-rPNoYN-hTv2dLeAgjWZg_5kfqBptw",
});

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
