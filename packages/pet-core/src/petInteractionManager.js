import { PetActivity } from "./activityScheduler.js";

/**
 * Coordinates user click reactions, occasional cursor following, and
 * randomized pet-to-pet social interactions.
 */
export class PetInteractionManager {
  constructor(rng = Math.random) {
    this.rng = rng;
  }

  handlePetClick(pet) {
    if (!pet || pet.isExiting || pet.paused) return null;
    const reaction = this.rng() < 0.72 ? PetActivity.HAPPY : PetActivity.SURPRISED;
    const changed = pet.interrupt(reaction, 1.65);
    if (!changed) return null;
    pet.interactionCooldown = 3.5;
    return {
      x: pet.movement.x,
      y: pet.movement.y - 48,
      color: pet.species.accentColor,
      reaction,
    };
  }

  update(pets, cursorPos = null) {
    const sparks = [];
    const eligible = pets.filter(
      (p) => !p.isExiting && !p.paused && !p.dragging
    );

    // 1. Pet-to-pet proximity interactions (randomized, never forced every meeting)
    for (let i = 0; i < eligible.length; i += 1) {
      const a = eligible[i];
      if (a.interactionCooldown > 0) continue;

      for (let j = i + 1; j < eligible.length; j += 1) {
        const b = eligible[j];
        if (b.interactionCooldown > 0) continue;

        const dist = Math.hypot(
          a.movement.x - b.movement.x,
          a.movement.y - b.movement.y
        );
        if (dist > 84) continue;

        // Shared meeting cooldown regardless of outcome
        const cooldown = 7 + this.rng() * 7;
        a.interactionCooldown = cooldown;
        b.interactionCooldown = cooldown;

        const roll = this.rng();
        if (roll < 0.32) {
          // Ignore each other and continue independently
          continue;
        }

        // Face one another
        a.movement.facing = b.movement.x >= a.movement.x ? 1 : -1;
        b.movement.facing = a.movement.x >= b.movement.x ? 1 : -1;
        a.companionGraceTimer = 3.6;
        b.companionGraceTimer = 3.6;

        if (roll < 0.58) {
          // Look at each other curiously
          a.interrupt(PetActivity.LOOKING_AROUND, 1.8);
          b.interrupt(PetActivity.LOOKING_AROUND, 1.8);
        } else if (roll < 0.82) {
          // Play together briefly
          a.interrupt(PetActivity.PLAY_TOGETHER, 2.1);
          b.interrupt(PetActivity.PLAY_TOGETHER, 2.1);
          sparks.push({
            x: (a.movement.x + b.movement.x) / 2,
            y: Math.min(a.movement.y, b.movement.y) - 52,
            color: "#ff9ebb",
          });
        } else {
          // Rest side by side
          a.interrupt(PetActivity.REST_TOGETHER, 3.6);
          b.interrupt(PetActivity.REST_TOGETHER, 3.6);
        }
        break;
      }
    }

    // 2. Occasional cursor curiosity
    if (cursorPos && Number.isFinite(cursorPos.x) && Number.isFinite(cursorPos.y)) {
      for (const pet of eligible) {
        if (
          pet.cursorCooldown > 0 ||
          pet.activity === PetActivity.SLEEPING ||
          pet.activity === PetActivity.FOLLOW_CURSOR
        ) {
          continue;
        }
        const dist = Math.hypot(
          cursorPos.x - pet.movement.x,
          cursorPos.y - (pet.movement.y - 36)
        );
        if (dist > 70 && dist < 175 && this.rng() < 0.015 * pet.personality.curiosity) {
          pet.cursorCooldown = 10 + this.rng() * 8;
          pet.interrupt(PetActivity.FOLLOW_CURSOR, 1.4, {
            x: cursorPos.x,
            y: Math.max(pet.movement.bounds.minY, Math.min(pet.movement.bounds.maxY, cursorPos.y + 30)),
          });
        }
      }
    }

    return sparks;
  }
}
