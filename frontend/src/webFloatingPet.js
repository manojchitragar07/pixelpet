import {
  DesktopPetRenderer,
  PetLifecycleStatus,
  PetManager,
} from "../../packages/pet-core/src/index.js";

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getResponsiveSpriteScale(viewportWidth) {
  return viewportWidth < 520 ? 2.5 : 3;
}

/**
 * Multi-pet Web & Mobile transparent viewport bridge.
 * Implements the exact same IPC surface as Electron's preload script so
 * desktop browsers, tablets, iOS, and Android screens run all 8 pets smoothly.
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
  const statusListeners = new Set();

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

  // Non-blocking pointer/touch hit-testing: only capture pointer when touching a pet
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

    const hit = renderer.hitTest(
      petManager.getRenderStates(),
      event.clientX,
      event.clientY
    );
    canvas.style.pointerEvents = hit ? "auto" : "none";
    canvas.style.cursor = hit ? "grab" : "default";
  };

  const onCanvasPointerDown = (event) => {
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

  // On touch screens, capture pointerdown when tapping directly on a pet hitbox
  const onTouchStartDoc = (event) => {
    if (event.touches.length !== 1) return;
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

    petManager.update(dt, cursorPos);
    for (const sp of petManager.drainSparkEvents()) {
      renderer.spawnSparkles(sp.x, sp.y, sp.color, sp.count || 7);
    }
    renderer.updateEffects(dt);
    renderer.render(petManager.getRenderStates());

    rafId = window.requestAnimationFrame(tick);
  };
  rafId = window.requestAnimationFrame(tick);

  return {
    async getStatus() {
      return getRosterPayload();
    },
    async getRosterState() {
      return getRosterPayload();
    },
    async addPet(speciesId = "mochi") {
      const res = petManager.addPet(speciesId);
      return { ...res, ...getRosterPayload() };
    },
    async addPets(speciesIds = []) {
      const res = petManager.addPets(speciesIds);
      return { ...res, ...getRosterPayload() };
    },
    async removePet(petId = null) {
      const res = petId
        ? petManager.removePet(petId)
        : petManager.removeLatestPet();
      return { ...res, ...getRosterPayload() };
    },
    async removeAllPets() {
      const res = petManager.removeAllPets();
      return { ...res, ...getRosterPayload() };
    },
    async togglePausePet(petId) {
      const pet = petManager.togglePausePet(petId);
      return { pet, ...getRosterPayload() };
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
      petManager.dispose();
      renderer.clear();
      layerEl.remove();
    },
  };
}
