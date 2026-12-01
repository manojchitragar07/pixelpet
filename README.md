# PIXEL PET — macOS Desktop Companion

> *"A little companion for your screen."*

Pixel Pet is a transparent macOS Electron desktop companion application powered by a reusable `pet-core` engine and `32×32` retro pixel-art sprite sheets.

## Architecture

```text
pet/
├── assets/                 # Original 32x32 pixel-art sprite sheets (character, animations, expressions)
├── electron/
│   ├── main.cjs            # Electron main process (2 windows, screen bounds, IPC, 60Hz pet simulation)
│   └── preload.cjs         # Secure contextBridge IPC API (contextIsolation: true, nodeIntegration: false)
├── frontend/
│   ├── index.html          # Window 1: Control Panel (PIXEL PET, status, ADD PET, REMOVE PET)
│   ├── pet.html            # Window 2: Transparent Floating Pet window
│   └── src/
│       ├── main.js         # Control Panel renderer controller
│       ├── petWindow.js    # Floating Pet canvas renderer, click & drag interactions
│       └── components/     # ControlPanel, PetPreviewBadge, StatusIndicator
├── packages/
│   └── pet-core/           # Shared state machine, sprite animator, movement engine, canvas renderer
├── scripts/
│   ├── launch_electron.cjs # Strips ELECTRON_RUN_AS_NODE and launches Electron cleanly
│   └── generate_assets.py  # Pixel-art PNG sprite sheet generator
└── backend/                # Existing Python REST API & unit tests
```

## Launch Desktop Application

```bash
npm start
```

## Interactions

- **ADD PET**: Spawns Mochi directly on your macOS desktop with a pop-in animation and autonomous walking, idle pauses, and occasional jumps. Repeated clicks safely avoid duplicate instances.
- **Click Mochi**: Triggers a happy reaction and pixel sparkles.
- **Drag Mochi**: Drag Mochi anywhere across your screen or multi-display workspace.
- **REMOVE PET**: Mochi walks to the nearest screen edge, fades out smoothly, and hides the floating window while keeping the Control Panel open (`Pet is away.`).

## Tests

```bash
npm test
npm start -- --verify-e2e
```
