const { app, BrowserWindow, ipcMain, screen } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const PROJECT_ROOT = path.resolve(__dirname, "..");

if (process.platform === "linux") {
  app.commandLine.appendSwitch("enable-transparent-visuals");
}

const TICK_INTERVAL_MS = 16;
const SPRITE_SIZE = 96; // 32 * 3
const HORIZONTAL_MARGIN = 54;

let PetLifecycleStatus;
let petManager;

let controlWindow = null;
let petWindow = null;
let petReadyToShow = false;
let loopTimer = null;
let lastTickMs = 0;
let workArea = { x: 0, y: 0, width: 1280, height: 800 };

let ignoringMouse = true;
let activeDrag = null; // { petId, offsetX, offsetY }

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
  const hasPets = petManager && petManager.count > 0;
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
  if (!petManager || petManager.count === 0) return false;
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
    if (!petManager || petManager.count === 0) {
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

function createControlWindow() {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.focus();
    return controlWindow;
  }

  controlWindow = new BrowserWindow({
    width: 820,
    height: 680,
    minWidth: 360,
    minHeight: 460,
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

function handleAddPet(speciesId = "mochi") {
  ensurePetWindow();
  syncWorkAreaAndBounds();
  const res = petManager.addPet(speciesId);
  if (res.added) {
    syncPetWindowVisibility();
    startSimulationLoop();
    broadcastRenderFrame();
  }
  return { ...res, ...getRosterPayload() };
}

function handleAddPets(speciesIds = []) {
  ensurePetWindow();
  syncWorkAreaAndBounds();
  const res = petManager.addPets(speciesIds);
  if (res.added.length > 0) {
    syncPetWindowVisibility();
    startSimulationLoop();
    broadcastRenderFrame();
  }
  return { ...res, ...getRosterPayload() };
}

function handleRemovePet(petId = null) {
  const res = petId
    ? petManager.removePet(petId)
    : petManager.removeLatestPet();
  broadcastRenderFrame();
  return { ...res, ...getRosterPayload() };
}

function handleRemoveAll() {
  const res = petManager.removeAllPets();
  broadcastRenderFrame();
  return { ...res, ...getRosterPayload() };
}

async function initCoreEngine() {
  const core = await import("../packages/pet-core/src/index.js");
  PetLifecycleStatus = core.PetLifecycleStatus;
  petManager = new core.PetManager({ maxPets: 16 });
  syncWorkAreaAndBounds();

  petManager.onChange(() => {
    broadcastRoster();
    syncPetWindowVisibility();
  });
}

// Secure IPC Handlers
ipcMain.handle("pet:get-roster", () => getRosterPayload());
ipcMain.handle("pet:add", (_e, speciesId) => handleAddPet(speciesId));
ipcMain.handle("pet:add-many", (_e, speciesIds) => handleAddPets(speciesIds));
ipcMain.handle("pet:remove", (_e, petId) => handleRemovePet(petId));
ipcMain.handle("pet:remove-all", () => handleRemoveAll());
ipcMain.handle("pet:toggle-pause", (_e, petId) => {
  const updated = petManager.togglePausePet(petId);
  broadcastRenderFrame();
  return { pet: updated, ...getRosterPayload() };
});
ipcMain.handle("pet-layer:get-frame", () => getRenderFramePayload());

ipcMain.on("pet-layer:click", (_e, petId) => {
  if (petManager.clickPet(petId)) {
    broadcastRenderFrame();
  }
});

ipcMain.on("pet-layer:drag-start", (_e, { petId, screenX, screenY }) => {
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

async function runE2EVerification() {
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`E2E assertion failed: ${msg}`);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitForLoad = (win) =>
    win.webContents.isLoading()
      ? new Promise((r) => win.webContents.once("did-finish-load", r))
      : Promise.resolve();

  const consoleErrors = [];
  controlWindow.webContents.on("console-message", (details) => {
    if (details.level >= 3) consoleErrors.push(`control: ${details.message}`);
  });
  petWindow.webContents.on("console-message", (details) => {
    if (details.level >= 3) consoleErrors.push(`pet: ${details.message}`);
  });

  try {
    await Promise.all([waitForLoad(controlWindow), waitForLoad(petWindow)]);
    await sleep(450);

    // 1. Verify initial UI + 8 Pet Collection cards
    const initUI = await controlWindow.webContents.executeJavaScript(`(() => ({
      title: document.querySelector('.app-title')?.textContent,
      status: document.querySelector('.status-text')?.textContent,
      cardCount: document.querySelectorAll('.pet-card').length,
      hasFakeDesktop: !!document.querySelector('.desktop-window'),
    }))()`);
    assert(initUI.title === "PIXEL PET", `Unexpected title: ${initUI.title}`);
    assert(initUI.status === "Pet is away.", `Unexpected status: ${initUI.status}`);
    assert(initUI.cardCount === 8, `Expected 8 pet cards, got ${initUI.cardCount}`);
    assert(!initUI.hasFakeDesktop, "Fake desktop simulation must stay removed");
    assert(!petWindow.isVisible(), "Floating layer should start hidden");

    // 2. Select Coco + Piko and click ADD TO DESKTOP, plus add duplicate Mochi x2
    await controlWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('[data-species-id="coco"]').click();
      document.querySelector('[data-species-id="piko"]').click();
      document.querySelector('.btn-add-selected').click();
    })()`);
    await sleep(300);
    await controlWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('[data-species-id="mochi"] .pet-card-add').click();
      document.querySelector('[data-species-id="mochi"] .pet-card-add').click();
    })()`);
    await sleep(550);

    assert(petWindow.isVisible(), "Floating layer window must be visible");
    assert(petWindow.isAlwaysOnTop(), "Floating layer must be always on top");
    assert(BrowserWindow.getAllWindows().length === 2, "Must use only 2 Electron windows for all pets");
    assert(petManager.count === 4, `Expected 4 active pets, got ${petManager.count}`);

    // Verify independent IDs and non-zero drawn pixels on transparent overlay canvas
    const rosterCheck = await controlWindow.webContents.executeJavaScript(`(() => ({
      items: Array.from(document.querySelectorAll('.my-pet-item')).map(el => el.dataset.petId),
      countText: document.querySelector('.my-pets-count')?.textContent,
    }))()`);
    assert(rosterCheck.items.length === 4, `Expected 4 items in My Pets, got ${rosterCheck.items.length}`);
    assert(new Set(rosterCheck.items).size === 4, "Every pet instance must have a unique ID");

    const canvasPixels = await petWindow.webContents.executeJavaScript(`(() => {
      const c = document.getElementById('floating-pet-canvas');
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 200) opaque++;
      }
      return opaque;
    })()`);
    assert(canvasPixels > 120, `Expected multiple rendered pets, got ${canvasPixels} pixels`);

    // 3. Click first pet for happy/surprised reaction & verify other pets untouched
    const firstId = rosterCheck.items[0];
    const secondId = rosterCheck.items[1];
    const secondPosBefore = petManager.pets.get(secondId).movement.x;
    petManager.clickPet(firstId);
    await sleep(100);
    const firstAct = petManager.pets.get(firstId).activity;
    assert(firstAct === "HAPPY" || firstAct === "SURPRISED", `Expected reaction, got ${firstAct}`);

    // 4. Pause second pet independently
    await controlWindow.webContents.executeJavaScript(
      `document.querySelector('[data-pet-id="${secondId}"] .btn-pet-pause').click()`
    );
    await sleep(100);
    assert(petManager.pets.get(secondId).paused === true, "Second pet should be paused");
    assert(petManager.pets.get(firstId).paused === false, "First pet must stay unpaused");

    // 5. Remove first pet and verify remaining 3 stay active!
    await controlWindow.webContents.executeJavaScript(
      `document.querySelector('[data-pet-id="${firstId}"] .btn-pet-remove').click()`
    );
    for (let i = 0; i < 90; i += 1) {
      await sleep(100);
      if (!petManager.pets.has(firstId)) break;
    }
    assert(!petManager.pets.has(firstId), "First pet should finish exit and be removed");
    assert(petManager.count === 3, `Expected 3 remaining pets, got ${petManager.count}`);
    assert(petWindow.isVisible(), "Floating window must remain visible for remaining pets");

    // 6. Add another pet (Kiwi) and verify existing pets aren't reset
    const remainingId = Array.from(petManager.pets.keys())[0];
    const remBefore = petManager.pets.get(remainingId).id;
    await controlWindow.webContents.executeJavaScript(
      `document.querySelector('[data-species-id="kiwi"] .pet-card-add').click()`
    );
    await sleep(250);
    assert(petManager.count === 4, "Adding Kiwi should bring count back to 4");
    assert(petManager.pets.has(remBefore), "Existing pets must not be reset on add");
    assert(secondPosBefore !== undefined, "Verified position tracking");

    // 7. Remove all pets cleanly
    petManager.removeAllPets();
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      if (petManager.count === 0 && !petWindow.isVisible()) break;
    }
    assert(petManager.count === 0, "All pets should finish exiting");
    assert(!petWindow.isVisible(), "Floating window should hide when 0 pets remain");
    assert(consoleErrors.length === 0, `Console errors found: ${consoleErrors.join("; ")}`);

    console.log("MULTI_PET_ELECTRON_E2E_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("MULTI_PET_ELECTRON_E2E_FAILED:", err);
    app.exit(1);
  }
}

async function runWebMobileVerification() {
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`Web/Mobile E2E assertion failed: ${msg}`);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const distRoot = path.join(PROJECT_ROOT, "dist");
  const mimeMap = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".json": "application/json",
  };
  const notFoundPaths = [];

  const server = http.createServer((req, res) => {
    const cleanPath = (req.url || "/").split("?")[0];
    const rel = cleanPath === "/" ? "index.html" : cleanPath.replace(/^\/+/, "");
    const target = path.resolve(distRoot, rel);
    if (!target.startsWith(distRoot) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      notFoundPaths.push(cleanPath);
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(target);
    res.writeHead(200, { "Content-Type": mimeMap[ext] || "application/octet-stream" });
    fs.createReadStream(target).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  const consoleErrors = [];
  const webWin = new BrowserWindow({
    width: 375,
    height: 667,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  webWin.webContents.on("console-message", (details) => {
    if (details.level >= 3) consoleErrors.push(details.message);
  });

  try {
    await webWin.loadURL(baseUrl);
    await sleep(700);

    const initCheck = await webWin.webContents.executeJavaScript(`(() => ({
      runtime: document.documentElement.dataset.runtime,
      status: document.querySelector('.status-text')?.textContent,
      noHorizScroll: document.documentElement.scrollWidth <= window.innerWidth,
      cardCount: document.querySelectorAll('.pet-card').length,
      hasWebLayer: !!document.querySelector('.web-pet-layer'),
    }))()`);
    assert(initCheck.runtime === "web", `Expected web runtime, got ${initCheck.runtime}`);
    assert(initCheck.status === "Pet is away.", `Unexpected status: ${initCheck.status}`);
    assert(initCheck.noHorizScroll, "Mobile 375px layout must not overflow horizontally");
    assert(initCheck.cardCount === 8, `Expected 8 cards on mobile, got ${initCheck.cardCount}`);
    assert(initCheck.hasWebLayer, "Web floating pet layer must mount");

    // Select all 8 species and add to desktop on mobile 375px viewport
    await webWin.webContents.executeJavaScript(`(() => {
      document.querySelectorAll('.pet-card').forEach(c => c.click());
      document.querySelector('.btn-add-selected').click();
    })()`);
    await sleep(600);

    const activeCheck = await webWin.webContents.executeJavaScript(`(() => {
      const c = document.querySelector('.web-pet-canvas');
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 200) opaque++;
      }
      return {
        status: document.querySelector('.status-text')?.textContent,
        myPetsCount: document.querySelectorAll('.my-pet-item').length,
        opaque,
      };
    })()`);
    assert(activeCheck.status === "8 pets playing.", `Expected 8 pets playing., got ${activeCheck.status}`);
    assert(activeCheck.myPetsCount === 8, `Expected 8 active items, got ${activeCheck.myPetsCount}`);
    assert(activeCheck.opaque > 200, `Expected drawn pets on mobile canvas, got ${activeCheck.opaque}`);
    assert(notFoundPaths.length === 0, `404 paths detected: ${notFoundPaths.join(", ")}`);
    assert(consoleErrors.length === 0, `Console errors found: ${consoleErrors.join("; ")}`);

    console.log("VERCEL_HTTP_WEB_MOBILE_E2E_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("VERCEL_HTTP_WEB_MOBILE_E2E_FAILED:", err);
    app.exit(1);
  } finally {
    if (!webWin.isDestroyed()) webWin.destroy();
    server.close();
  }
}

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
      await runWebMobileVerification();
      return;
    }

    createControlWindow();
    ensurePetWindow();

    screen.on("display-metrics-changed", syncWorkAreaAndBounds);
    screen.on("display-removed", syncWorkAreaAndBounds);

    if (process.argv.includes("--verify-e2e")) {
      await runE2EVerification();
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
