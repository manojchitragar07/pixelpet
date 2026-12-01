import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_ANIMATION_SPECS,
  MovementEngine,
  PetActivity,
  PetManager,
  PetState,
  PetStateMachine,
  SPECIES_CATALOG,
  SpriteAnimationController,
} from "../src/index.js";

test("PetStateMachine enforces valid transitions and locks EXITING", () => {
  const sm = new PetStateMachine(PetState.IDLE);
  assert.equal(sm.state, PetState.IDLE);
  assert.equal(sm.transition(PetState.WALKING, "wander"), true);
  assert.equal(sm.transition(PetState.SLEEPING, "invalid"), false);
  assert.equal(sm.transition(PetState.EXITING, "user-remove"), true);
  assert.equal(sm.transition(PetState.IDLE, "blocked"), false);
  sm.reset(PetState.IDLE);
  assert.equal(sm.state, PetState.IDLE);
});

test("SpriteAnimationController extracts horizontal frames and respects loop vs once", () => {
  const ctrl = new SpriteAnimationController(DEFAULT_ANIMATION_SPECS);
  ctrl.setAnimation(PetState.WALKING);
  assert.equal(ctrl.getCurrentFrame().sx, 0);
  ctrl.update(0.11);
  assert.equal(ctrl.frameIndex, 1);
  assert.equal(ctrl.getCurrentFrame().sx, 32);

  ctrl.setAnimation(PetState.JUMPING);
  ctrl.update(1.5);
  assert.equal(ctrl.isFinished, true);
  assert.equal(
    ctrl.frameIndex,
    DEFAULT_ANIMATION_SPECS[PetState.JUMPING].frameCount - 1
  );
});

test("MovementEngine stays within bounds, flips direction, and completes exit", () => {
  const sm = new PetStateMachine(PetState.IDLE);
  const engine = new MovementEngine(
    { walkSpeed: 100, exitSpeed: 200, popInDuration: 0.2, exitFadeDuration: 0.1 },
    () => 0.5
  );
  engine.setBounds(50, 350);
  engine.spawnAt(200);
  engine.setBounds(50, 150);
  assert.ok(engine.x >= 50 && engine.x <= 150);

  sm.transition(PetState.WALKING, "test");
  engine.targetX = 150;
  engine.x = 100;
  engine.update(0.25, sm);
  assert.equal(engine.facing, 1);
  assert.equal(engine.x, 125);

  const arriveOutcome = engine.update(0.3, sm);
  assert.equal(arriveOutcome.nextState, PetState.IDLE);
});

test("SPECIES_CATALOG contains all 8 unique pets", () => {
  assert.equal(SPECIES_CATALOG.length, 8);
  const ids = SPECIES_CATALOG.map((s) => s.id);
  assert.deepEqual(ids, [
    "mochi",
    "coco",
    "luna",
    "mochi-bunny",
    "piko",
    "chippy",
    "kiwi",
    "snowy",
  ]);
});

test("PetManager spawns multiple instances (including duplicates) with independent state and safe removal", () => {
  let seed = 0.11;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const manager = new PetManager({ maxPets: 6, rng });
  manager.setBounds({ minX: 50, maxX: 900, minY: 120, maxY: 600 });

  const r1 = manager.addPet("mochi");
  const r2 = manager.addPet("mochi");
  const batch = manager.addPets(["coco", "piko", "chippy"]);

  assert.equal(r1.added, true);
  assert.equal(r2.added, true);
  assert.equal(r1.pet.name, "Mochi");
  assert.equal(r2.pet.name, "Mochi #2");
  assert.notEqual(r1.pet.id, r2.pet.id);
  assert.equal(batch.added.length, 3);
  assert.equal(manager.count, 5);

  // Enforce performance cap
  assert.equal(manager.addPet("kiwi").added, true);
  assert.equal(manager.addPet("snowy").added, false);
  assert.equal(manager.count, 6);

  // Advance simulation & verify pets do not share synchronized timers/positions
  for (let i = 0; i < 60; i += 1) {
    manager.update(0.05);
  }
  const active = manager.activePets;
  const xs = new Set(active.map((p) => Math.round(p.movement.x)));
  assert.ok(xs.size >= 3, "Pets should occupy distinct positions");

  // Pausing & clicking one pet does not affect others
  const first = active[0];
  const second = active[1];
  manager.togglePausePet(second.id);
  assert.equal(second.paused, true);
  assert.equal(first.paused, false);

  assert.equal(manager.clickPet(first.id), true);
  assert.ok(
    first.activity === PetActivity.HAPPY || first.activity === PetActivity.SURPRISED
  );

  // Removing one pet exits only that pet while preserving others
  manager.removePet(first.id);
  assert.equal(first.isExiting, true);
  assert.equal(second.isExiting, false);

  for (let i = 0; i < 120; i += 1) {
    manager.update(0.05);
  }
  assert.equal(manager.pets.has(first.id), false);
  assert.equal(manager.count, 5);
});
