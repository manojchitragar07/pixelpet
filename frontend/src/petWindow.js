import { DesktopPetRenderer } from "../../packages/pet-core/src/index.js";
import { SPRITE_DISPLAY_SCALE } from "./config.js";

async function bootstrapPetWindow() {
  const canvas = document.getElementById("floating-pet-canvas");
  const api = window.pixelPetAPI;

  if (!api) {
    throw new Error("pixelPetAPI preload bridge is not available.");
  }

  const renderer = new DesktopPetRenderer(canvas, {
    spriteScale: SPRITE_DISPLAY_SCALE,
    assetsRootUrl: "../assets",
  });

  await renderer.preloadAllSpecies();

  const syncSize = () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  };
  syncSize();
  window.addEventListener("resize", syncSize);

  let latestPets = [];

  const applyFrame = (payload) => {
    if (!payload) return;
    latestPets = payload.pets || [];
    if (Array.isArray(payload.sparks)) {
      for (const sp of payload.sparks) {
        renderer.spawnSparkles(sp.x, sp.y, sp.color, sp.count || 7);
      }
    }
  };

  const unsubscribe = api.onRenderFrame(applyFrame);
  const initial = await api.getRenderFrame();
  applyFrame(initial);

  // Per-pet click & drag handling across the transparent overlay
  let dragPetId = null;
  let moved = false;
  let startScreenX = 0;
  let startScreenY = 0;

  const onPointerMoveHover = (event) => {
    if (dragPetId) return;
    const hit = renderer.hitTest(latestPets, event.clientX, event.clientY);
    canvas.style.cursor = hit ? "grab" : "default";
  };

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    const hit = renderer.hitTest(latestPets, event.clientX, event.clientY);
    if (!hit) return;

    dragPetId = hit.id;
    moved = false;
    startScreenX = event.screenX;
    startScreenY = event.screenY;
    canvas.style.cursor = "grabbing";
    canvas.setPointerCapture(event.pointerId);
    api.dragStart(dragPetId, event.screenX, event.screenY);
  };

  const onPointerMove = (event) => {
    if (!dragPetId) {
      onPointerMoveHover(event);
      return;
    }
    const dist = Math.hypot(
      event.screenX - startScreenX,
      event.screenY - startScreenY
    );
    if (dist >= 5) {
      moved = true;
    }
    if (moved) {
      api.dragMove(dragPetId, event.screenX, event.screenY);
    }
  };

  const finishPointer = (event) => {
    if (!dragPetId) return;
    const petId = dragPetId;
    dragPetId = null;
    canvas.style.cursor = "grab";
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    api.dragEnd(petId);
    if (!moved) {
      api.petClicked(petId);
    }
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", finishPointer);
  canvas.addEventListener("pointercancel", finishPointer);

  let rafId = null;
  let lastTime = performance.now();

  const tick = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    renderer.updateEffects(dt);
    renderer.render(latestPets);
    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);

  window.addEventListener(
    "beforeunload",
    () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      unsubscribe();
      window.removeEventListener("resize", syncSize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", finishPointer);
      canvas.removeEventListener("pointercancel", finishPointer);
      renderer.clear();
    },
    { once: true }
  );
}

bootstrapPetWindow().catch((err) => {
  console.error("Failed to initialize Multi-Pet Overlay:", err);
});
