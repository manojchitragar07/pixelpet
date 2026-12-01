import { SpriteSheetLoader } from "./spriteAnimator.js";
import { SPECIES_CATALOG, resolveSpeciesClipUrls } from "./speciesRegistry.js";

/**
 * Renders multiple independent Pixel Pet instances onto a single transparent
 * 2D canvas with crisp nearest-neighbor pixel scaling and particle sparkles.
 */
export class DesktopPetRenderer {
  constructor(canvas, { spriteScale = 3, assetsRootUrl = "../assets" } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.spriteScale = spriteScale;
    this.assetsRootUrl = assetsRootUrl;
    this.loader = new SpriteSheetLoader();

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._sparkles = [];
    this._loadedSpecies = new Set();
    this._loadingPromises = new Map();
  }

  resize(width, height) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  async preloadAllSpecies() {
    await Promise.all(SPECIES_CATALOG.map((sp) => this.ensureSpeciesLoaded(sp)));
  }

  async ensureSpeciesLoaded(species) {
    if (this._loadedSpecies.has(species.id)) return;
    if (this._loadingPromises.has(species.id)) {
      return this._loadingPromises.get(species.id);
    }
    const urls = resolveSpeciesClipUrls(species, this.assetsRootUrl);
    const keyed = {};
    for (const [clipKey, url] of Object.entries(urls)) {
      keyed[`${species.id}:${clipKey}`] = url;
    }
    const p = this.loader
      .loadAll(keyed)
      .then(() => {
        this._loadedSpecies.add(species.id);
      })
      .finally(() => {
        this._loadingPromises.delete(species.id);
      });
    this._loadingPromises.set(species.id, p);
    return p;
  }

  spawnSparkles(x, y, color = "#ffd166", count = 8) {
    const palette = [color, "#ffd166", "#ff9ebb", "#ffffff"];
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 26 + Math.random() * 38;
      this._sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.2,
        size: Math.random() > 0.5 ? 4 : 3,
        color: palette[i % palette.length],
      });
    }
  }

  updateEffects(dt) {
    for (let i = this._sparkles.length - 1; i >= 0; i -= 1) {
      const p = this._sparkles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 80 * dt;
      if (p.life >= p.maxLife) {
        this._sparkles.splice(i, 1);
      }
    }
  }

  hitTest(renderStates, localX, localY) {
    const spriteSize = 32 * this.spriteScale;
    const halfW = spriteSize / 2;
    // Iterate reverse (front-most / bottom-most pet first)
    for (let i = renderStates.length - 1; i >= 0; i -= 1) {
      const pet = renderStates[i];
      if (pet.opacity <= 0.1) continue;
      const top = pet.y + pet.yOffset - spriteSize;
      const bottom = pet.y + pet.yOffset;
      if (
        localX >= pet.x - halfW &&
        localX <= pet.x + halfW &&
        localY >= top &&
        localY <= bottom
      ) {
        return pet;
      }
    }
    return null;
  }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  render(renderStates) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.imageSmoothingEnabled = false;

    const spriteSize = 32 * this.spriteScale;

    for (const pet of renderStates) {
      const frame = pet.frame;
      const image = frame ? this.loader.get(frame.assetKey) : null;
      if (!image || !frame || pet.opacity <= 0) continue;

      const drawW = spriteSize * pet.scale;
      const drawH = spriteSize * pet.scale;
      const centerX = Math.round(pet.x);
      const footY = Math.round(pet.y + pet.yOffset);
      const heightRatio = Math.max(0.45, 1 + pet.yOffset / 60);

      // Soft ground shadow
      ctx.save();
      ctx.globalAlpha = 0.16 * pet.opacity * heightRatio;
      ctx.fillStyle = "#2d232e";
      ctx.beginPath();
      ctx.ellipse(
        centerX,
        Math.round(pet.y) - 4,
        Math.round((42 * pet.scale * heightRatio) / 2),
        Math.round((8 * pet.scale * heightRatio) / 2),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();

      // Pixel-crisp sprite
      ctx.save();
      ctx.globalAlpha = pet.paused ? pet.opacity * 0.78 : pet.opacity;
      ctx.translate(centerX, footY);
      ctx.scale(pet.facing, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        image,
        frame.sx,
        frame.sy,
        frame.sw,
        frame.sh,
        Math.round(-drawW / 2),
        Math.round(-drawH),
        Math.round(drawW),
        Math.round(drawH)
      );
      ctx.restore();

      // Tiny crisp pause badge when paused individually
      if (pet.paused) {
        ctx.save();
        ctx.fillStyle = "rgba(45, 35, 46, 0.8)";
        ctx.fillRect(centerX - 8, footY - drawH - 12, 5, 10);
        ctx.fillRect(centerX + 3, footY - drawH - 12, 5, 10);
        ctx.restore();
      }
    }

    for (const p of this._sparkles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }
  }
}
