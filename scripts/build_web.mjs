#!/usr/bin/env node
/**
 * Build static web & mobile distribution into `dist/` for Vercel or any static host.
 * Preserves Electron paths in `frontend/` untouched while adjusting relative depths
 * for root static serving (`dist/index.html`).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const SKIP_FRONTEND_ENTRIES = new Set([
  "server.py",
  "pet.html",
  "petWindow.js",
  "api",
]);

function copyRecursive(src, dest, transform = null, skipSet = null) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (skipSet && skipSet.has(entry)) continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry), transform, skipSet);
    }
    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (transform && (src.endsWith(".js") || src.endsWith(".html"))) {
    const content = fs.readFileSync(src, "utf8");
    fs.writeFileSync(dest, transform(content, src), "utf8");
  } else {
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Copy web/mobile frontend -> dist/ and adapt relative imports for lifted root
copyRecursive(
  path.join(ROOT, "frontend"),
  DIST,
  (content) =>
    content
      .replace(/(?:\.\.\/)+packages\//g, (match) => match.slice(3))
      .replace(/\.\.\/assets/g, "./assets"),
  SKIP_FRONTEND_ENTRIES
);

// Copy shared engine & pixel-art sprite sheets into dist/
copyRecursive(
  path.join(ROOT, "packages", "pet-core", "src"),
  path.join(DIST, "packages", "pet-core", "src")
);
copyRecursive(path.join(ROOT, "assets"), path.join(DIST, "assets"));

console.log(`Built Pixel Pet web & mobile bundle at ${DIST}`);
