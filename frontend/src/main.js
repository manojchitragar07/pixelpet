import { PetLifecycleStatus } from "../../packages/pet-core/src/index.js";
import { ControlPanel } from "./components/ControlPanel.js";
import { MyPetsPanel } from "./components/MyPetsPanel.js";
import { PetCollection } from "./components/PetCollection.js";
import { ProfileView } from "./components/ProfileView.js";
import { WelcomeView } from "./components/WelcomeView.js";
import { ASSET_URLS } from "./config.js";
import { createWebFloatingPetBridge } from "./webFloatingPet.js";

function renderUserBar(mountEl, { onHome, onToggleProfile, onSwitchUser }) {
  const bar = document.createElement("nav");
  bar.className = "user-bar";
  bar.setAttribute("aria-label", "Main navigation");
  bar.hidden = true;
  bar.innerHTML = `
    <div class="user-bar-left">
      <img class="user-bar-avatar pixel-art" src="${ASSET_URLS.base}" alt="" width="34" height="34" />
      <div class="user-bar-info">
        <span class="user-bar-name"></span>
        <span class="user-bar-sub">Your Little Pet World</span>
      </div>
    </div>
    <div class="user-bar-actions">
      <button type="button" class="btn btn-outline btn-xs btn-nav-home is-active">HOME</button>
      <button type="button" class="btn btn-outline btn-xs btn-open-profile">PROFILE</button>
      <button type="button" class="btn btn-ghost btn-xs btn-switch-user">SWITCH USER</button>
    </div>
  `;
  bar.querySelector(".btn-nav-home").addEventListener("click", onHome);
  bar.querySelector(".btn-open-profile").addEventListener("click", onToggleProfile);
  bar.querySelector(".btn-switch-user").addEventListener("click", onSwitchUser);
  mountEl.appendChild(bar);
  return bar;
}

async function bootstrapControlPanel() {
  const userBarMount = document.getElementById("user-bar-mount");
  const welcomeMount = document.getElementById("welcome-mount");
  const profileMount = document.getElementById("profile-mount");
  const schemaBannerEl = document.getElementById("schema-banner");
  const workspaceEl = document.getElementById("workspace-sections");
  const controlMount = document.getElementById("control-panel-mount");
  const collectionMount = document.getElementById("pet-collection-mount");
  const myPetsMount = document.getElementById("my-pets-mount");

  const isElectron = Boolean(window.pixelPetAPI);
  document.documentElement.dataset.runtime = isElectron ? "electron" : "web";

  const api = isElectron
    ? window.pixelPetAPI
    : await createWebFloatingPetBridge();

  let currentUserState = { entered: false };
  let currentRoster = {
    status: PetLifecycleStatus.AWAY,
    count: 0,
    maxPets: 16,
    pets: [],
  };

  const syncNavActive = () => {
    const profileOpen = !profileView.root.hidden;
    const homeBtn = userBar.querySelector(".btn-nav-home");
    const profileBtn = userBar.querySelector(".btn-open-profile");
    if (homeBtn) homeBtn.classList.toggle("is-active", !profileOpen);
    if (profileBtn) profileBtn.classList.toggle("is-active", profileOpen);
  };

  const welcomeView = new WelcomeView(welcomeMount, {
    assetsRootUrl: "../assets",
    onEnterWorld: (payload) => api.enterWorld(payload),
  });

  const profileView = new ProfileView(profileMount, {
    assetsRootUrl: "../assets",
    onClose: () => {
      syncNavActive();
    },
    onUpdateProfile: (payload) => api.updateProfile(payload),
    onUpdatePreferences: (payload) => api.updatePreferences(payload),
  });

  const userBar = renderUserBar(userBarMount, {
    onHome: () => {
      profileView.close();
      if (currentUserState.entered) {
        workspaceEl.hidden = false;
      }
      syncNavActive();
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onToggleProfile: () => {
      profileView.toggle(currentUserState, currentRoster.count);
      syncNavActive();
    },
    onSwitchUser: () => api.switchUser(),
  });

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
      api
        .addPets(speciesIds)
        .then(() => petCollection.clearSelection())
        .catch((err) => console.error("Failed to add selected pets:", err));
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
    onUpdateSettings: (petId, settings) => {
      api
        .updatePetSettings(petId, settings)
        .catch((err) => console.error("Failed to update pet settings:", err));
    },
    onRemoveAll: () => {
      api.removeAllPets().catch((err) => console.error("Failed to remove all pets:", err));
    },
  });

  const applyUserState = (nextState) => {
    currentUserState = nextState || { entered: false };
    const entered = Boolean(currentUserState.entered);

    const theme = currentUserState.preferences?.theme || "warm-retro";
    document.documentElement.dataset.theme = theme;

    if (entered) {
      welcomeView.hide();
      workspaceEl.hidden = false;
      userBar.hidden = false;
      const user = currentUserState.user || currentUserState.profile || {};
      const displayName = user.name || "Friend";
      userBar.querySelector(".user-bar-name").textContent =
        `Hey, ${displayName}! Your pets missed you!`;
      userBar.querySelector(".user-bar-avatar").src = ASSET_URLS.base;

      if (currentUserState.schemaMissing && currentUserState.schemaMessage) {
        schemaBannerEl.hidden = false;
        schemaBannerEl.textContent = currentUserState.schemaMessage;
      } else {
        schemaBannerEl.hidden = true;
      }

      if (!profileView.root.hidden) {
        profileView.render(currentUserState, currentRoster.count);
      }
      syncNavActive();
    } else {
      welcomeView.show();
      workspaceEl.hidden = true;
      userBar.hidden = true;
      schemaBannerEl.hidden = true;
      profileView.close();
      petCollection.clearSelection();
      syncNavActive();
    }
  };

  const applyRoster = (roster) => {
    currentRoster = roster || {
      status: PetLifecycleStatus.AWAY,
      count: 0,
      maxPets: 16,
      pets: [],
    };
    controlPanel.update(currentRoster);
    myPetsPanel.update(currentRoster);
    petCollection.setCapacityReached(
      (currentRoster.count ?? 0) >= (currentRoster.maxPets ?? 16)
    );
    const countEl = profileView.root.querySelector(".profile-pet-count");
    if (countEl) {
      countEl.textContent = String(currentRoster.count ?? 0);
    }
  };

  const unsubUser = api.onUserUpdate(applyUserState);
  const unsubRoster = api.onRosterUpdate(applyRoster);

  const [initUser, initRoster] = await Promise.all([
    api.getUserState(),
    api.getRosterState(),
  ]);
  applyUserState(initUser);
  applyRoster(initRoster);

  window.addEventListener(
    "beforeunload",
    () => {
      unsubUser();
      unsubRoster();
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
