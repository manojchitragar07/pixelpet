import { DEFAULT_MOVEMENT_CONFIG, PetState } from "./constants.js";

function randomRange(min, max, rng = Math.random) {
  return min + (max - min) * rng();
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure movement & autonomous wandering controller.
 * Keeps horizontal position strictly inside [minX, maxX] and coordinates
 * natural pauses, destination picking, jumping arcs, and edge exits.
 */
export class MovementEngine {
  constructor(config = {}, rng = Math.random) {
    this.config = { ...DEFAULT_MOVEMENT_CONFIG, ...config };
    this.rng = rng;

    this.minX = 0;
    this.maxX = 320;
    this.x = 160;
    this.yOffset = 0;
    this.facing = 1; // 1 = right, -1 = left
    this.targetX = 160;

    this._idleTimer = 1.4;
    this._reactionTimer = 0;
    this._jumpElapsed = 0;
    this._jumpDirection = 1;
    this._exitTargetX = 0;
    this._exitPhase = "walking"; // "walking" | "fading" | "done"
    this._exitFadeElapsed = 0;
    this._popInElapsed = 0;
  }

  setBounds(minX, maxX) {
    this.minX = minX;
    this.maxX = Math.max(minX, maxX);
    this.x = clamp(this.x, this.minX, this.maxX);
    this.targetX = clamp(this.targetX, this.minX, this.maxX);
  }

  spawnAt(x = null) {
    const span = Math.max(0, this.maxX - this.minX);
    const initialX =
      x === null ? this.minX + span * randomRange(0.28, 0.72, this.rng) : x;
    this.x = clamp(initialX, this.minX, this.maxX);
    this.targetX = this.x;
    this.yOffset = 0;
    this.facing = this.rng() < 0.5 ? 1 : -1;
    this._idleTimer = randomRange(0.7, 1.5, this.rng);
    this._reactionTimer = 0;
    this._jumpElapsed = 0;
    this._exitPhase = "walking";
    this._exitFadeElapsed = 0;
    this._popInElapsed = 0;
  }

  getPopInScale() {
    const dur = this.config.popInDuration;
    if (dur <= 0 || this._popInElapsed >= dur) return 1;
    const t = clamp(this._popInElapsed / dur, 0, 1);
    // Crisp overshoot back-out curve for playful pop-in
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
  }

  getOpacity() {
    if (this._exitPhase === "walking") return 1;
    if (this._exitPhase === "done") return 0;
    const dur = this.config.exitFadeDuration;
    if (dur <= 0) return 0;
    return clamp(1 - this._exitFadeElapsed / dur, 0, 1);
  }

  startExit(edgeOffset = 18) {
    const distLeft = Math.abs(this.x - this.minX);
    const distRight = Math.abs(this.maxX - this.x);
    const goRight = distRight <= distLeft;
    this._exitTargetX = goRight ? this.maxX + edgeOffset : this.minX - edgeOffset;
    this.facing = goRight ? 1 : -1;
    this._exitPhase = "walking";
    this._exitFadeElapsed = 0;
    this.yOffset = 0;
  }

  triggerJump() {
    this._jumpElapsed = 0;
    this._jumpDirection = this.facing;
  }

  triggerTimedReaction(duration = 1.6) {
    this._reactionTimer = duration;
    this.yOffset = 0;
  }

  _pickNewDestination() {
    const span = this.maxX - this.minX;
    if (span < 12) {
      return this.x;
    }
    const minTravel = Math.min(36, span * 0.35);
    let candidate = this.minX + this.rng() * span;
    if (Math.abs(candidate - this.x) < minTravel) {
      candidate =
        this.x - this.minX > this.maxX - this.x
          ? this.minX + this.rng() * (span * 0.45)
          : this.maxX - this.rng() * (span * 0.45);
    }
    return clamp(candidate, this.minX, this.maxX);
  }

  /**
   * Advance movement & autonomous decisions by `dt` seconds.
   * Returns optional `{ nextState, reason, exitCompleted }`.
   */
  update(dt, stateMachine) {
    this._popInElapsed = Math.min(
      this.config.popInDuration,
      this._popInElapsed + dt
    );

    const state = stateMachine.state;

    if (state === PetState.EXITING) {
      return this._updateExiting(dt);
    }

    if (state === PetState.JUMPING) {
      return this._updateJumping(dt);
    }

    if (state === PetState.SLEEPING || state === PetState.HAPPY || state === PetState.EATING) {
      this._reactionTimer -= dt;
      if (this._reactionTimer <= 0) {
        this._idleTimer = randomRange(
          this.config.idlePauseMin,
          this.config.idlePauseMax,
          this.rng
        );
        return { nextState: PetState.IDLE, reason: "reaction-done" };
      }
      return null;
    }

    if (state === PetState.WALKING) {
      return this._updateWalking(dt);
    }

    // PetState.IDLE
    this._idleTimer -= dt;
    if (this._idleTimer <= 0) {
      const roll = this.rng();
      if (roll < this.config.jumpChance) {
        this.triggerJump();
        return { nextState: PetState.JUMPING, reason: "playful-hop" };
      }
      if (roll < this.config.jumpChance + this.config.sleepChance) {
        this.triggerTimedReaction(randomRange(2.4, 4.0, this.rng));
        return { nextState: PetState.SLEEPING, reason: "nap" };
      }
      this.targetX = this._pickNewDestination();
      if (Math.abs(this.targetX - this.x) < 4) {
        this._idleTimer = randomRange(0.8, 1.8, this.rng);
        return null;
      }
      this.facing = this.targetX >= this.x ? 1 : -1;
      return { nextState: PetState.WALKING, reason: "wander" };
    }

    return null;
  }

  _updateWalking(dt) {
    const dx = this.targetX - this.x;
    const step = this.config.walkSpeed * dt;

    if (Math.abs(dx) <= step) {
      this.x = clamp(this.targetX, this.minX, this.maxX);
      this._idleTimer = randomRange(
        this.config.idlePauseMin,
        this.config.idlePauseMax,
        this.rng
      );
      return { nextState: PetState.IDLE, reason: "arrived" };
    }

    this.facing = dx >= 0 ? 1 : -1;
    this.x = clamp(this.x + Math.sign(dx) * step, this.minX, this.maxX);

    // Subtle spontaneous mid-walk hop
    if (this.rng() < 0.0025 * (dt * 60)) {
      this.triggerJump();
      return { nextState: PetState.JUMPING, reason: "mid-walk-hop" };
    }
    return null;
  }

  _updateJumping(dt) {
    this._jumpElapsed += dt;
    const progress = clamp(this._jumpElapsed / this.config.jumpDuration, 0, 1);

    // Smooth parabolic arc peaking at progress = 0.5
    this.yOffset = -4 * this.config.jumpHeight * progress * (1 - progress);
    this.x = clamp(
      this.x + this._jumpDirection * this.config.jumpHorizontalBoost * dt,
      this.minX,
      this.maxX
    );

    if (progress >= 1) {
      this.yOffset = 0;
      this._idleTimer = randomRange(0.6, 1.5, this.rng);
      return { nextState: PetState.IDLE, reason: "landed" };
    }
    return null;
  }

  _updateExiting(dt) {
    if (this._exitPhase === "walking") {
      const dx = this._exitTargetX - this.x;
      const step = this.config.exitSpeed * dt;
      this.facing = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) <= step) {
        this.x = this._exitTargetX;
        this._exitPhase = "fading";
        this._exitFadeElapsed = 0;
      } else {
        this.x += Math.sign(dx) * step;
      }
      return null;
    }

    if (this._exitPhase === "fading") {
      this._exitFadeElapsed += dt;
      if (this._exitFadeElapsed >= this.config.exitFadeDuration) {
        this._exitPhase = "done";
        return { exitCompleted: true };
      }
    }
    return null;
  }
}
