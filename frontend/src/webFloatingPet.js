import {
  DesktopPetRenderer,
  PetLifecycleStatus,
  PetManager,
} from "../../packages/pet-core/src/index.js";
import { WebSupabaseClient } from "./webAuthClient.js";

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getResponsiveSpriteScale(viewportWidth) {
  return viewportWidth < 520 ? 2.5 : 3;
}

/**
 * Multi-pet Web & Mobile bridge implementing the exact same IPC contract as Electron,
 * backed by browser-safe Supabase Auth + RLS (public key + user JWT only).
 */
export async function createWebFloatingPetBridge() {
  const layerEl = document.createElement("div");
  layerEl.className = "web-pet-layer";
  layerEl.setAttribute("aria-hidden", "true");

  const canvas = document.createElement("canvas");
  canvas.className = "web-pet-canvas pixel-art";
  layerEl.appendChild(canvas);
  document.body.appendChild(layerEl);

  const renderer = new DesktopPetRenderer(canvas, {
    spriteScale: getResponsiveSpriteScale(window.innerWidth),
    assetsRootUrl: "../assets",
  });
  await renderer.preloadAllSpecies();

  const petManager = new PetManager({ maxPets: 12 });
  const supabase = new WebSupabaseClient();
  const statusListeners = new Set();
  const authListeners = new Set();

  let authState = {
    initialized: false,
    authenticated: false,
    profile: null,
    preferences: null,
    schemaMissing: false,
    schemaMessage: "",
  };

  const getRosterPayload = () => {
    const pets = petManager.getSnapshots();
    let status = PetLifecycleStatus.AWAY;
    if (pets.length > 0) {
      status = pets.every((p) => p.isExiting)
        ? PetLifecycleStatus.LEAVING
        : PetLifecycleStatus.PLAYING;
    }
    return {
      active: pets.length > 0,
      count: pets.length,
      maxPets: petManager.maxPets,
      status,
      pets,
    };
  };

  const emitRoster = () => {
    const payload = getRosterPayload();
    for (const listener of statusListeners) {
      listener(payload);
    }
  };

  const emitAuth = () => {
    for (const listener of authListeners) {
      listener(authState);
    }
  };

  const applyBundle = (bundle) => {
    authState = {
      initialized: true,
      authenticated: true,
      profile: bundle.profile,
      preferences: bundle.preferences,
      schemaMissing: Boolean(bundle.schemaMissing),
      schemaMessage: bundle.schemaMessage || "",
    };
    const restore =
      bundle.preferences?.application_preferences?.restorePetsOnLogin !== false;
    if (restore && Array.isArray(bundle.pets) && bundle.pets.length > 0) {
      petManager.restorePets(bundle.pets);
    } else {
      petManager.clearImmediate(true);
    }
    emitAuth();
    emitRoster();
  };

  petManager.onChange(emitRoster);

  const syncBounds = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = getResponsiveSpriteScale(vw);
    const spriteSize = 32 * scale;
    renderer.spriteScale = scale;
    renderer.resize(vw, vh);

    const margin = Math.max(spriteSize / 2 + 10, 44);
    petManager.setBounds({
      minX: margin,
      maxX: Math.max(margin + 16, vw - margin),
      minY: spriteSize + 20,
      maxY: Math.max(spriteSize + 28, vh - 16),
    });
  };

  syncBounds();
  window.addEventListener("resize", syncBounds);
  window.addEventListener("orientationchange", syncBounds);

  const restored = await supabase.restoreSession();
  if (restored.authenticated) {
    applyBundle(restored);
  } else {
    authState = { ...authState, initialized: true, authenticated: false };
  }

  let dragPetId = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let startX = 0;
  let startY = 0;
  let moved = false;
  let cursorPos = null;

  const onWindowPointerMove = (event) => {
    cursorPos = { x: event.clientX, y: event.clientY };
    if (dragPetId) {
      const pet = petManager.pets.get(dragPetId);
      if (!pet) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) >= 5) {
        moved = true;
      }
      if (moved) {
        const b = pet.movement.bounds;
        pet.movement.x = clamp(event.clientX - dragOffsetX, b.minX, b.maxX);
        pet.movement.y = clamp(event.clientY - dragOffsetY, b.minY, b.maxY);
        pet.movement.targetX = pet.movement.x;
        pet.movement.targetY = pet.movement.y;
        pet.movement.yOffset = 0;
      }
      return;
    }

    const hit = authState.authenticated
      ? renderer.hitTest(petManager.getRenderStates(), event.clientX, event.clientY)
      : null;
    canvas.style.pointerEvents = hit ? "auto" : "none";
    canvas.style.cursor = hit ? "grab" : "default";
  };

  const onCanvasPointerDown = (event) => {
    if (!authState.authenticated) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const hit = renderer.hitTest(
      petManager.getRenderStates(),
      event.clientX,
      event.clientY
    );
    if (!hit) return;

    event.preventDefault();
    const pet = petManager.pets.get(hit.id);
    if (!pet || pet.isExiting || pet.paused) return;

    dragPetId = hit.id;
    pet.dragging = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    dragOffsetX = event.clientX - pet.movement.x;
    dragOffsetY = event.clientY - pet.movement.y;
    canvas.style.cursor = "grabbing";
    canvas.setPointerCapture(event.pointerId);
  };

  const finishDrag = (event) => {
    if (!dragPetId) return;
    const pet = petManager.pets.get(dragPetId);
    const id = dragPetId;
    dragPetId = null;
    if (pet) pet.dragging = false;
    canvas.style.cursor = "grab";
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (!moved) {
      petManager.clickPet(id);
    }
  };

  const onTouchStartDoc = (event) => {
    if (!authState.authenticated || event.touches.length !== 1) return;
    const t = event.touches[0];
    const hit = renderer.hitTest(petManager.getRenderStates(), t.clientX, t.clientY);
    if (hit) {
      canvas.style.pointerEvents = "auto";
    }
  };

  window.addEventListener("pointermove", onWindowPointerMove);
  document.addEventListener("touchstart", onTouchStartDoc, { passive: true });
  canvas.addEventListener("pointerdown", onCanvasPointerDown);
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);

  let rafId = null;
  let lastTime = performance.now();

  const tick = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (authState.authenticated) {
      petManager.update(dt, cursorPos);
      for (const sp of petManager.drainSparkEvents()) {
        renderer.spawnSparkles(sp.x, sp.y, sp.color, sp.count || 7);
      }
      renderer.updateEffects(dt);
      renderer.render(petManager.getRenderStates());
    } else {
      renderer.clear();
    }

    rafId = window.requestAnimationFrame(tick);
  };
  rafId = window.requestAnimationFrame(tick);

  return {
    async getAuthState() {
      return authState;
    },
    async register(payload) {
      const res = await supabase.register(payload);
      if (res.authenticated) applyBundle(res);
      return res;
    },
    async login(payload) {
      const res = await supabase.login(payload);
      if (res.authenticated) applyBundle(res);
      return res;
    },
    async resetPassword(email) {
      return supabase.resetPassword(email);
    },
    async logout() {
      await supabase.logout();
      petManager.clearImmediate(true);
      authState = {
        initialized: true,
        authenticated: false,
        profile: null,
        preferences: null,
        schemaMissing: false,
        schemaMessage: "",
      };
      emitAuth();
      emitRoster();
      return { ok: true, authenticated: false };
    },
    async updateProfile(payload) {
      const res = await supabase.updateProfile(payload);
      if (res.ok && res.profile) {
        authState = { ...authState, profile: res.profile };
        emitAuth();
      }
      return res;
    },
    async changePassword(payload) {
      return supabase.changePassword(payload);
    },
    async updatePreferences(payload) {
      const res = await supabase.updatePreferences(payload);
      if (res.ok && res.preferences) {
        authState = { ...authState, preferences: res.preferences };
        emitAuth();
      }
      return res;
    },
    async deleteAccount() {
      return {
        ok: false,
        error:
          "For security, permanent account deletion runs via the Electron desktop app where admin keys stay off the browser.",
      };
    },
    onAuthUpdate(callback) {
      authListeners.add(callback);
      return () => authListeners.delete(callback);
    },

    async getStatus() {
      return getRosterPayload();
    },
    async getRosterState() {
      return getRosterPayload();
    },
    async addPet(speciesId = "mochi") {
      if (!authState.authenticated) return { added: false, ...getRosterPayload() };
      const res = petManager.addPet(speciesId);
      if (res.added) {
        const saved = await supabase.savePet({
          petName: res.pet.name,
          species: res.pet.speciesId,
          personality: res.pet.personality,
        });
        if (saved?.ok && saved.pet?.id) {
          const inst = petManager.pets.get(res.pet.id);
          if (inst) {
            petManager.pets.delete(res.pet.id);
            inst.id = saved.pet.id;
            inst.dbId = saved.pet.id;
            inst.applySettings(saved.pet.settings);
            petManager.pets.set(saved.pet.id, inst);
            emitRoster();
          }
        }
      }
      return { ...res, ...getRosterPayload() };
    },
    async addPets(speciesIds = []) {
      const added = [];
      for (const id of speciesIds) {
        const res = await this.addPet(id);
        if (res.added && res.pet) added.push(res.pet);
      }
      return { added, ...getRosterPayload() };
    },
    async removePet(petId = null) {
      const target = petId
        ? petManager.pets.get(petId)
        : petManager.activePets.filter((p) => !p.isExiting).slice(-1)[0];
      const res = petId
        ? petManager.removePet(petId)
        : petManager.removeLatestPet();
      if (res.removing && target?.dbId) {
        supabase.deletePet(target.dbId).catch(() => {});
      }
      return { ...res, ...getRosterPayload() };
    },
    async removeAllPets() {
      const res = petManager.removeAllPets();
      if (res.removingCount > 0) {
        supabase.deleteAllUserPets().catch(() => {});
      }
      return { ...res, ...getRosterPayload() };
    },
    async togglePausePet(petId) {
      const pet = petManager.togglePausePet(petId);
      return { pet, ...getRosterPayload() };
    },
    async updatePetSettings(petId, settings) {
      const updated = petManager.updatePetSettings(petId, settings);
      if (updated?.dbId) {
        await supabase.updatePetSettings(updated.dbId, updated.settings);
      }
      return { ok: true, pet: updated, ...getRosterPayload() };
    },
    onStatusUpdate(callback) {
      statusListeners.add(callback);
      return () => statusListeners.delete(callback);
    },
    onRosterUpdate(callback) {
      statusListeners.add(callback);
      return () => statusListeners.delete(callback);
    },
    destroy() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener("resize", syncBounds);
      window.removeEventListener("orientationchange", syncBounds);
      window.removeEventListener("pointermove", onWindowPointerMove);
      document.removeEventListener("touchstart", onTouchStartDoc);
      canvas.removeEventListener("pointerdown", onCanvasPointerDown);
      canvas.removeEventListener("pointerup", finishDrag);
      canvas.removeEventListener("pointercancel", finishDrag);
      statusListeners.clear();
      authListeners.clear();
      petManager.dispose();
      renderer.clear();
      layerEl.remove();
    },
  };
}
