import { ACTIVITY_CLIP_PREFERENCE } from "./activityScheduler.js";
import { SpriteAnimationController } from "./spriteAnimator.js";

/**
 * Per-pet animation controller resolving species-specific sprite clips with
 * documented fallbacks and randomized phase offsets so pets never blink/bob in unison.
 */
export class PetAnimationController {
  constructor(species, rng = Math.random) {
    this.species = species;

    const specs = {};
    for (const [clipKey, clip] of Object.entries(species.clips)) {
      specs[clipKey] = {
        assetKey: `${species.id}:${clipKey}`,
        frameWidth: 32,
        frameHeight: 32,
        frameCount: clip.frameCount,
        fps: clip.fps,
        loop: clip.loop,
      };
    }

    this._controller = new SpriteAnimationController(specs);
    this._currentActivity = null;

    this.setActivity("IDLE");
    // Desynchronize initial animation phase across pets
    this._controller.update(rng() * 0.75);
  }

  resolveClipKey(activity) {
    const chain = ACTIVITY_CLIP_PREFERENCE[activity] || ["idle", "base"];
    for (const candidate of chain) {
      if (this.species.clips[candidate]) {
        return candidate;
      }
    }
    return "idle";
  }

  setActivity(activity, forceReset = false) {
    if (this._currentActivity === activity && !forceReset) return;
    this._currentActivity = activity;
    const clipKey = this.resolveClipKey(activity);
    this._controller.setAnimation(clipKey, { forceReset });
  }

  update(dt) {
    this._controller.update(dt);
  }

  getCurrentFrame() {
    return this._controller.getCurrentFrame();
  }
}
