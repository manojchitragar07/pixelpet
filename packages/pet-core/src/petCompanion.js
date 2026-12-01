import {
  DEFAULT_ANIMATION_SPECS,
  PetLifecycleStatus,
  PetState,
} from "./constants.js";
import { MovementEngine } from "./movementEngine.js";
import {
  SpriteAnimationController,
  SpriteSheetLoader,
} from "./spriteAnimator.js";
import { PetStateMachine } from "./stateMachine.js";

/**
 * High-level reusable Pixel Pet companion orchestrator.
 * Separates state machine, sprite animation, movement physics, and rendering
 * so the same core can run inside a web preview or a floating desktop window.
 */
export class PetCompanion {
  /**
   * @param {{
   *   renderer: import("./adapters/canvasRenderer.js").CanvasPetRenderer,
   *   assetUrls: Record<string, string>,
   *   spriteScale?: number,
   *   movementConfig?: object,
   *   animationSpecs?: object,
   * }} options
   */
  constructor({
    renderer,
    assetUrls,
    spriteScale = 3,
    movementConfig = {},
    animationSpecs = DEFAULT_ANIMATION_SPECS,
  }) {
    this.renderer = renderer;
    this.assetUrls = assetUrls;
    this.spriteScale = spriteScale;

    this.loader = new SpriteSheetLoader();
    this.stateMachine = new PetStateMachine(PetState.IDLE);
    this.animator = new SpriteAnimationController(animationSpecs);
    this.movement = new MovementEngine(movementConfig);

    this._status = PetLifecycleStatus.AWAY;
    this._active = false;
    this._ready = false;
    this._rafId = null;
    this._lastTimestamp = 0;

    this._statusListeners = new Set();
    this._stateListeners = new Set();

    this.stateMachine.onChange((nextState, prevState, reason) => {
      this.animator.setAnimation(nextState);
      for (const listener of this._stateListeners) {
        listener(nextState, prevState, reason);
      }
    });
  }

  get status() {
    return this._status;
  }

  get state() {
    return this.stateMachine.state;
  }

  get isPresent() {
    return this._active;
  }

  get isReady() {
    return this._ready;
  }

  onStatusChange(listener) {
    this._statusListeners.add(listener);
    return () => this._statusListeners.delete(listener);
  }

  onStateChange(listener) {
    this._stateListeners.add(listener);
    return () => this._stateListeners.delete(listener);
  }

  _setStatus(nextStatus) {
    if (this._status === nextStatus) return;
    this._status = nextStatus;
    for (const listener of this._statusListeners) {
      listener(nextStatus);
    }
  }

  async init() {
    await this.loader.loadAll(this.assetUrls);
    this._ready = true;
    this._syncBounds();
    this.animator.setAnimation(PetState.IDLE);
    this._startLoop();
  }

  resize(width, height) {
    this.renderer.resize(width, height);
    this._syncBounds();
  }

  _syncBounds() {
    const halfSprite = (32 * this.spriteScale) / 2;
    const margin = Math.max(halfSprite + 12, 48);
    const maxW = Math.max(margin * 2 + 20, this.renderer.width);
    this.movement.setBounds(margin, maxW - margin);
  }

  /**
   * Spawn pet in the environment. Safely ignores duplicate spawn requests.
   * @returns {boolean} true if spawned, false if already active.
   */
  spawn() {
    if (this._active) {
      return false;
    }
    this._syncBounds();
    this._active = true;
    this.stateMachine.reset(PetState.IDLE);
    this.animator.setAnimation(PetState.IDLE, { forceReset: true });
    this.movement.spawnAt();
    this._setStatus(PetLifecycleStatus.PLAYING);

    const groundY = this.renderer.height - this.renderer.groundPadding;
    this.renderer.spawnSparkles(this.movement.x, groundY - 36, 10);
    return true;
  }

  /**
   * Start exit sequence toward the nearest edge. Safely ignores if already away/exiting.
   * @returns {boolean} true if exit started, false otherwise.
   */
  remove() {
    if (!this._active || this._status === PetLifecycleStatus.LEAVING) {
      return false;
    }
    this._setStatus(PetLifecycleStatus.LEAVING);
    this.movement.startExit(Math.ceil((32 * this.spriteScale) / 2) + 8);
    this.stateMachine.transition(PetState.EXITING, "user-remove");
    return true;
  }

  /**
   * Trigger a playful reaction (e.g., when clicking directly on the pet).
   */
  interactAt(canvasX, canvasY) {
    if (!this._active || this._status !== PetLifecycleStatus.PLAYING) {
      return false;
    }
    const petHalfW = (32 * this.spriteScale) / 2;
    const petH = 32 * this.spriteScale;
    const groundY = this.renderer.height - this.renderer.groundPadding;
    const petTop = groundY + this.movement.yOffset - petH;
    const petBottom = groundY + this.movement.yOffset;

    const hitX = Math.abs(canvasX - this.movement.x) <= petHalfW;
    const hitY = canvasY >= petTop && canvasY <= petBottom;
    if (!hitX || !hitY) {
      return false;
    }

    if (this.stateMachine.state === PetState.SLEEPING) {
      this.movement.triggerTimedReaction(1.8);
      this.stateMachine.transition(PetState.HAPPY, "wake-pet");
    } else if (this.stateMachine.state !== PetState.JUMPING) {
      this.movement.triggerTimedReaction(1.8);
      if (!this.stateMachine.transition(PetState.HAPPY, "user-pet")) {
        this.movement.triggerJump();
        this.stateMachine.transition(PetState.JUMPING, "user-pet");
      }
    }
    this.renderer.spawnSparkles(this.movement.x, petTop + 20, 6);
    return true;
  }

  getSnapshot() {
    return {
      active: this._active,
      status: this._status,
      state: this.stateMachine.state,
      x: Math.round(this.movement.x),
      facing: this.movement.facing,
    };
  }

  _startLoop() {
    if (this._rafId !== null) return;
    this._lastTimestamp = performance.now();
    const tick = (now) => {
      const rawDt = (now - this._lastTimestamp) / 1000;
      this._lastTimestamp = now;
      // Clamp dt to avoid huge jumps when switching browser tabs
      const dt = Math.min(0.1, Math.max(0, rawDt));

      this._update(dt);
      this._render();
      this._rafId = window.requestAnimationFrame(tick);
    };
    this._rafId = window.requestAnimationFrame(tick);
  }

  _update(dt) {
    this.renderer.updateEffects(dt);
    if (!this._active) return;

    this.stateMachine.tick(dt);
    this.animator.update(dt);

    const outcome = this.movement.update(dt, this.stateMachine);
    if (outcome?.nextState) {
      this.stateMachine.transition(outcome.nextState, outcome.reason);
    }
    if (outcome?.exitCompleted) {
      this._active = false;
      this.stateMachine.reset(PetState.IDLE);
      this._setStatus(PetLifecycleStatus.AWAY);
    }
  }

  _render() {
    const frame = this.animator.getCurrentFrame();
    const image = frame ? this.loader.get(frame.assetKey) : null;
    this.renderer.render({
      visible: this._active && this._ready,
      image,
      frame,
      x: this.movement.x,
      yOffset: this.movement.yOffset,
      facing: this.movement.facing,
      scale: this.movement.getPopInScale(),
      opacity: this.movement.getOpacity(),
    });
  }

  destroy() {
    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._statusListeners.clear();
    this._stateListeners.clear();
    this.renderer.clear();
  }
}
