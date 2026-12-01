# PIXEL PET — Cross-Platform Desktop & Mobile Companion

> *"A little companion for your screen."*

Pixel Pet works across **macOS, Windows, and Linux desktops** (as a transparent floating Electron companion) as well as **mobile screens (iOS, Android) and desktop web browsers** (deployable directly to Vercel).

## Modes

### 1. Desktop App (macOS, Windows, Linux via Electron)
Spawns two independent windows:
- **Control Panel**: `PIXEL PET` title, status indicator, `ADD PET` and `REMOVE PET`.
- **Floating Pet**: Transparent, frameless, always-on-top window moving directly across your OS desktop.

```bash
npm install
npm start
```

### 2. Web & Mobile Screens (iOS, Android, Desktop Browsers, Vercel)
When opened in any browser (including phones and tablets), Mochi spawns directly on a transparent full-viewport overlay with touch-drag, tap-for-happy reactions, safe-area support, and responsive sizing.

Build the static web bundle into `dist/`:

```bash
npm run build
```

Configured for **Vercel** via [`vercel.json`](vercel.json) (`framework: null`, `installCommand: "npm install --ignore-scripts"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`).

## Tests

```bash
npm test
npm start -- --verify-e2e
```
