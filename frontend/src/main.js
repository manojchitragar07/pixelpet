import { PetLifecycleStatus } from "../../packages/pet-core/src/index.js";
import { AuthView } from "./components/AuthView.js";
import { ControlPanel } from "./components/ControlPanel.js";
import { MyPetsPanel } from "./components/MyPetsPanel.js";
import { PetCollection } from "./components/PetCollection.js";
import { ProfileView } from "./components/ProfileView.js";
import { ASSET_URLS } from "./config.js";
import { createWebFloatingPetBridge } from "./webFloatingPet.js";

function renderUserBar(mountEl, { onToggleProfile, onLogout }) {
  const bar = document.createElement("div");
  bar.className = "user-bar";
  bar.hidden = true;
  bar.innerHTML = `
    <div class="user-bar-left">
      <img class="user-bar-avatar pixel-art" src="${ASSET_URLS.base}" alt="" width="34" height="34" />
      <div class="user-bar-info">
        <span class="user-bar-name"></span>
        <span class="user-bar-email"></span>
      </div>
    </div>
    <div class="user-bar-actions">
      <button type="button" class="btn btn-outline btn-xs btn-open-profile">PROFILE</button>
      <button type="button" class="btn btn-ghost btn-xs btn-sign-out">SIGN OUT</button>
    </div>
  `;
  bar.querySelector(".btn-open-profile").addEventListener("click", onToggleProfile);
  bar.querySelector(".btn-sign-out").addEventListener("click", onLogout);
  mountEl.appendChild(bar);
  return bar;
}

async function bootstrapControlPanel() {
  const userBarMount = document.getElementById("user-bar-mount");
  const authMount = document.getElementById("auth-mount");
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

  let currentAuth = { authenticated: false };
  let currentRoster = {
    status: PetLifecycleStatus.AWAY,
    count: 0,
    maxPets: 16,
    pets: [],
  };

  const authView = new AuthView(authMount, {
    assetsRootUrl: "../assets",
    onLogin: (payload) => api.login(payload),
    onRegister: (payload) => api.register(payload),
    onResetPassword: (email) => api.resetPassword(email),
  });

  const profileView = new ProfileView(profileMount, {
    assetsRootUrl: "../assets",
    onClose: () => {},
    onUpdateProfile: (payload) => api.updateProfile(payload),
    onUpdatePreferences: (payload) => api.updatePreferences(payload),
    onChangePassword: (payload) => api.changePassword(payload),
    onDeleteAccount: (payload) => api.deleteAccount(payload),
  });

  const userBar = renderUserBar(userBarMount, {
    onToggleProfile: () => profileView.toggle(currentAuth, currentRoster.count),
    onLogout: () => api.logout(),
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

  const applyAuth = (nextAuth) => {
    currentAuth = nextAuth || { authenticated: false };
    const loggedIn = Boolean(currentAuth.authenticated);

    const theme = currentAuth.preferences?.theme || "warm-retro";
    document.documentElement.dataset.theme = theme;

    if (loggedIn) {
      authView.hide();
      workspaceEl.hidden = false;
      userBar.hidden = false;
      const profile = currentAuth.profile || {};
      userBar.querySelector(".user-bar-name").textContent =
        profile.full_name || "Pixel Pet Trainer";
      userBar.querySelector(".user-bar-email").textContent = profile.email || "";
      userBar.querySelector(".user-bar-avatar").src =
        profile.avatar_url || ASSET_URLS.base;

      if (currentAuth.schemaMissing && currentAuth.schemaMessage) {
        schemaBannerEl.hidden = false;
        schemaBannerEl.textContent = currentAuth.schemaMessage;
      } else {
        schemaBannerEl.hidden = true;
      }

      if (!profileView.root.hidden) {
        profileView.render(currentAuth, currentRoster.count);
      }
    } else {
      authView.show();
      workspaceEl.hidden = true;
      userBar.hidden = true;
      schemaBannerEl.hidden = true;
      profileView.close();
      petCollection.clearSelection();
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

  const unsubAuth = api.onAuthUpdate(applyAuth);
  const unsubRoster = api.onRosterUpdate(applyRoster);

  const [initAuth, initRoster] = await Promise.all([
    api.getAuthState(),
    api.getRosterState(),
  ]);
  applyAuth(initAuth);
  applyRoster(initRoster);

  window.addEventListener(
    "beforeunload",
    () => {
      unsubAuth();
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
