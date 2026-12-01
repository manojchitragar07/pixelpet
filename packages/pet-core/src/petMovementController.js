import { AIRBORNE_ACTIVITIES, MOVING_ACTIVITIES, PetActivity } from "./activityScheduler.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function randomRange(min, max, rng) {
  return min + (max - min) * rng();
}

/**
 * Independent 2D desktop-surface movement & boundary controller for one pet.
 * Supports left/right wandering, running, hopping arcs, screen edge prevention,
 * anti-overlap nudging, and smooth edge exit.
 */
export class PetMovementController {
  constructor(personality, rng = Math.random) {
    this.personality = personality;
    this.rng = rng;

    this.bounds = { minX: 52, maxX: 800, minY: 80, maxY: 600 };
    this.x = 200;
    this.y = 500;
    this.yOffset = 0;
    this.facing = rng() < 0.5 ? 1 : -1;

    this.targetX = this.x;
    this.targetY = this.y;

    this.speedScale = 1;
    this.baseWalkSpeed = 74 * personality.speedMultiplier;
    this.baseRunSpeed = 138 * personality.speedMultiplier;
    this.exitSpeed = 175;

    this._jumpElapsed = 0;
    this._jumpDuration = 0.62;
    this._jumpHeight = 28;
    this._exitPhase = "none"; // "none" | "walking" | "fading" | "done"
    this._exitFadeElapsed = 0;
    this._exitFadeDuration = 0.28;
    this._popInElapsed = 0;
    this._popInDuration = 0.36;
  }

  setSpeedScale(scale = 1) {
    const clamped = clamp(Number(scale) || 1, 0.4, 2.5);
    this.speedScale = clamped;
    this.baseWalkSpeed = 74 * this.personality.speedMultiplier * clamped;
    this.baseRunSpeed = 138 * this.personality.speedMultiplier * clamped;
  }

  setBounds({ minX, maxX, minY, maxY }) {
    this.bounds = {
      minX,
      maxX: Math.max(minX + 10, maxX),
      minY,
      maxY: Math.max(minY + 10, maxY),
    };
    if (this._exitPhase === "none") {
      this.x = clamp(this.x, this.bounds.minX, this.bounds.maxX);
      this.y = clamp(this.y, this.bounds.minY, this.bounds.maxY);
      this.targetX = clamp(this.targetX, this.bounds.minX, this.bounds.maxX);
      this.targetY = clamp(this.targetY, this.bounds.minY, this.bounds.maxY);
    }
  }

  spawnAt(x = null, y = null) {
    const { minX, maxX, minY, maxY } = this.bounds;
    const spanX = maxX - minX;
    this.x = clamp(
      x ?? minX + spanX * randomRange(0.15, 0.85, this.rng),
      minX,
      maxX
    );
    // Cluster near bottom desktop dock area with slight natural vertical stagger
    const bandTop = Math.max(minY, maxY - 46);
    this.y = clamp(
      y ?? randomRange(bandTop, maxY, this.rng),
      minY,
      maxY
    );
    this.targetX = this.x;
    this.targetY = this.y;
    this.yOffset = 0;
    this.facing = this.rng() < 0.5 ? 1 : -1;
    this._popInElapsed = 0;
    this._exitPhase = "none";
    this._exitFadeElapsed = 0;
  }

  getPopInScale() {
    if (this._popInElapsed >= this._popInDuration) return 1;
    const t = clamp(this._popInElapsed / this._popInDuration, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
  }

  getOpacity() {
    if (this._exitPhase === "none" || this._exitPhase === "walking") return 1;
    if (this._exitPhase === "done") return 0;
    return clamp(1 - this._exitFadeElapsed / this._exitFadeDuration, 0, 1);
  }

  pickTargetForActivity(activity) {
    const { minX, maxX, minY, maxY } = this.bounds;
    const spanX = maxX - minX;

    if (activity === PetActivity.JUMPING) {
      this._jumpElapsed = 0;
      return;
    }

    if (activity === PetActivity.HOPPING) {
      this._jumpElapsed = 0;
    }

    if (!MOVING_ACTIVITIES.has(activity)) {
      this.targetX = this.x;
      this.targetY = this.y;
      return;
    }

    // Prevent getting stuck near edges by steering inward if close to a wall
    const edgeBuffer = Math.min(72, spanX * 0.25);
    let tx = minX + this.rng() * spanX;
    if (this.x <= minX + edgeBuffer) {
      tx = randomRange(minX + edgeBuffer, maxX - edgeBuffer * 0.3, this.rng);
    } else if (this.x >= maxX - edgeBuffer) {
      tx = randomRange(minX + edgeBuffer * 0.3, maxX - edgeBuffer, this.rng);
    } else if (Math.abs(tx - this.x) < 48) {
      tx =
        this.x - minX > maxX - this.x
          ? randomRange(minX + 16, this.x - 40, this.rng)
          : randomRange(this.x + 40, maxX - 16, this.rng);
    }

    const bandTop = Math.max(minY, maxY - 58);
    const ty =
      activity === PetActivity.EXPLORING
        ? randomRange(Math.max(minY, maxY - 120), maxY, this.rng)
        : randomRange(bandTop, maxY, this.rng);

    this.targetX = clamp(tx, minX, maxX);
    this.targetY = clamp(ty, minY, maxY);
    this.facing = this.targetX >= this.x ? 1 : -1;
  }

  setTargetPoint(tx, ty) {
    this.targetX = clamp(tx, this.bounds.minX, this.bounds.maxX);
    this.targetY = clamp(ty, this.bounds.minY, this.bounds.maxY);
    if (Math.abs(this.targetX - this.x) > 2) {
      this.facing = this.targetX >= this.x ? 1 : -1;
    }
  }

  startExit(edgeMargin = 64) {
    const distLeft = Math.abs(this.x - this.bounds.minX);
    const distRight = Math.abs(this.bounds.maxX - this.x);
    const goRight = distRight <= distLeft;
    this.targetX = goRight
      ? this.bounds.maxX + edgeMargin
      : this.bounds.minX - edgeMargin;
    this.targetY = this.y;
    this.facing = goRight ? 1 : -1;
    this._exitPhase = "walking";
    this._exitFadeElapsed = 0;
    this.yOffset = 0;
  }

  /**
   * Apply gentle horizontal separation from neighboring pets so multiple pets
   * do not stack permanently on top of one another.
   */
  applySeparation(dt, otherPets, selfId, allowClose = false) {
    if (allowClose || this._exitPhase !== "none") return;
    const minDist = 66;
    let pushX = 0;
    for (const other of otherPets) {
      if (other.id === selfId || other.isExiting) continue;
      const dx = this.x - other.movement.x;
      const dy = this.y - other.movement.y;
      if (Math.abs(dy) > 42) continue;
      const dist = Math.abs(dx);
      if (dist < minDist) {
        const dir = dist < 1 ? (selfId < other.id ? -1 : 1) : Math.sign(dx);
        pushX += dir * ((minDist - dist) / minDist) * 46;
      }
    }
    if (pushX !== 0) {
      this.x = clamp(this.x + pushX * dt, this.bounds.minX, this.bounds.maxX);
    }
  }

  update(dt, activity) {
    this._popInElapsed = Math.min(this._popInDuration, this._popInElapsed + dt);

    if (this._exitPhase !== "none") {
      return this._updateExit(dt);
    }

    if (AIRBORNE_ACTIVITIES.has(activity)) {
      this._jumpElapsed += dt;
      const progress = (this._jumpElapsed % this._jumpDuration) / this._jumpDuration;
      const height = activity === PetActivity.HOPPING ? 18 : this._jumpHeight;
      this.yOffset = -4 * height * progress * (1 - progress);
    } else {
      this.yOffset = 0;
    }

    if (!MOVING_ACTIVITIES.has(activity)) {
      return { arrived: false, exitCompleted: false };
    }

    let speed = this.baseWalkSpeed;
    if (activity === PetActivity.RUNNING || activity === PetActivity.FOLLOW_CURSOR) {
      speed = this.baseRunSpeed;
    } else if (activity === PetActivity.HOPPING) {
      speed = this.baseWalkSpeed * 1.2;
    } else if (activity === PetActivity.WADDLING) {
      speed = this.baseWalkSpeed * 0.85;
    }

    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;

    if (dist <= Math.max(2, step)) {
      this.x = clamp(this.targetX, this.bounds.minX, this.bounds.maxX);
      this.y = clamp(this.targetY, this.bounds.minY, this.bounds.maxY);
      this.yOffset = 0;
      return { arrived: true, exitCompleted: false };
    }

    if (Math.abs(dx) > 1) {
      this.facing = dx >= 0 ? 1 : -1;
    }
    this.x = clamp(this.x + (dx / dist) * step, this.bounds.minX, this.bounds.maxX);
    this.y = clamp(this.y + (dy / dist) * step, this.bounds.minY, this.bounds.maxY);

    return { arrived: false, exitCompleted: false };
  }

  _updateExit(dt) {
    if (this._exitPhase === "walking") {
      const dx = this.targetX - this.x;
      const step = this.exitSpeed * dt;
      this.facing = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) <= step) {
        this.x = this.targetX;
        this._exitPhase = "fading";
        this._exitFadeElapsed = 0;
      } else {
        this.x += Math.sign(dx) * step;
      }
      return { arrived: false, exitCompleted: false };
    }

    if (this._exitPhase === "fading") {
      this._exitFadeElapsed += dt;
      if (this._exitFadeElapsed >= this._exitFadeDuration) {
        this._exitPhase = "done";
        return { arrived: true, exitCompleted: true };
      }
    }
    return { arrived: false, exitCompleted: false };
  }
}
