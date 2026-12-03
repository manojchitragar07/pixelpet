const { BrowserWindow } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

async function runElectronE2E({
  app,
  controlWindow,
  petWindow,
  petManager,
  supabaseService,
  applyUserBundle,
  clearUserRuntimeState,
  getUserState,
}) {
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`Electron E2E assertion failed: ${msg}`);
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

    // 1. When no local user exists on launch, Welcome screen shows and workspace + petWindow stay hidden
    await supabaseService.switchUser();
    clearUserRuntimeState();
    await sleep(250);

    const welcomeCheck = await controlWindow.webContents.executeJavaScript(`(() => ({
      welcomeVisible: !document.querySelector('.welcome-card')?.hidden,
      workspaceHidden: !!document.getElementById('workspace-sections')?.hidden,
      title: document.querySelector('.auth-title')?.textContent?.trim(),
    }))()`);
    assert(welcomeCheck.welcomeVisible, "Welcome screen must show when no user has entered");
    assert(welcomeCheck.workspaceHidden, "Workspace must stay hidden before name entry");
    assert(
      welcomeCheck.title === "Welcome to Your Little Pet World!",
      `Unexpected welcome title: ${welcomeCheck.title}`
    );
    assert(!petWindow.isVisible(), "Floating pet window must stay hidden before entering world");

    // 2. Enter world as user into Control Panel
    applyUserBundle({
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        name: "Pixel Trainer",
        created_at: new Date().toISOString(),
      },
      preferences: {
        theme: "warm-retro",
        application_preferences: { restorePetsOnLogin: true },
      },
      pets: [],
      schemaMissing: false,
    });
    await sleep(300);

    const enteredUI = await controlWindow.webContents.executeJavaScript(`(() => {
      const wc = document.querySelector('.welcome-card');
      const homeBtn = document.querySelector('.btn-nav-home');
      const profBtn = document.querySelector('.btn-open-profile');
      return {
        welcomeRemoved: !wc || wc.hidden,
        workspaceVisible: !document.getElementById('workspace-sections')?.hidden,
        navVisible: !document.querySelector('.user-bar')?.hidden,
        hasHomeBtn: !!homeBtn && homeBtn.textContent.trim() === 'HOME',
        hasProfileBtn: !!profBtn && profBtn.textContent.trim() === 'PROFILE',
        cardCount: document.querySelectorAll('.pet-card').length,
        greeting: document.querySelector('.user-bar-name')?.textContent?.trim(),
      };
    })()`);
    assert(enteredUI.welcomeRemoved, "Welcome screen must be removed after entering world");
    assert(enteredUI.workspaceVisible, "Control Panel workspace must open after entering world");
    assert(enteredUI.navVisible, "Nav bar must be visible after entering world");
    assert(enteredUI.hasHomeBtn && enteredUI.hasProfileBtn, "HOME and PROFILE buttons must display in nav bar");
    assert(enteredUI.cardCount === 8, `Expected 8 pet cards, got ${enteredUI.cardCount}`);
    assert(
      enteredUI.greeting === "Hey, Pixel Trainer! Your pets missed you!",
      `Unexpected greeting: ${enteredUI.greeting}`
    );

    // 2b. Verify PROFILE and HOME navbar navigation toggle cleanly
    const navFlow = await controlWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('.btn-open-profile').click();
      const openAfterProfile = !document.querySelector('.profile-section')?.hidden;
      document.querySelector('.btn-nav-home').click();
      const closedAfterHome = !!document.querySelector('.profile-section')?.hidden;
      return { openAfterProfile, closedAfterHome };
    })()`);
    assert(navFlow.openAfterProfile && navFlow.closedAfterHome, "PROFILE and HOME nav buttons must open/close profile cleanly");

    // 3. Add multiple pets (Coco + Piko + Mochi) via Pet Collection
    await controlWindow.webContents.executeJavaScript(`(() => {
      document.querySelector('[data-species-id="coco"]').click();
      document.querySelector('[data-species-id="piko"]').click();
      document.querySelector('.btn-add-selected').click();
    })()`);
    await sleep(250);
    await controlWindow.webContents.executeJavaScript(
      `document.querySelector('[data-species-id="mochi"] .pet-card-add').click()`
    );
    await sleep(500);

    assert(petWindow.isVisible(), "Floating pet overlay should show when pets active");
    assert(petWindow.isAlwaysOnTop(), "Floating pet overlay must stay always on top");
    assert(BrowserWindow.getAllWindows().length === 2, "Must keep exactly 2 Electron windows");
    assert(petManager.count === 3, `Expected 3 active pets, got ${petManager.count}`);

    // 4. Verify switching user clears pets, hides overlay, and returns to Welcome screen
    await controlWindow.webContents.executeJavaScript(
      `document.querySelector('.btn-switch-user').click()`
    );
    await sleep(300);

    assert(getUserState().entered === false, "User state must reset when switching user");
    assert(petManager.count === 0, "Switch user must stop and clear all pet instances");
    assert(!petWindow.isVisible(), "Switch user must hide floating pet overlay");
    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join("; ")}`);

    console.log("SIMPLE_USER_MULTI_PET_ELECTRON_E2E_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("SIMPLE_USER_MULTI_PET_ELECTRON_E2E_FAILED:", err);
    app.exit(1);
  }
}

async function runWebMobileVerification({ app, projectRoot }) {
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`Web/Mobile E2E assertion failed: ${msg}`);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const distRoot = path.join(projectRoot, "dist");
  const mimeMap = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".json": "application/json",
  };
  const notFoundPaths = [];

  // Security check: ensure secret key is NEVER present in dist/
  const distFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (full.endsWith(".js") || full.endsWith(".html")) distFiles.push(full);
    }
  })(distRoot);
  for (const f of distFiles) {
    const content = fs.readFileSync(f, "utf8");
    assert(!content.includes("sb_secret_"), `Secret key leaked into ${f}`);
  }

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
    await sleep(650);

    const check = await webWin.webContents.executeJavaScript(`(() => ({
      runtime: document.documentElement.dataset.runtime,
      noHorizScroll: document.documentElement.scrollWidth <= window.innerWidth,
      welcomeVisible: !document.querySelector('.welcome-card')?.hidden,
      title: document.querySelector('.auth-title')?.textContent?.trim(),
      submitText: document.querySelector('.welcome-submit')?.textContent?.trim(),
      hasNameInput: !!document.querySelector('input[name="name"]'),
      hasEmailInput: !!document.querySelector('input[type="email"]'),
      hasPasswordInput: !!document.querySelector('input[type="password"]'),
    }))()`);
    assert(check.runtime === "web", `Expected web runtime, got ${check.runtime}`);
    assert(check.noHorizScroll, "Mobile 375px layout must not overflow horizontally");
    assert(check.welcomeVisible, "Welcome card should appear on mobile launch");
    assert(
      check.title === "Welcome to Your Little Pet World!",
      `Expected welcome title, got ${check.title}`
    );
    assert(check.submitText === "Enter World", `Expected Enter World button, got ${check.submitText}`);
    assert(check.hasNameInput, "Name input must exist");
    assert(!check.hasEmailInput && !check.hasPasswordInput, "Email and password inputs must be removed");
    assert(notFoundPaths.length === 0, `404 paths detected: ${notFoundPaths.join(", ")}`);
    assert(consoleErrors.length === 0, `Console errors found: ${consoleErrors.join("; ")}`);

    console.log("VERCEL_SIMPLE_USER_WEB_MOBILE_E2E_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("VERCEL_SIMPLE_USER_WEB_MOBILE_E2E_FAILED:", err);
    app.exit(1);
  } finally {
    if (!webWin.isDestroyed()) webWin.destroy();
    server.close();
  }
}

module.exports = { runElectronE2E, runWebMobileVerification };
