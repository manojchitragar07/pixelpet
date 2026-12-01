import { PetLifecycleStatus } from "../../packages/pet-core/src/index.js";
import { ControlPanel } from "./components/ControlPanel.js";
import { ASSET_URLS } from "./config.js";

async function bootstrapControlPanel() {
  const controlMount = document.getElementById("control-panel-mount");
  const api = window.pixelPetAPI;

  if (!api) {
    throw new Error("pixelPetAPI preload bridge is not available.");
  }

  const controlPanel = new ControlPanel(controlMount, {
    baseSpriteUrl: ASSET_URLS.base,
    onAddPet: () => {
      api.addPet().catch((err) => {
        console.error("Failed to add pet:", err);
      });
    },
    onRemovePet: () => {
      api.removePet().catch((err) => {
        console.error("Failed to remove pet:", err);
      });
    },
  });

  const applyStatus = (payload) => {
    const status = payload?.status || PetLifecycleStatus.AWAY;
    const animState = payload?.animationState || "IDLE";
    controlPanel.update(status, animState);
  };

  const unsubscribe = api.onStatusUpdate(applyStatus);
  const initial = await api.getStatus();
  applyStatus(initial);

  window.addEventListener(
    "beforeunload",
    () => {
      unsubscribe();
      controlPanel.destroy();
    },
    { once: true }
  );
}

bootstrapControlPanel().catch((err) => {
  console.error("Failed to initialize Pixel Pet Control Panel:", err);
});
