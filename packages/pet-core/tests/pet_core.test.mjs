import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_ANIMATION_SPECS,
  MovementEngine,
  PetState,
  PetStateMachine,
  SpriteAnimationController,
} from "../src/index.js";

test("PetStateMachine enforces valid transitions and locks EXITING", () => {
  const sm = new PetStateMachine(PetState.IDLE);
  assert.equal(sm.state, PetState.IDLE);

  assert.equal(sm.transition(PetState.WALKING, "wander"), true);
  assert.equal(sm.state, PetState.WALKING);

  // Walking cannot jump straight to SLEEPING
  assert.equal(sm.transition(PetState.SLEEPING, "invalid"), false);
  assert.equal(sm.state, PetState.WALKING);

  // Transition to EXITING locks out further transitions until reset
  assert.equal(sm.transition(PetState.EXITING, "user-remove"), true);
  assert.equal(sm.transition(PetState.IDLE, "blocked"), false);
  assert.equal(sm.state, PetState.EXITING);

  sm.reset(PetState.IDLE);
  assert.equal(sm.state, PetState.IDLE);
});

test("SpriteAnimationController extracts horizontal frames and respects loop vs once", () => {
  const ctrl = new SpriteAnimationController(DEFAULT_ANIMATION_SPECS);

  ctrl.setAnimation(PetState.WALKING);
  assert.equal(ctrl.getCurrentFrame().sx, 0);
  ctrl.update(0.11); // 10 fps -> 0.1s per frame
  assert.equal(ctrl.frameIndex, 1);
  assert.equal(ctrl.getCurrentFrame().sx, 32);

  // Non-looping JUMPING animation stops at final frame
  ctrl.setAnimation(PetState.JUMPING);
  ctrl.update(1.5);
  assert.equal(ctrl.isFinished, true);
  assert.equal(ctrl.frameIndex, DEFAULT_ANIMATION_SPECS[PetState.JUMPING].frameCount - 1);
});

test("MovementEngine stays within bounds, flips direction, and completes exit", () => {
  const sm = new PetStateMachine(PetState.IDLE);
  const engine = new MovementEngine(
    { walkSpeed: 100, exitSpeed: 200, popInDuration: 0.2, exitFadeDuration: 0.1 },
    () => 0.5
  );
  engine.setBounds(50, 350);
  engine.spawnAt(200);

  // Dynamically shrinking bounds clamps pet position
  engine.setBounds(50, 150);
  assert.ok(engine.x >= 50 && engine.x <= 150);

  // Force walk to right bound
  sm.transition(PetState.WALKING, "test");
  engine.targetX = 150;
  engine.x = 100;
  const stepOutcome = engine.update(0.25, sm);
  assert.equal(stepOutcome, null);
  assert.equal(engine.facing, 1);
  assert.equal(engine.x, 125);

  const arriveOutcome = engine.update(0.3, sm);
  assert.equal(arriveOutcome.nextState, PetState.IDLE);
  assert.equal(engine.x, 150);

  // Start exit and verify completion
  sm.transition(PetState.EXITING, "remove");
  engine.startExit(20);
  let completed = false;
  for (let i = 0; i < 40; i += 1) {
    const out = engine.update(0.05, sm);
    if (out?.exitCompleted) {
      completed = true;
      break;
    }
  }
  assert.equal(completed, true);
  assert.equal(engine.getOpacity(), 0);
});
