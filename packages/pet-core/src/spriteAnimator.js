/**
 * Sprite sheet loader & reusable frame-by-frame animation controller.
 * Extracts individual frames from horizontal sprite sheets without GIFs or timer hacks.
 */

export class SpriteSheetLoader {
  constructor() {
    this._cache = new Map();
    this._pending = new Map();
  }

  /**
   * Load a map of { key: url } sprite sheets in parallel and cache decoded images.
   * @param {Record<string, string>} assetUrls
   * @returns {Promise<Map<string, HTMLImageElement>>}
   */
  async loadAll(assetUrls) {
    const entries = Object.entries(assetUrls);
    await Promise.all(entries.map(([key, url]) => this.loadOne(key, url)));
    return this._cache;
  }

  loadOne(key, url) {
    if (this._cache.has(key)) {
      return Promise.resolve(this._cache.get(key));
    }
    if (this._pending.has(key)) {
      return this._pending.get(key);
    }

    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      if (/^https?:\/\//i.test(url)) {
        img.crossOrigin = "anonymous";
      }
      img.decoding = "async";
      img.onload = () => {
        this._cache.set(key, img);
        this._pending.delete(key);
        resolve(img);
      };
      img.onerror = () => {
        this._pending.delete(key);
        reject(new Error(`Failed to load sprite sheet "${key}" from ${url}`));
      };
      img.src = url;
    });

    this._pending.set(key, promise);
    return promise;
  }

  get(key) {
    return this._cache.get(key) || null;
  }
}

export class SpriteAnimationController {
  /**
   * @param {Record<string, { assetKey: string, frameWidth: number, frameHeight: number, frameCount: number, fps: number, loop: boolean }>} specs
   */
  constructor(specs) {
    this._specs = specs;
    this._activeKey = null;
    this._frameIndex = 0;
    this._accumulator = 0;
    this._finished = false;
  }

  get activeKey() {
    return this._activeKey;
  }

  get frameIndex() {
    return this._frameIndex;
  }

  get isFinished() {
    return this._finished;
  }

  setAnimation(key, { forceReset = false } = {}) {
    if (!this._specs[key]) {
      throw new Error(`Unknown animation key: "${key}"`);
    }
    if (this._activeKey === key && !forceReset) {
      return;
    }
    this._activeKey = key;
    this._frameIndex = 0;
    this._accumulator = 0;
    this._finished = false;
  }

  update(dt) {
    const spec = this._specs[this._activeKey];
    if (!spec || this._finished || spec.frameCount <= 1 || spec.fps <= 0) {
      return;
    }

    const frameDuration = 1 / spec.fps;
    this._accumulator += dt;

    while (this._accumulator >= frameDuration) {
      this._accumulator -= frameDuration;
      if (this._frameIndex + 1 < spec.frameCount) {
        this._frameIndex += 1;
      } else if (spec.loop) {
        this._frameIndex = 0;
      } else {
        this._frameIndex = spec.frameCount - 1;
        this._finished = true;
        this._accumulator = 0;
        break;
      }
    }
  }

  /**
   * Compute source rectangle inside the horizontal sprite sheet for the current frame.
   */
  getCurrentFrame() {
    const spec = this._specs[this._activeKey];
    if (!spec) return null;
    return {
      assetKey: spec.assetKey,
      sx: this._frameIndex * spec.frameWidth,
      sy: 0,
      sw: spec.frameWidth,
      sh: spec.frameHeight,
      frameIndex: this._frameIndex,
      frameCount: spec.frameCount,
    };
  }
}
