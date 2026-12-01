import { PetState } from "./constants.js";

const VALID_TRANSITIONS = Object.freeze({
  [PetState.IDLE]: new Set([
    PetState.WALKING,
    PetState.JUMPING,
    PetState.SLEEPING,
    PetState.HAPPY,
    PetState.EATING,
    PetState.EXITING,
  ]),
  [PetState.WALKING]: new Set([
    PetState.IDLE,
    PetState.JUMPING,
    PetState.HAPPY,
    PetState.EXITING,
  ]),
  [PetState.JUMPING]: new Set([
    PetState.IDLE,
    PetState.WALKING,
    PetState.EXITING,
  ]),
  [PetState.SLEEPING]: new Set([
    PetState.IDLE,
    PetState.HAPPY,
    PetState.EXITING,
  ]),
  [PetState.HAPPY]: new Set([
    PetState.IDLE,
    PetState.WALKING,
    PetState.EXITING,
  ]),
  [PetState.EATING]: new Set([
    PetState.IDLE,
    PetState.HAPPY,
    PetState.EXITING,
  ]),
  [PetState.EXITING]: new Set([
    // Once exiting, pet cannot bounce back into other states until respawned.
  ]),
});

/**
 * Predictable finite state machine governing the Pixel Pet's current behavior.
 */
export class PetStateMachine {
  constructor(initialState = PetState.IDLE) {
    this._state = initialState;
    this._elapsed = 0;
    this._listeners = new Set();
  }

  get state() {
    return this._state;
  }

  get elapsed() {
    return this._elapsed;
  }

  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  canTransition(nextState) {
    if (nextState === this._state) return false;
    const allowed = VALID_TRANSITIONS[this._state];
    return Boolean(allowed && allowed.has(nextState));
  }

  transition(nextState, reason = "auto") {
    if (!this.canTransition(nextState)) {
      return false;
    }
    const prevState = this._state;
    this._state = nextState;
    this._elapsed = 0;
    for (const listener of this._listeners) {
      listener(nextState, prevState, reason);
    }
    return true;
  }

  reset(initialState = PetState.IDLE) {
    const prevState = this._state;
    this._state = initialState;
    this._elapsed = 0;
    if (prevState !== initialState) {
      for (const listener of this._listeners) {
        listener(initialState, prevState, "reset");
      }
    }
  }

  tick(dt) {
    this._elapsed += dt;
  }
}
