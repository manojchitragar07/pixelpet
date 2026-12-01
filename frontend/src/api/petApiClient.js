import { API_BASE_URL, FALLBACK_ASSET_URLS } from "../config.js";

/**
 * REST client communicating with the separate Pixel Pet Python backend.
 * Gracefully degrades to local fallback asset URLs if backend is unreachable.
 */
export class PetApiClient {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.online = false;
  }

  async _request(path, options = {}) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        ...options,
      });
      const data = await response.json();
      this.online = response.ok;
      return { ok: response.ok, status: response.status, data };
    } catch (error) {
      this.online = false;
      return { ok: false, status: 0, error: error.message };
    } finally {
      window.clearTimeout(timer);
    }
  }

  async fetchAssetManifest() {
    const res = await this._request("/api/assets/manifest");
    if (!res.ok || !res.data?.assets) {
      return {
        fromBackend: false,
        assetUrls: { ...FALLBACK_ASSET_URLS },
      };
    }

    const assetUrls = {};
    for (const [key, spec] of Object.entries(res.data.assets)) {
      assetUrls[key] = spec.available
        ? `${this.baseUrl}${spec.path}`
        : FALLBACK_ASSET_URLS[key];
    }
    return {
      fromBackend: true,
      manifest: res.data,
      assetUrls,
    };
  }

  async spawnPet() {
    return this._request("/api/pet/spawn", { method: "POST" });
  }

  async beginRemove() {
    return this._request("/api/pet/remove", { method: "POST" });
  }

  async completeExit() {
    return this._request("/api/pet/exit-complete", { method: "POST" });
  }

  async syncState(partial) {
    return this._request("/api/pet/state", {
      method: "PATCH",
      body: JSON.stringify(partial),
    });
  }
}
