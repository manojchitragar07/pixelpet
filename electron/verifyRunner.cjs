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
  applyAuthenticatedBundle,
  clearUserRuntimeState,
  getAuthState,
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

    // 1. When logged out on launch, Auth screen shows and workspace + petWindow stay hidden
    await supabaseService.logout();
    clearUserRuntimeState();
    await sleep(250);

    const authScreenCheck = await controlWindow.webContents.executeJavaScript(`(() => ({
      authVisible: !document.querySelector('.auth-card')?.hidden,
      workspaceHidden: !!document.getElementById('workspace-sections')?.hidden,
    }))()`);
    assert(authScreenCheck.authVisible, "Auth screen must show when unauthenticated");
    assert(authScreenCheck.workspaceHidden, "Workspace must stay hidden when unauthenticated");
    assert(!petWindow.isVisible(), "Floating pet window must stay hidden when logged out");

    // 2. Authenticate session into Control Panel
    applyAuthenticatedBundle({
      profile: {
        id: "00000000-0000-4000-8000-000000000001",
        email: "e2e@pixelpet.local",
        full_name: "Pixel Trainer",
        avatar_url: "",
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

    const loggedInUI = await controlWindow.webContents.executeJavaScript(`(() => ({
      authHidden: !!document.querySelector('.auth-card')?.hidden,
      workspaceVisible: !document.getElementById('workspace-sections')?.hidden,
      cardCount: document.querySelectorAll('.pet-card').length,
      userName: document.querySelector('.user-bar-name')?.textContent,
    }))()`);
    assert(loggedInUI.authHidden, "Auth screen must hide after login");
    assert(loggedInUI.workspaceVisible, "Control Panel workspace must open after login");
    assert(loggedInUI.cardCount === 8, `Expected 8 pet cards, got ${loggedInUI.cardCount}`);
    assert(loggedInUI.userName === "Pixel Trainer", "User bar should show full name");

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

    // 4. Verify logout immediately stops all pets, hides overlay, and returns to Auth screen
    await controlWindow.webContents.executeJavaScript(
      `document.querySelector('.btn-sign-out').click()`
    );
    await sleep(300);

    assert(getAuthState().authenticated === false, "User must be signed out");
    assert(petManager.count === 0, "Logout must stop and clear all pet instances");
    assert(!petWindow.isVisible(), "Logout must hide floating pet overlay");
    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join("; ")}`);

    console.log("AUTH_MULTI_PET_ELECTRON_E2E_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("AUTH_MULTI_PET_ELECTRON_E2E_FAILED:", err);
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
      authVisible: !document.querySelector('.auth-card')?.hidden,
      hasLoginBtn: document.querySelector('.auth-submit')?.textContent?.trim(),
      hasForgot: !!document.querySelector('[data-go="reset"]'),
      hasRegister: !!document.querySelector('[data-go="register"]'),
    }))()`);
    assert(check.runtime === "web", `Expected web runtime, got ${check.runtime}`);
    assert(check.noHorizScroll, "Mobile 375px layout must not overflow horizontally");
    assert(check.authVisible, "Auth card should appear on mobile launch when logged out");
    assert(check.hasLoginBtn === "SIGN IN", `Expected SIGN IN button, got ${check.hasLoginBtn}`);
    assert(check.hasForgot && check.hasRegister, "Forgot Password and Create Account links must exist");
    assert(notFoundPaths.length === 0, `404 paths detected: ${notFoundPaths.join(", ")}`);
    assert(consoleErrors.length === 0, `Console errors found: ${consoleErrors.join("; ")}`);

    console.log("VERCEL_AUTH_WEB_MOBILE_E2E_PASSED");
    app.exit(0);
  } catch (err) {
    console.error("VERCEL_AUTH_WEB_MOBILE_E2E_FAILED:", err);
    app.exit(1);
  } finally {
    if (!webWin.isDestroyed()) webWin.destroy();
    server.close();
  }
}

module.exports = { runElectronE2E, runWebMobileVerification };
