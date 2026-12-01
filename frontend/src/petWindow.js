import {
  CanvasPetRenderer,
  DEFAULT_ANIMATION_SPECS,
  PetLifecycleStatus,
  PetState,
  SpriteAnimationController,
  SpriteSheetLoader,
} from "../../packages/pet-core/src/index.js";
import { ASSET_URLS, SPRITE_DISPLAY_SCALE } from "./config.js";

async function bootstrapPetWindow() {
  const canvas = document.getElementById("floating-pet-canvas");
  const api = window.pixelPetAPI;

  if (!api) {
    throw new Error("pixelPetAPI preload bridge is not available.");
  }

  const loader = new SpriteSheetLoader();
  await loader.loadAll(ASSET_URLS);

  const animator = new SpriteAnimationController(DEFAULT_ANIMATION_SPECS);
  animator.setAnimation(PetState.IDLE);

  const renderer = new CanvasPetRenderer(canvas, {
    spriteScale: SPRITE_DISPLAY_SCALE,
    groundPadding: 14,
  });

  const syncCanvasSize = () => {
    renderer.resize(window.innerWidth, window.innerHeight);
  };
  syncCanvasSize();
  window.addEventListener("resize", syncCanvasSize);

  let petState = {
    active: false,
    status: PetLifecycleStatus.AWAY,
    state: PetState.IDLE,
    facing: 1,
    yOffset: 0,
    scale: 1,
    opacity: 1,
  };

  const applyRenderState = (next) => {
    if (!next) return;
    if (next.state && next.state !== animator.activeKey) {
      animator.setAnimation(next.state);
    }
    if (next.sparkle) {
      const groundY = renderer.height - renderer.groundPadding;
      renderer.spawnSparkles(renderer.width / 2, groundY - 42, 8);
    }
    petState = next;
  };

  const unsubscribe = api.onPetState(applyRenderState);
  const initial = await api.getPetState();
  applyRenderState(initial);

  // Click (happy reaction) & Drag (move across macOS desktop) handling
  let dragging = false;
  let moved = false;
  let startScreenX = 0;
  let startScreenY = 0;

  const onPointerDown = (event) => {
    if (
      event.button !== 0 ||
      !petState.active ||
      petState.status !== PetLifecycleStatus.PLAYING
    ) {
      return;
    }
    dragging = true;
    moved = false;
    startScreenX = event.screenX;
    startScreenY = event.screenY;
    canvas.classList.add("is-dragging");
    canvas.setPointerCapture(event.pointerId);
    api.dragStart(event.screenX, event.screenY);
  };

  const onPointerMove = (event) => {
    if (!dragging) return;
    const dist = Math.hypot(
      event.screenX - startScreenX,
      event.screenY - startScreenY
    );
    if (dist >= 4) {
      moved = true;
    }
    if (moved) {
      api.dragMove(event.screenX, event.screenY);
    }
  };

  const finishPointer = (event) => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("is-dragging");
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    api.dragEnd();
    if (!moved) {
      api.petClicked();
    }
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", finishPointer);
  canvas.addEventListener("pointercancel", finishPointer);

  // Smooth 60fps sprite frame & effects loop
  let rafId = null;
  let lastTime = performance.now();

  const tick = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    renderer.updateEffects(dt);

    if (petState.active) {
      animator.update(dt);
      const frame = animator.getCurrentFrame();
      const image = frame ? loader.get(frame.assetKey) : null;
      renderer.render({
        visible: true,
        image,
        frame,
        x: renderer.width / 2,
        yOffset: petState.yOffset || 0,
        facing: petState.facing || 1,
        scale: petState.scale ?? 1,
        opacity: petState.opacity ?? 1,
      });
    } else {
      renderer.clear();
    }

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
      window.removeEventListener("resize", syncCanvasSize);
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
  console.error("Failed to initialize Floating Pet window:", err);
});
