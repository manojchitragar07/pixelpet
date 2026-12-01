import { PetLifecycleStatus } from "../../packages/pet-core/src/index.js";
import { ControlPanel } from "./components/ControlPanel.js";
import { MyPetsPanel } from "./components/MyPetsPanel.js";
import { PetCollection } from "./components/PetCollection.js";
import { ASSET_URLS } from "./config.js";
import { createWebFloatingPetBridge } from "./webFloatingPet.js";

async function bootstrapControlPanel() {
  const controlMount = document.getElementById("control-panel-mount");
  const collectionMount = document.getElementById("pet-collection-mount");
  const myPetsMount = document.getElementById("my-pets-mount");

  const isElectron = Boolean(window.pixelPetAPI);
  document.documentElement.dataset.runtime = isElectron ? "electron" : "web";

  const api = isElectron
    ? window.pixelPetAPI
    : await createWebFloatingPetBridge();

  const controlPanel = new ControlPanel(controlMount, {
    baseSpriteUrl: ASSET_URLS.base,
    onAddPet: () => {
      api.addPet("mochi").catch((err) => console.error("Failed to add pet:", err));
    },
    onRemovePet: () => {
      api.removePet().catch((err) => console.error("Failed to remove pet:", err));
    },
  });

  const petCollection = new PetCollection(collectionMount, {
    assetsRootUrl: "../assets",
    onAddSingle: (speciesId) => {
      api.addPet(speciesId).catch((err) => console.error("Failed to add pet:", err));
    },
    onAddSelected: (speciesIds) => {
      api.addPets(speciesIds).then(() => {
        petCollection.clearSelection();
      }).catch((err) => console.error("Failed to add selected pets:", err));
    },
  });

  const myPetsPanel = new MyPetsPanel(myPetsMount, {
    assetsRootUrl: "../assets",
    onRemovePet: (petId) => {
      api.removePet(petId).catch((err) => console.error("Failed to remove pet:", err));
    },
    onTogglePause: (petId) => {
      api.togglePausePet(petId).catch((err) => console.error("Failed to toggle pause:", err));
    },
    onRemoveAll: () => {
      api.removeAllPets().catch((err) => console.error("Failed to remove all pets:", err));
    },
  });

  const applyRoster = (roster) => {
    const safeRoster = roster || {
      status: PetLifecycleStatus.AWAY,
      count: 0,
      maxPets: 16,
      pets: [],
    };
    controlPanel.update(safeRoster);
    myPetsPanel.update(safeRoster);
    petCollection.setCapacityReached(
      (safeRoster.count ?? 0) >= (safeRoster.maxPets ?? 16)
    );
  };

  const unsubscribe = api.onRosterUpdate(applyRoster);
  const initial = await api.getRosterState();
  applyRoster(initial);

  window.addEventListener(
    "beforeunload",
    () => {
      unsubscribe();
      controlPanel.destroy();
      petCollection.destroy();
      if (!isElectron && typeof api.destroy === "function") {
        api.destroy();
      }
    },
    { once: true }
  );
}

bootstrapControlPanel().catch((err) => {
  console.error("Failed to initialize Pixel Pet Control Panel:", err);
});
