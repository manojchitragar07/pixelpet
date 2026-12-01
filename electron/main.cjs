const { app, BrowserWindow, ipcMain, screen } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { SupabaseService } = require("./supabaseService.cjs");

const PROJECT_ROOT = path.resolve(__dirname, "..");

if (process.platform === "linux") {
  app.commandLine.appendSwitch("enable-transparent-visuals");
}

const TICK_INTERVAL_MS = 16;
const SPRITE_SIZE = 96;
const HORIZONTAL_MARGIN = 54;

let PetLifecycleStatus;
let petManager;
let supabaseService;
let authState = {
  initialized: false,
  authenticated: false,
  profile: null,
  preferences: null,
  schemaMissing: false,
  schemaMessage: "",
};

let controlWindow = null;
let petWindow = null;
let petReadyToShow = false;
let loopTimer = null;
let lastTickMs = 0;
let workArea = { x: 0, y: 0, width: 1280, height: 800 };

let ignoringMouse = true;
let activeDrag = null;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function applyFloatingWindowLayering(win) {
  if (!win || win.isDestroyed()) return;
  const level = process.platform === "linux" ? "pop-up-menu" : "screen-saver";
  win.setAlwaysOnTop(true, level);
  if (typeof win.setVisibleOnAllWorkspaces === "function") {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
}

function setPetLayerIgnoreMouse(ignore) {
  if (!petWindow || petWindow.isDestroyed()) return;
  if (ignoringMouse === ignore) return;
  ignoringMouse = ignore;
  if (ignore && process.platform !== "linux") {
    petWindow.setIgnoreMouseEvents(true, { forward: true });
  } else {
    petWindow.setIgnoreMouseEvents(ignore);
  }
}

function syncWorkAreaAndBounds() {
  const display = screen.getPrimaryDisplay();
  workArea = display.workArea;

  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.setBounds({
      x: workArea.x,
      y: workArea.y,
      width: workArea.width,
      height: workArea.height,
    });
  }

  if (petManager) {
    petManager.setBounds({
      minX: HORIZONTAL_MARGIN,
      maxX: Math.max(HORIZONTAL_MARGIN + 20, workArea.width - HORIZONTAL_MARGIN),
      minY: SPRITE_SIZE + 24,
      maxY: Math.max(SPRITE_SIZE + 36, workArea.height - 14),
    });
  }
}

function getRosterPayload() {
  const pets = petManager ? petManager.getSnapshots() : [];
  let status = PetLifecycleStatus ? PetLifecycleStatus.AWAY : "AWAY";
  if (pets.length > 0) {
    const allLeaving = pets.every((p) => p.isExiting);
    status = allLeaving
      ? PetLifecycleStatus.LEAVING
      : PetLifecycleStatus.PLAYING;
  }
  return {
    active: pets.length > 0,
    count: pets.length,
    maxPets: petManager ? petManager.maxPets : 16,
    status,
    pets,
  };
}

function getRenderFramePayload() {
  return {
    pets: petManager ? petManager.getRenderStates() : [],
    sparks: petManager ? petManager.drainSparkEvents() : [],
  };
}

function broadcastAuthState() {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send("auth:state-update", authState);
  }
}

function broadcastRoster() {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send("pet:roster-update", getRosterPayload());
  }
}

function broadcastRenderFrame() {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send("pet-layer:frame", getRenderFramePayload());
  }
}

function syncPetWindowVisibility() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const hasPets =
    authState.authenticated && petManager && petManager.count > 0;
  if (hasPets) {
    if (petReadyToShow && !petWindow.isVisible()) {
      syncWorkAreaAndBounds();
      applyFloatingWindowLayering(petWindow);
      petWindow.showInactive();
    }
  } else {
    setPetLayerIgnoreMouse(true);
    if (petWindow.isVisible()) {
      petWindow.hide();
    }
  }
}

function hitTestScreenPoint(screenPoint) {
  if (!authState.authenticated || !petManager || petManager.count === 0) {
    return false;
  }
  const localX = screenPoint.x - workArea.x;
  const localY = screenPoint.y - workArea.y;
  const states = petManager.getRenderStates();
  const halfW = SPRITE_SIZE / 2;

  for (let i = states.length - 1; i >= 0; i -= 1) {
    const p = states[i];
    if (p.opacity <= 0.1) continue;
    const top = p.y + p.yOffset - SPRITE_SIZE;
    const bottom = p.y + p.yOffset;
    if (
      localX >= p.x - halfW &&
      localX <= p.x + halfW &&
      localY >= top &&
      localY <= bottom
    ) {
      return true;
    }
  }
  return false;
}

function startSimulationLoop() {
  if (loopTimer !== null) return;
  lastTickMs = performance.now();
  loopTimer = setInterval(() => {
    if (!authState.authenticated || !petManager || petManager.count === 0) {
      stopSimulationLoop();
      syncPetWindowVisibility();
      return;
    }

    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - lastTickMs) / 1000));
    lastTickMs = now;

    const cursorScreen = screen.getCursorScreenPoint();
    const cursorLocal = {
      x: cursorScreen.x - workArea.x,
      y: cursorScreen.y - workArea.y,
    };

    petManager.update(dt, cursorLocal);
    broadcastRenderFrame();

    if (activeDrag) {
      setPetLayerIgnoreMouse(false);
    } else {
      setPetLayerIgnoreMouse(!hitTestScreenPoint(cursorScreen));
    }

    if (petManager.count === 0) {
      stopSimulationLoop();
      syncPetWindowVisibility();
    }
  }, TICK_INTERVAL_MS);
}

function stopSimulationLoop() {
  if (loopTimer !== null) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
}

function clearUserRuntimeState() {
  stopSimulationLoop();
  activeDrag = null;
  if (petManager) {
    petManager.clearImmediate(true);
  }
  authState = {
    initialized: true,
    authenticated: false,
    profile: null,
    preferences: null,
    schemaMissing: false,
    schemaMessage: "",
  };
  syncPetWindowVisibility();
  broadcastRenderFrame();
  broadcastRoster();
  broadcastAuthState();
}

function applyAuthenticatedBundle(bundle) {
  authState = {
    initialized: true,
    authenticated: true,
    profile: bundle.profile,
    preferences: bundle.preferences,
    schemaMissing: Boolean(bundle.schemaMissing),
    schemaMessage: bundle.schemaMessage || "",
  };

  ensurePetWindow();
  syncWorkAreaAndBounds();

  const shouldRestore =
    bundle.preferences?.application_preferences?.restorePetsOnLogin !== false;
  if (shouldRestore && Array.isArray(bundle.pets) && bundle.pets.length > 0) {
    petManager.restorePets(bundle.pets);
    syncPetWindowVisibility();
    startSimulationLoop();
    broadcastRenderFrame();
  } else {
    petManager.clearImmediate(true);
    syncPetWindowVisibility();
  }

  broadcastRoster();
  broadcastAuthState();
  return authState;
}

function createControlWindow() {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.focus();
    return controlWindow;
  }

  controlWindow = new BrowserWindow({
    width: 860,
    height: 720,
    minWidth: 360,
    minHeight: 500,
    title: "PIXEL PET",
    backgroundColor: "#f3efe6",
    resizable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  controlWindow.loadFile(path.join(PROJECT_ROOT, "frontend", "index.html"));

  controlWindow.on("closed", () => {
    controlWindow = null;
    stopSimulationLoop();
    if (petManager) petManager.dispose();
    if (petWindow && !petWindow.isDestroyed()) {
      petWindow.destroy();
      petWindow = null;
    }
    app.quit();
  });

  return controlWindow;
}

function ensurePetWindow() {
  if (petWindow && !petWindow.isDestroyed()) {
    return petWindow;
  }

  const display = screen.getPrimaryDisplay();
  workArea = display.workArea;
  petReadyToShow = false;

  petWindow = new BrowserWindow({
    x: workArea.x,
    y: workArea.y,
    width: workArea.width,
    height: workArea.height,
    transparent: true,
    frame: false,
    hasShadow: false,
    backgroundColor: "#00000000",
    resizable: false,
    minimizable: false,
    maximizable: false,
    closable: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    acceptFirstMouse: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  applyFloatingWindowLayering(petWindow);
  setPetLayerIgnoreMouse(true);

  petWindow.loadFile(path.join(PROJECT_ROOT, "frontend", "pet.html"));

  petWindow.webContents.once("did-finish-load", () => {
    petReadyToShow = true;
    syncPetWindowVisibility();
    broadcastRenderFrame();
  });

  petWindow.on("closed", () => {
    petWindow = null;
    petReadyToShow = false;
  });

  return petWindow;
}

async function handleAddPet(speciesId = "mochi") {
  if (!authState.authenticated) {
    return { added: false, error: "Please sign in first.", ...getRosterPayload() };
  }
  ensurePetWindow();
  syncWorkAreaAndBounds();

  const res = petManager.addPet(speciesId);
  if (!res.added) {
    return { ...res, ...getRosterPayload() };
  }

  // Persist to Supabase under authenticated user (RLS enforced)
  const saved = await supabaseService.savePet({
    petName: res.pet.name,
    species: res.pet.speciesId,
    personality: res.pet.personality,
  });

  if (saved?.ok && saved.pet?.id) {
    // Re-key active instance to its canonical DB UUID so deletions/settings match 1:1
    const inst = petManager.pets.get(res.pet.id);
    if (inst) {
      petManager.pets.delete(res.pet.id);
      inst.id = saved.pet.id;
      inst.dbId = saved.pet.id;
      inst.applySettings(saved.pet.settings);
      petManager.pets.set(saved.pet.id, inst);
      broadcastRoster();
    }
  }

  syncPetWindowVisibility();
  startSimulationLoop();
  broadcastRenderFrame();
  return { ...res, ...getRosterPayload() };
}

async function handleAddPets(speciesIds = []) {
  if (!authState.authenticated) {
    return { added: [], error: "Please sign in first.", ...getRosterPayload() };
  }
  const added = [];
  for (const speciesId of speciesIds) {
    const res = await handleAddPet(speciesId);
    if (res.added && res.pet) {
      added.push(res.pet);
    } else if (res.reason === "limit_reached") {
      return { added, limitReached: true, ...getRosterPayload() };
    }
  }
  return { added, limitReached: false, ...getRosterPayload() };
}

async function handleRemovePet(petId = null) {
  if (!authState.authenticated) {
    return { removing: false, ...getRosterPayload() };
  }
  const target = petId
    ? petManager.pets.get(petId)
    : petManager.activePets.filter((p) => !p.isExiting).slice(-1)[0];

  const res = petId
    ? petManager.removePet(petId)
    : petManager.removeLatestPet();

  if (res.removing && target?.dbId) {
    supabaseService.deletePet(target.dbId).catch(() => {});
  }
  broadcastRenderFrame();
  return { ...res, ...getRosterPayload() };
}

async function handleRemoveAll() {
  if (!authState.authenticated) {
    return { removingCount: 0, ...getRosterPayload() };
  }
  const res = petManager.removeAllPets();
  if (res.removingCount > 0) {
    supabaseService.deleteAllUserPets().catch(() => {});
  }
  broadcastRenderFrame();
  return { ...res, ...getRosterPayload() };
}

async function initCoreEngine() {
  const core = await import("../packages/pet-core/src/index.js");
  PetLifecycleStatus = core.PetLifecycleStatus;
  petManager = new core.PetManager({ maxPets: 16 });
  supabaseService = new SupabaseService();
  syncWorkAreaAndBounds();

  petManager.onChange(() => {
    broadcastRoster();
    syncPetWindowVisibility();
  });

  const restored = await supabaseService.restoreSession();
  if (restored.authenticated) {
    applyAuthenticatedBundle(restored);
  } else {
    authState = {
      initialized: true,
      authenticated: false,
      profile: null,
      preferences: null,
      schemaMissing: false,
      schemaMessage: restored.error || "",
    };
  }
}

// Auth & Account IPC Handlers
ipcMain.handle("auth:get-state", () => authState);

ipcMain.handle("auth:register", async (_e, payload) => {
  const res = await supabaseService.register(payload || {});
  if (res.authenticated) {
    applyAuthenticatedBundle(res);
  }
  return res;
});

ipcMain.handle("auth:login", async (_e, payload) => {
  const res = await supabaseService.login(payload || {});
  if (res.authenticated) {
    applyAuthenticatedBundle(res);
  }
  return res;
});

ipcMain.handle("auth:reset-password", async (_e, email) => {
  return supabaseService.requestPasswordReset(email);
});

ipcMain.handle("auth:logout", async () => {
  await supabaseService.logout();
  clearUserRuntimeState();
  return { ok: true, authenticated: false };
});

ipcMain.handle("auth:update-profile", async (_e, payload) => {
  const res = await supabaseService.updateProfile(payload || {});
  if (res.ok && res.profile) {
    authState = { ...authState, profile: res.profile };
    broadcastAuthState();
  }
  return res;
});

ipcMain.handle("auth:change-password", async (_e, payload) => {
  return supabaseService.changePassword(payload || {});
});

ipcMain.handle("auth:update-preferences", async (_e, payload) => {
  const res = await supabaseService.updateUserPreferences(payload || {});
  if (res.ok && res.preferences) {
    authState = { ...authState, preferences: res.preferences };
    broadcastAuthState();
  }
  return res;
});

ipcMain.handle("auth:delete-account", async (_e, payload) => {
  const res = await supabaseService.deleteAccount(payload || {});
  if (res.ok && res.deleted) {
    clearUserRuntimeState();
  }
  return res;
});

// Multi-Pet IPC Handlers
ipcMain.handle("pet:get-roster", () => getRosterPayload());
ipcMain.handle("pet:add", (_e, speciesId) => handleAddPet(speciesId));
ipcMain.handle("pet:add-many", (_e, speciesIds) => handleAddPets(speciesIds));
ipcMain.handle("pet:remove", (_e, petId) => handleRemovePet(petId));
ipcMain.handle("pet:remove-all", () => handleRemoveAll());
ipcMain.handle("pet:toggle-pause", (_e, petId) => {
  if (!authState.authenticated) return getRosterPayload();
  const updated = petManager.togglePausePet(petId);
  broadcastRenderFrame();
  return { pet: updated, ...getRosterPayload() };
});
ipcMain.handle("pet:update-settings", async (_e, { petId, settings }) => {
  if (!authState.authenticated) return { ok: false, error: "Not authenticated." };
  const updated = petManager.updatePetSettings(petId, settings);
  if (updated?.dbId) {
    await supabaseService.updatePetSettings(updated.dbId, updated.settings);
  }
  return { ok: true, pet: updated, ...getRosterPayload() };
});
ipcMain.handle("pet-layer:get-frame", () => getRenderFramePayload());

ipcMain.on("pet-layer:click", (_e, petId) => {
  if (authState.authenticated && petManager.clickPet(petId)) {
    broadcastRenderFrame();
  }
});

ipcMain.on("pet-layer:drag-start", (_e, { petId, screenX, screenY }) => {
  if (!authState.authenticated) return;
  const pet = petManager.pets.get(petId);
  if (!pet || pet.isExiting || pet.paused) return;
  pet.dragging = true;
  activeDrag = {
    petId,
    offsetX: screenX - workArea.x - pet.movement.x,
    offsetY: screenY - workArea.y - pet.movement.y,
  };
  setPetLayerIgnoreMouse(false);
});

ipcMain.on("pet-layer:drag-move", (_e, { petId, screenX, screenY }) => {
  if (!activeDrag || activeDrag.petId !== petId) return;
  const pet = petManager.pets.get(petId);
  if (!pet) return;
  const b = pet.movement.bounds;
  pet.movement.x = clamp(screenX - workArea.x - activeDrag.offsetX, b.minX, b.maxX);
  pet.movement.y = clamp(screenY - workArea.y - activeDrag.offsetY, b.minY, b.maxY);
  pet.movement.targetX = pet.movement.x;
  pet.movement.targetY = pet.movement.y;
  pet.movement.yOffset = 0;
  broadcastRenderFrame();
});

ipcMain.on("pet-layer:drag-end", (_e, petId) => {
  const pet = petManager.pets.get(petId);
  if (pet) {
    pet.dragging = false;
  }
  if (activeDrag && activeDrag.petId === petId) {
    activeDrag = null;
  }
});

const isVerificationMode =
  process.argv.includes("--verify-e2e") ||
  process.argv.includes("--verify-web-mobile");
const gotLock = isVerificationMode ? true : app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (controlWindow && !controlWindow.isDestroyed()) {
      if (controlWindow.isMinimized()) controlWindow.restore();
      controlWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await initCoreEngine();

    if (process.argv.includes("--verify-web-mobile")) {
      const { runWebMobileVerification } = require("./verifyRunner.cjs");
      await runWebMobileVerification({ app, projectRoot: PROJECT_ROOT });
      return;
    }

    createControlWindow();
    ensurePetWindow();

    screen.on("display-metrics-changed", syncWorkAreaAndBounds);
    screen.on("display-removed", syncWorkAreaAndBounds);

    if (process.argv.includes("--verify-e2e")) {
      const { runElectronE2E } = require("./verifyRunner.cjs");
      await runElectronE2E({
        app,
        controlWindow,
        petWindow,
        petManager,
        supabaseService,
        applyAuthenticatedBundle,
        clearUserRuntimeState,
        getAuthState: () => authState,
      });
    }
  });

  app.on("before-quit", () => {
    stopSimulationLoop();
    if (petManager) petManager.dispose();
  });

  app.on("window-all-closed", () => {
    stopSimulationLoop();
    app.quit();
  });
}
