import { ACTIVITY_LABELS, PetActivity } from "./activityScheduler.js";
import { createIndividualPersonality } from "./personality.js";
import { PetAnimationController } from "./petAnimationController.js";
import { PetBehaviourController } from "./petBehaviourController.js";
import { PetMovementController } from "./petMovementController.js";

/**
 * Self-contained state & controllers for a single active pet on the desktop.
 */
export class PetInstance {
  constructor({
    id,
    dbId = null,
    species,
    displayName,
    personality = null,
    settings = null,
    bounds,
    rng = Math.random,
  }) {
    this.id = id;
    this.dbId = dbId || id;
    this.species = species;
    this.displayName = displayName;
    this.rng = rng;

    this.personality =
      personality && typeof personality === "object"
        ? { ...createIndividualPersonality(species, rng), ...personality }
        : createIndividualPersonality(species, rng);
    this.settings = {
      movement_speed: 1.0,
      sound_enabled: false,
      animation_preferences: {},
      activity_preferences: {},
      ...(settings || {}),
    };

    this.behaviour = new PetBehaviourController(species, this.personality, rng);
    this.movement = new PetMovementController(this.personality, rng);
    this.movement.setSpeedScale(this.settings.movement_speed);
    this.animation = new PetAnimationController(species, rng);

    this.movement.setBounds(bounds);
    this.movement.spawnAt();

    this.dragging = false;
    this.isExiting = false;
    this.interactionCooldown = 2 + rng() * 3;
    this.cursorCooldown = 4 + rng() * 5;
    this.companionGraceTimer = 0;

    // Immediately kick off a slightly staggered first activity
    const first = this.behaviour.scheduler.pickNext(null);
    if (rng() < 0.72) {
      this.behaviour.setActivity(first);
      this.movement.pickTargetForActivity(first);
      this.animation.setActivity(first);
    }
  }

  get activity() {
    return this.behaviour.currentActivity;
  }

  get paused() {
    return this.behaviour.paused;
  }

  setPaused(paused) {
    this.behaviour.setPaused(paused);
  }

  applySettings(nextSettings = {}) {
    this.settings = { ...this.settings, ...nextSettings };
    if (nextSettings.movement_speed !== undefined) {
      this.movement.setSpeedScale(nextSettings.movement_speed);
    }
  }

  interrupt(activity, duration = 1.6, targetPoint = null) {
    if (this.isExiting || this.paused) return false;
    const ok = this.behaviour.interrupt(activity, duration);
    if (!ok) return false;
    if (targetPoint) {
      this.movement.setTargetPoint(targetPoint.x, targetPoint.y);
    } else {
      this.movement.pickTargetForActivity(activity);
    }
    this.animation.setActivity(activity, true);
    return true;
  }

  beginExit(edgeMargin = 64) {
    if (this.isExiting) return false;
    this.isExiting = true;
    this.dragging = false;
    this.behaviour.beginExit();
    this.movement.startExit(edgeMargin);
    this.animation.setActivity(PetActivity.EXITING, true);
    return true;
  }

  update(dt, allPets) {
    this.interactionCooldown = Math.max(0, this.interactionCooldown - dt);
    this.cursorCooldown = Math.max(0, this.cursorCooldown - dt);
    this.companionGraceTimer = Math.max(0, this.companionGraceTimer - dt);

    if (this.paused) {
      return { activityChanged: false, exitCompleted: false };
    }

    if (this.dragging) {
      this.animation.setActivity(PetActivity.IDLE);
      this.animation.update(dt);
      return { activityChanged: false, exitCompleted: false };
    }

    this.animation.setActivity(this.behaviour.currentActivity);
    this.animation.update(dt);

    const moveRes = this.movement.update(dt, this.behaviour.currentActivity);
    if (moveRes.exitCompleted) {
      return { activityChanged: false, exitCompleted: true };
    }

    this.movement.applySeparation(
      dt,
      allPets,
      this.id,
      this.companionGraceTimer > 0
    );

    const nextAct = this.behaviour.update(dt, {
      arrivedAtTarget: moveRes.arrived,
    });
    if (nextAct) {
      this.movement.pickTargetForActivity(nextAct);
      this.animation.setActivity(nextAct);
      return { activityChanged: true, exitCompleted: false };
    }

    return { activityChanged: false, exitCompleted: false };
  }

  toSnapshot() {
    return {
      id: this.id,
      dbId: this.dbId,
      speciesId: this.species.id,
      name: this.displayName,
      speciesName: this.species.name,
      speciesType: this.species.speciesType,
      accentColor: this.species.accentColor,
      iconPath: this.species.clips.base.path,
      personality: this.personality,
      settings: this.settings,
      activity: this.behaviour.currentActivity,
      activityLabel:
        ACTIVITY_LABELS[this.behaviour.currentActivity] ||
        this.behaviour.currentActivity,
      personalityLabel: this.personality.traitLabel,
      paused: this.behaviour.paused,
      isExiting: this.isExiting,
    };
  }

  toRenderState() {
    const frame = this.animation.getCurrentFrame();
    return {
      id: this.id,
      speciesId: this.species.id,
      x: this.movement.x,
      y: this.movement.y,
      yOffset: this.movement.yOffset,
      facing: this.movement.facing,
      scale: this.movement.getPopInScale(),
      opacity: this.movement.getOpacity(),
      paused: this.behaviour.paused,
      activity: this.behaviour.currentActivity,
      frame,
    };
  }
}
