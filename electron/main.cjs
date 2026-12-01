const { app, BrowserWindow, ipcMain, screen } = require("electron");
const path = require("node:path");

const PROJECT_ROOT = path.resolve(__dirname, "..");

const PET_WIN_WIDTH = 144;
const PET_WIN_HEIGHT = 144;
const HORIZONTAL_MARGIN = 52;
const TICK_INTERVAL_MS = 16;

let PetState;
let PetLifecycleStatus;
let stateMachine;
let movement;

let controlWindow = null;
let petWindow = null;
let loopTimer = null;
let lastTickMs = 0;

let petActive = false;
let petStatus = "AWAY";
let petReadyToShow = false;
let petBaseY = 0;
let lastWindowX = null;
let lastWindowY = null;

let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
let pendingSparkle = false;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getActiveWorkArea(point = null) {
  const display = point
    ? screen.getDisplayNearestPoint(point)
    : screen.getPrimaryDisplay();
  return display.workArea;
}

function syncDisplayBounds(point = null, resetToBottom = false) {
  const area = getActiveWorkArea(point);
  const minX = area.x + HORIZONTAL_MARGIN;
  const maxX = Math.max(minX + 20, area.x + area.width - HORIZONTAL_MARGIN);
  movement.setBounds(minX, maxX);

  const minY = area.y;
  const maxY = Math.max(minY, area.y + area.height - PET_WIN_HEIGHT);
  if (resetToBottom || petBaseY === 0) {
    petBaseY = maxY;
  } else {
    petBaseY = clamp(petBaseY, minY, maxY);
  }
}

function getControlStatusPayload() {
  return {
    active: petActive,
    status: petStatus,
    animationState: stateMachine ? stateMachine.state : "IDLE",
  };
}

function getPetRenderPayload() {
  const sparkle = pendingSparkle;
  pendingSparkle = false;
  return {
    active: petActive,
    status: petStatus,
    state: stateMachine ? stateMachine.state : "IDLE",
    facing: movement ? movement.facing : 1,
    yOffset: movement ? movement.yOffset : 0,
    scale: movement ? movement.getPopInScale() : 1,
    opacity: movement ? movement.getOpacity() : 1,
    sparkle,
  };
}

function broadcastControlStatus() {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send("pet:status-update", getControlStatusPayload());
  }
}

function broadcastPetRenderState() {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send("pet:render-state", getPetRenderPayload());
  }
}

function positionPetWindow() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const nextX = Math.round(movement.x - PET_WIN_WIDTH / 2);
  const nextY = Math.round(petBaseY);
  if (nextX !== lastWindowX || nextY !== lastWindowY) {
    lastWindowX = nextX;
    lastWindowY = nextY;
    petWindow.setPosition(nextX, nextY, false);
  }
}

function completePetExit() {
  stopSimulationLoop();
  petActive = false;
  isDragging = false;
  petStatus = PetLifecycleStatus.AWAY;
  stateMachine.reset(PetState.IDLE);
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.hide();
  }
  broadcastPetRenderState();
  broadcastControlStatus();
}

function startSimulationLoop() {
  if (loopTimer !== null) return;
  lastTickMs = performance.now();
  loopTimer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - lastTickMs) / 1000));
    lastTickMs = now;

    if (!petActive) return;

    if (!isDragging) {
      stateMachine.tick(dt);
      const outcome = movement.update(dt, stateMachine);
      if (outcome && outcome.nextState) {
        stateMachine.transition(outcome.nextState, outcome.reason);
      }
      if (outcome && outcome.exitCompleted) {
        completePetExit();
        return;
      }
    }

    positionPetWindow();
    broadcastPetRenderState();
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
    width: 560,
    height: 320,
    minWidth: 440,
    minHeight: 280,
    title: "PIXEL PET",
    backgroundColor: "#f3efe6",
    resizable: true,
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

  petReadyToShow = false;
  petWindow = new BrowserWindow({
    width: PET_WIN_WIDTH,
    height: PET_WIN_HEIGHT,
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

  petWindow.setAlwaysOnTop(true, "screen-saver");
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  petWindow.loadFile(path.join(PROJECT_ROOT, "frontend", "pet.html"));

  petWindow.webContents.once("did-finish-load", () => {
    petReadyToShow = true;
    if (petActive && petWindow && !petWindow.isDestroyed()) {
      positionPetWindow();
      petWindow.setAlwaysOnTop(true, "screen-saver");
      petWindow.showInactive();
      broadcastPetRenderState();
    }
  });

  petWindow.on("closed", () => {
    petWindow = null;
    petReadyToShow = false;
  });

  return petWindow;
}

function spawnPet() {
  if (petActive) {
    return { spawned: false, ...getControlStatusPayload() };
  }

  ensurePetWindow();
  syncDisplayBounds(null, true);

  petActive = true;
  isDragging = false;
  petStatus = PetLifecycleStatus.PLAYING;
  stateMachine.reset(PetState.IDLE);
  movement.spawnAt();
  pendingSparkle = true;

  lastWindowX = null;
  lastWindowY = null;
  positionPetWindow();

  if (petReadyToShow && petWindow && !petWindow.isDestroyed()) {
    petWindow.setAlwaysOnTop(true, "screen-saver");
    petWindow.showInactive();
  }

  startSimulationLoop();
  broadcastPetRenderState();
  broadcastControlStatus();

  return { spawned: true, ...getControlStatusPayload() };
}

function removePet() {
  if (!petActive || petStatus === PetLifecycleStatus.LEAVING) {
    return { removing: false, ...getControlStatusPayload() };
  }

  isDragging = false;
  petStatus = PetLifecycleStatus.LEAVING;
  movement.startExit(64);
  stateMachine.transition(PetState.EXITING, "user-remove");
  broadcastControlStatus();
  broadcastPetRenderState();

  return { removing: true, ...getControlStatusPayload() };
}

async function initCoreEngine() {
  const core = await import("../packages/pet-core/src/index.js");
  PetState = core.PetState;
  PetLifecycleStatus = core.PetLifecycleStatus;
  petStatus = PetLifecycleStatus.AWAY;

  stateMachine = new core.PetStateMachine(PetState.IDLE);
  movement = new core.MovementEngine({
    walkSpeed: 84,
    exitSpeed: 170,
    jumpDuration: 0.62,
    jumpHeight: 28,
    idlePauseMin: 1.3,
    idlePauseMax: 3.6,
  });

  stateMachine.onChange(() => {
    broadcastControlStatus();
    broadcastPetRenderState();
  });
}

// Secure IPC Handlers
ipcMain.handle("pet:get-status", () => getControlStatusPayload());
ipcMain.handle("pet:add", () => spawnPet());
ipcMain.handle("pet:remove", () => removePet());
ipcMain.handle("pet:get-render-state", () => getPetRenderPayload());

ipcMain.on("pet:click", () => {
  if (!petActive || petStatus !== PetLifecycleStatus.PLAYING) return;
  pendingSparkle = true;
  if (stateMachine.state === PetState.SLEEPING) {
    movement.triggerTimedReaction(1.8);
    stateMachine.transition(PetState.HAPPY, "wake-pet");
  } else if (stateMachine.state !== PetState.JUMPING) {
    movement.triggerTimedReaction(1.8);
    if (!stateMachine.transition(PetState.HAPPY, "user-pet")) {
      movement.triggerJump();
      stateMachine.transition(PetState.JUMPING, "user-pet");
    }
  }
  broadcastPetRenderState();
});

ipcMain.on("pet:drag-start", (_event, { screenX, screenY }) => {
  if (!petActive || petStatus !== PetLifecycleStatus.PLAYING) return;
  isDragging = true;
  dragOffsetX = screenX - movement.x;
  dragOffsetY = screenY - petBaseY;
  if (stateMachine.state !== PetState.IDLE) {
    stateMachine.transition(PetState.IDLE, "drag-hold");
  }
});

ipcMain.on("pet:drag-move", (_event, { screenX, screenY }) => {
  if (!petActive || !isDragging) return;
  const area = getActiveWorkArea({ x: screenX, y: screenY });
  const minX = area.x + HORIZONTAL_MARGIN;
  const maxX = Math.max(minX + 20, area.x + area.width - HORIZONTAL_MARGIN);
  const minY = area.y;
  const maxY = Math.max(minY, area.y + area.height - PET_WIN_HEIGHT);

  movement.setBounds(minX, maxX);
  movement.x = clamp(screenX - dragOffsetX, minX, maxX);
  movement.targetX = movement.x;
  movement.yOffset = 0;
  petBaseY = clamp(screenY - dragOffsetY, minY, maxY);

  positionPetWindow();
});

ipcMain.on("pet:drag-end", () => {
  if (!isDragging) return;
  isDragging = false;
  movement.targetX = movement.x;
  broadcastPetRenderState();
});

async function runE2EVerification() {
  const assert = (cond, msg) => {
    if (!cond) {
      throw new Error(`E2E assertion failed: ${msg}`);
    }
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
    await sleep(300);

    // 1. Verify initial state & no fake desktop simulation
    const initUI = await controlWindow.webContents.executeJavaScript(`(() => ({
      title: document.querySelector('.app-title')?.textContent,
      status: document.querySelector('.status-text')?.textContent,
      hasFakeDesktop: !!document.querySelector('.desktop-window'),
      addDisabled: document.querySelector('.btn-primary')?.disabled,
      removeDisabled: document.querySelector('.btn-secondary')?.disabled,
    }))()`);
    assert(initUI.title === "PIXEL PET", `Unexpected title: ${initUI.title}`);
    assert(initUI.status === "Pet is away.", `Unexpected initial status: ${initUI.status}`);
    assert(!initUI.hasFakeDesktop, "Fake desktop simulation should be removed");
    assert(initUI.addDisabled === false, "ADD PET should start enabled");
    assert(initUI.removeDisabled === true, "REMOVE PET should start disabled");
    assert(!petWindow.isVisible(), "Floating pet window should start hidden");

    // 2. Click ADD PET
    await controlWindow.webContents.executeJavaScript(`document.querySelector('.btn-primary').click()`);
    await sleep(450);
    assert(petWindow.isVisible(), "Floating pet window should be visible after ADD PET");
    assert(petWindow.isAlwaysOnTop(), "Floating pet window must stay always on top");
    assert(BrowserWindow.getAllWindows().length === 2, "Expected exactly 2 windows");

    const afterAddUI = await controlWindow.webContents.executeJavaScript(`(() => ({
      status: document.querySelector('.status-text')?.textContent,
      addDisabled: document.querySelector('.btn-primary')?.disabled,
      removeDisabled: document.querySelector('.btn-secondary')?.disabled,
    }))()`);
    assert(afterAddUI.status === "Pet is playing.", `Expected playing status, got ${afterAddUI.status}`);
    assert(afterAddUI.addDisabled === true, "ADD PET should be disabled while active");
    assert(afterAddUI.removeDisabled === false, "REMOVE PET should be enabled while active");

    // Verify transparent canvas drew opaque pet pixels & transparent background
    const canvasCheck = await petWindow.webContents.executeJavaScript(`(() => {
      const c = document.getElementById('floating-pet-canvas');
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      let transparent = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 200) opaque++;
        else if (data[i] === 0) transparent++;
      }
      return { opaque, transparent, w: c.width, h: c.height };
    })()`);
    assert(canvasCheck.opaque > 50, `Expected drawn pet pixels, got ${canvasCheck.opaque}`);
    assert(canvasCheck.transparent > 1000, "Expected transparent canvas background");

    // 3. Duplicate ADD PET guard
    const dupRes = await controlWindow.webContents.executeJavaScript(`window.pixelPetAPI.addPet()`);
    assert(dupRes.spawned === false, "Duplicate addPet() must be ignored");
    assert(BrowserWindow.getAllWindows().length === 2, "No duplicate pet window allowed");

    // 4. Drag Mochi across desktop & verify position moves
    const [startX, startY] = petWindow.getPosition();
    await petWindow.webContents.executeJavaScript(`(() => {
      window.pixelPetAPI.dragStart(300, 300);
      window.pixelPetAPI.dragMove(420, 220);
      window.pixelPetAPI.dragEnd();
    })()`);
    await sleep(100);
    const [draggedX, draggedY] = petWindow.getPosition();
    assert(draggedX !== startX || draggedY !== startY, "Dragging should move floating pet window");

    // 5. Click Mochi for happy reaction
    await petWindow.webContents.executeJavaScript(`window.pixelPetAPI.petClicked()`);
    await sleep(100);
    assert(stateMachine.state === PetState.HAPPY, `Expected HAPPY after click, got ${stateMachine.state}`);

    // 6. Click REMOVE PET and verify exit while control panel remains open
    await controlWindow.webContents.executeJavaScript(`document.querySelector('.btn-secondary').click()`);
    await sleep(120);
    const leavingStatus = await controlWindow.webContents.executeJavaScript(
      `document.querySelector('.status-text')?.textContent`
    );
    assert(leavingStatus === "Pet is leaving.", `Expected leaving status, got ${leavingStatus}`);

    let exited = false;
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      if (!petActive && !petWindow.isVisible()) {
        exited = true;
        break;
      }
    }
    assert(exited, "Pet should finish walking to edge and hide window");
    assert(!controlWindow.isDestroyed() && controlWindow.isVisible(), "Control panel must remain open");

    const afterRemoveUI = await controlWindow.webContents.executeJavaScript(`(() => ({
      status: document.querySelector('.status-text')?.textContent,
      addDisabled: document.querySelector('.btn-primary')?.disabled,
      removeDisabled: document.querySelector('.btn-secondary')?.disabled,
    }))()`);
    assert(afterRemoveUI.status === "Pet is away.", `Expected away status, got ${afterRemoveUI.status}`);
    assert(afterRemoveUI.addDisabled === false, "ADD PET should re-enable after exit");
    assert(afterRemoveUI.removeDisabled === true, "REMOVE PET should disable after exit");

    // 7. Click ADD PET again and verify respawn without duplicates
    await controlWindow.webContents.executeJavaScript(`document.querySelector('.btn-primary').click()`);
    await sleep(300);
    assert(petWindow.isVisible(), "Floating pet should reappear on second ADD PET");
    assert(BrowserWindow.getAllWindows().length === 2, "Still exactly 2 windows on respawn");
    assert(consoleErrors.length === 0, `Console errors found: ${consoleErrors.join("; ")}`);

    console.log("ELECTRON_E2E_VERIFICATION_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("ELECTRON_E2E_VERIFICATION_FAILED:", err);
    app.exit(1);
  }
}

const gotLock = app.requestSingleInstanceLock();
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
    createControlWindow();
    ensurePetWindow();

    screen.on("display-metrics-changed", () => {
      syncDisplayBounds({ x: Math.round(movement.x), y: Math.round(petBaseY) }, false);
    });
    screen.on("display-removed", () => {
      syncDisplayBounds(null, false);
    });

    if (process.argv.includes("--verify-e2e")) {
      await runE2EVerification();
    }
  });

  app.on("before-quit", () => {
    stopSimulationLoop();
  });

  app.on("window-all-closed", () => {
    stopSimulationLoop();
    app.quit();
  });
}
