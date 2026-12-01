import { PetInstance } from "./petInstance.js";
import { PetInteractionManager } from "./petInteractionManager.js";
import { getSpeciesById } from "./speciesRegistry.js";

/**
 * Central orchestrator for all active PetInstances on the desktop.
 * Enforces sensible performance caps, isolates per-pet lifecycles, and ensures
 * removing/pausing one pet never resets or disrupts other pets.
 */
export class PetManager {
  constructor({ maxPets = 16, rng = Math.random } = {}) {
    this.maxPets = maxPets;
    this.rng = rng;
    this.pets = new Map();
    this.interactions = new PetInteractionManager(rng);
    this.bounds = { minX: 52, maxX: 800, minY: 96, maxY: 600 };

    this._idSeq = 0;
    this._speciesCounters = new Map();
    this._listeners = new Set();
    this._sparkEvents = [];
  }

  get count() {
    return this.pets.size;
  }

  get activePets() {
    return Array.from(this.pets.values());
  }

  onChange(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    const snapshots = this.getSnapshots();
    for (const listener of this._listeners) {
      listener(snapshots);
    }
  }

  setBounds(bounds) {
    this.bounds = {
      minX: bounds.minX,
      maxX: Math.max(bounds.minX + 20, bounds.maxX),
      minY: bounds.minY,
      maxY: Math.max(bounds.minY + 20, bounds.maxY),
    };
    for (const pet of this.pets.values()) {
      pet.movement.setBounds(this.bounds);
    }
  }

  addPet(speciesId = "mochi", overrides = null) {
    if (this.pets.size >= this.maxPets) {
      return { added: false, reason: "limit_reached", maxPets: this.maxPets };
    }

    const species = getSpeciesById(speciesId);
    this._idSeq += 1;
    const countForSpecies = (this._speciesCounters.get(species.id) || 0) + 1;
    this._speciesCounters.set(species.id, countForSpecies);

    const displayName =
      overrides?.pet_name ||
      (countForSpecies === 1 ? species.name : `${species.name} #${countForSpecies}`);
    const id = overrides?.id || `pet_${this._idSeq}_${species.id}`;
    if (this.pets.has(id)) {
      return { added: false, reason: "already_loaded", pet: this.pets.get(id).toSnapshot() };
    }

    const instance = new PetInstance({
      id,
      dbId: overrides?.id || id,
      species,
      displayName,
      personality: overrides?.personality || null,
      settings: overrides?.settings || null,
      bounds: this.bounds,
      rng: this.rng,
    });

    // Avoid spawning right on top of an existing pet when space allows
    const existing = this.activePets;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const tooClose = existing.some(
        (other) => Math.abs(other.movement.x - instance.movement.x) < 68
      );
      if (!tooClose) break;
      instance.movement.spawnAt();
    }

    this.pets.set(id, instance);
    this._sparkEvents.push({
      x: instance.movement.x,
      y: instance.movement.y - 44,
      color: species.accentColor,
      count: 9,
    });

    this._notify();
    return { added: true, pet: instance.toSnapshot() };
  }

  addPets(speciesIds = []) {
    const added = [];
    let limitReached = false;
    for (const speciesId of speciesIds) {
      const res = this.addPet(speciesId);
      if (res.added) {
        added.push(res.pet);
      } else {
        limitReached = true;
        break;
      }
    }
    return { added, limitReached, count: this.pets.size };
  }

  /**
   * Begin graceful edge exit for a single pet without disturbing any other pets.
   */
  removePet(id) {
    const pet = this.pets.get(id);
    if (!pet) {
      return { removing: false, reason: "not_found" };
    }
    const started = pet.beginExit(64);
    if (started) {
      this._notify();
    }
    return { removing: started, id };
  }

  /**
   * Fallback helper preserving single-click "REMOVE PET" button safety:
   * removes only the most recently added active pet (not exiting) instead of wiping all.
   */
  removeLatestPet() {
    const candidates = this.activePets.filter((p) => !p.isExiting);
    if (candidates.length === 0) {
      return { removing: false, reason: "none_active" };
    }
    const latest = candidates[candidates.length - 1];
    return this.removePet(latest.id);
  }

  removeAllPets() {
    let count = 0;
    for (const pet of this.pets.values()) {
      if (pet.beginExit(64)) {
        count += 1;
      }
    }
    if (count > 0) {
      this._notify();
    }
    return { removingCount: count };
  }

  togglePausePet(id) {
    const pet = this.pets.get(id);
    if (!pet || pet.isExiting) return null;
    pet.setPaused(!pet.paused);
    this._notify();
    return pet.toSnapshot();
  }

  clickPet(id) {
    const pet = this.pets.get(id);
    const spark = this.interactions.handlePetClick(pet);
    if (spark) {
      this._sparkEvents.push({ ...spark, count: 7 });
      this._notify();
      return true;
    }
    return false;
  }

  update(dt, cursorPos = null) {
    const list = this.activePets;
    if (list.length === 0) return;

    let rosterOrActivityChanged = false;
    const completedIds = [];

    for (const pet of list) {
      const res = pet.update(dt, list);
      if (res.activityChanged) {
        rosterOrActivityChanged = true;
      }
      if (res.exitCompleted) {
        completedIds.push(pet.id);
      }
    }

    for (const id of completedIds) {
      this.pets.delete(id);
      rosterOrActivityChanged = true;
    }

    const socialSparks = this.interactions.update(this.activePets, cursorPos);
    for (const sp of socialSparks) {
      this._sparkEvents.push({ ...sp, count: 5 });
    }

    if (rosterOrActivityChanged) {
      this._notify();
    }
  }

  drainSparkEvents() {
    if (this._sparkEvents.length === 0) return [];
    const copy = this._sparkEvents;
    this._sparkEvents = [];
    return copy;
  }

  getSnapshots() {
    return this.activePets.map((p) => p.toSnapshot());
  }

  getRenderStates() {
    return this.activePets
      .slice()
      .sort((a, b) => a.movement.y - b.movement.y)
      .map((p) => p.toRenderState());
  }

  restorePets(savedRecords = []) {
    this.clearImmediate(false);
    const restored = [];
    for (const rec of savedRecords) {
      const res = this.addPet(rec.species || "mochi", {
        id: rec.id,
        pet_name: rec.pet_name,
        personality: rec.personality,
        settings: rec.settings || rec.pet_settings,
      });
      if (res.added) {
        restored.push(res.pet);
      }
    }
    this._notify();
    return restored;
  }

  updatePetSettings(id, settings) {
    const pet = this.pets.get(id);
    if (!pet) return null;
    pet.applySettings(settings);
    this._notify();
    return pet.toSnapshot();
  }

  clearImmediate(notify = true) {
    this.pets.clear();
    this._speciesCounters.clear();
    this._sparkEvents = [];
    if (notify) {
      this._notify();
    }
  }

  dispose() {
    this.pets.clear();
    this._listeners.clear();
    this._sparkEvents = [];
  }
}
