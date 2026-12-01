import { ActivityScheduler, PetActivity } from "./activityScheduler.js";

/**
 * Independent behaviour controller for a single pet instance.
 * Schedules randomized activities, supports temporary interruptions (e.g. clicks
 * or pet-to-pet meetings), and restores previous behaviour afterward.
 */
export class PetBehaviourController {
  constructor(species, personality, rng = Math.random) {
    this.scheduler = new ActivityScheduler(species, personality, rng);
    this.rng = rng;

    // Start in IDLE with a randomized initial timer offset so multiple pets
    // spawned together immediately diverge onto different timelines.
    this.currentActivity = PetActivity.IDLE;
    this.timer = 0.25 + rng() * 1.9;
    this.paused = false;

    this._interruptedActivity = null;
    this._interruptedTimer = 0;
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  setActivity(activity, duration = null) {
    if (this.currentActivity === PetActivity.EXITING && activity !== PetActivity.EXITING) {
      return false;
    }
    this.currentActivity = activity;
    this.timer = duration ?? this.scheduler.durationFor(activity);
    return true;
  }

  interrupt(tempActivity, duration = 1.6) {
    if (this.currentActivity === PetActivity.EXITING) return false;
    if (!this._interruptedActivity) {
      this._interruptedActivity = this.currentActivity;
      this._interruptedTimer = Math.max(0.6, this.timer);
    }
    this.currentActivity = tempActivity;
    this.timer = duration;
    return true;
  }

  beginExit() {
    this._interruptedActivity = null;
    this.paused = false;
    this.currentActivity = PetActivity.EXITING;
    this.timer = 999;
  }

  /**
   * Advance activity timer. Returns newly selected activity if changed.
   */
  update(dt, { arrivedAtTarget = false } = {}) {
    if (this.paused || this.currentActivity === PetActivity.EXITING) {
      return null;
    }

    this.timer -= dt;
    if (this.timer > 0 && !arrivedAtTarget) {
      return null;
    }

    if (this._interruptedActivity) {
      const resumed = this._interruptedActivity;
      const resumedTimer = this._interruptedTimer;
      this._interruptedActivity = null;
      this._interruptedTimer = 0;
      this.currentActivity = resumed;
      this.timer = resumedTimer;
      return resumed;
    }

    const next = this.scheduler.pickNext(this.currentActivity);
    this.setActivity(next);
    return next;
  }
}
