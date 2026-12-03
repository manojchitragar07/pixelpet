import { PUBLIC_SUPABASE_CONFIG } from "./config.js";

const LOCAL_USER_STORAGE_KEY = "pixel_pet_user_v1";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateUserId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function validateDisplayName(name) {
  const clean = String(name || "").trim();
  if (!clean) {
    return { ok: false, error: "Please enter your name to continue." };
  }
  if (clean.length > 80) {
    return { ok: false, error: "Name must be 80 characters or fewer." };
  }
  return { ok: true, value: clean };
}

function isMissingSchemaResponse(res) {
  const code = String(res?.data?.code || "");
  const msg = String(res?.data?.message || "");
  return (
    res?.status === 404 ||
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("Could not find the table") ||
    msg.includes("does not exist")
  );
}

/**
 * Browser-safe Supabase PostgREST client for simple name-based Pixel Pet users.
 * Uses ONLY the public publishable key + locally stored user UUID header (no Auth).
 */
export class WebUserClient {
  constructor() {
    this.url = PUBLIC_SUPABASE_CONFIG.url.replace(/\/+$/, "");
    this.apikey = PUBLIC_SUPABASE_CONFIG.publishableKey;
    this.user = null;
    this.schemaReady = true;
  }

  _saveLocalUser(user) {
    this.user = user || null;
    try {
      if (user?.id) {
        window.localStorage.setItem(
          LOCAL_USER_STORAGE_KEY,
          JSON.stringify({ id: user.id, name: user.name || "" })
        );
      } else {
        window.localStorage.removeItem(LOCAL_USER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  _loadLocalUser() {
    try {
      const raw = window.localStorage.getItem(LOCAL_USER_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.id || !UUID_RE.test(String(parsed.id))) return null;
      return { id: String(parsed.id), name: String(parsed.name || "") };
    } catch {
      return null;
    }
  }

  async _fetchJson(endpoint, { method = "GET", body = null, userId = null, prefer = null } = {}) {
    const headers = {
      apikey: this.apikey,
      Authorization: `Bearer ${this.apikey}`,
      "Content-Type": "application/json",
    };
    const activeUserId = userId || this.user?.id;
    if (activeUserId) {
      headers["x-pixel-user-id"] = activeUserId;
    }
    if (prefer) {
      headers.Prefer = prefer;
    }

    const resp = await fetch(`${this.url}${endpoint}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
    const text = await resp.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { message: text };
    }
    return { ok: resp.ok, status: resp.status, data };
  }

  async restoreUser() {
    const saved = this._loadLocalUser();
    if (!saved?.id) {
      this._saveLocalUser(null);
      return { ok: true, entered: false };
    }

    const userRes = await this._fetchJson(`/rest/v1/users?id=eq.${saved.id}&select=*`, {
      userId: saved.id,
    });

    if (!userRes.ok) {
      if (isMissingSchemaResponse(userRes)) {
        this.schemaReady = false;
        this._saveLocalUser(saved);
        return {
          ok: true,
          entered: true,
          schemaMissing: true,
          schemaMessage:
            "Database tables are not migrated yet. Run supabase/migrations/002_simple_users.sql in Supabase SQL Editor.",
          user: { id: saved.id, name: saved.name || "Friend", created_at: new Date().toISOString() },
          preferences: { theme: "warm-retro", application_preferences: { restorePetsOnLogin: true } },
          pets: [],
        };
      }
      return { ok: true, entered: false };
    }

    const found = Array.isArray(userRes.data) ? userRes.data[0] : null;
    if (!found) {
      this._saveLocalUser(null);
      return { ok: true, entered: false };
    }

    this._saveLocalUser(found);
    return this.loadUserBundle();
  }

  async enterWorld({ name }) {
    const nameRes = validateDisplayName(name);
    if (!nameRes.ok) return nameRes;

    const newId = generateUserId();
    const res = await this._fetchJson("/rest/v1/users", {
      method: "POST",
      userId: newId,
      prefer: "return=representation",
      body: { id: newId, name: nameRes.value },
    });

    if (!res.ok) {
      if (isMissingSchemaResponse(res)) {
        this.schemaReady = false;
        const localUser = {
          id: newId,
          name: nameRes.value,
          created_at: new Date().toISOString(),
        };
        this._saveLocalUser(localUser);
        return {
          ok: true,
          entered: true,
          schemaMissing: true,
          schemaMessage:
            "Database tables are not migrated yet. Run supabase/migrations/002_simple_users.sql in Supabase SQL Editor.",
          user: localUser,
          preferences: { theme: "warm-retro", application_preferences: { restorePetsOnLogin: true } },
          pets: [],
        };
      }
      return { ok: false, error: res.data?.message || "Could not save your profile." };
    }

    const savedUser = (Array.isArray(res.data) ? res.data[0] : res.data) || {
      id: newId,
      name: nameRes.value,
      created_at: new Date().toISOString(),
    };
    this._saveLocalUser(savedUser);
    return this.loadUserBundle();
  }

  async switchUser() {
    this._saveLocalUser(null);
    return { ok: true, entered: false };
  }

  async loadUserBundle() {
    if (!this.user?.id) {
      return { ok: true, entered: false };
    }
    const uid = this.user.id;
    const fallbackUser = {
      id: uid,
      name: this.user.name || "Friend",
      created_at: this.user.created_at || new Date().toISOString(),
    };

    const userRes = await this._fetchJson(`/rest/v1/users?id=eq.${uid}&select=*`);
    if (!userRes.ok) {
      if (isMissingSchemaResponse(userRes)) {
        this.schemaReady = false;
        return {
          ok: true,
          entered: true,
          schemaMissing: true,
          schemaMessage:
            "Database tables are not migrated yet. Run supabase/migrations/002_simple_users.sql in Supabase SQL Editor.",
          user: fallbackUser,
          preferences: { theme: "warm-retro", application_preferences: { restorePetsOnLogin: true } },
          pets: [],
        };
      }
      return { ok: false, error: userRes.data?.message || "Could not load your profile." };
    }

    this.schemaReady = true;
    const currentUser = (Array.isArray(userRes.data) && userRes.data[0]) || fallbackUser;
    this._saveLocalUser(currentUser);

    const prefsRes = await this._fetchJson(`/rest/v1/user_preferences?user_id=eq.${uid}&select=*`);
    const petsRes = await this._fetchJson(
      `/rest/v1/pets?user_id=eq.${uid}&select=*,pet_settings(*)&order=created_at.asc`
    );

    const pets = (Array.isArray(petsRes.data) ? petsRes.data : []).map((row) => ({
      ...row,
      settings: Array.isArray(row.pet_settings) ? row.pet_settings[0] : row.pet_settings,
    }));

    return {
      ok: true,
      entered: true,
      schemaMissing: false,
      user: currentUser,
      preferences: (Array.isArray(prefsRes.data) && prefsRes.data[0]) || {
        theme: "warm-retro",
        application_preferences: { restorePetsOnLogin: true },
      },
      pets,
    };
  }

  async updateProfile({ name }) {
    if (!this.user?.id) return { ok: false, error: "Please enter your name first." };
    const nameRes = validateDisplayName(name);
    if (!nameRes.ok) return nameRes;

    if (!this.schemaReady) {
      const updated = { ...this.user, name: nameRes.value };
      this._saveLocalUser(updated);
      return { ok: true, user: updated };
    }

    const res = await this._fetchJson(`/rest/v1/users?id=eq.${this.user.id}`, {
      method: "PATCH",
      prefer: "return=representation",
      body: { name: nameRes.value },
    });
    if (!res.ok) return { ok: false, error: res.data?.message || "Update failed." };
    const updatedUser = res.data?.[0] || { ...this.user, name: nameRes.value };
    this._saveLocalUser(updatedUser);
    return { ok: true, user: updatedUser };
  }

  async updatePreferences({ theme, applicationPreferences }) {
    if (!this.user?.id || !this.schemaReady) return { ok: true };
    const res = await this._fetchJson(`/rest/v1/user_preferences?user_id=eq.${this.user.id}`, {
      method: "PATCH",
      prefer: "return=representation",
      body: { theme, application_preferences: applicationPreferences },
    });
    if (res.ok && Array.isArray(res.data) && res.data[0]) {
      return { ok: true, preferences: res.data[0] };
    }
    const upsertRes = await this._fetchJson("/rest/v1/user_preferences", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=representation",
      body: {
        user_id: this.user.id,
        theme: theme || "warm-retro",
        application_preferences: applicationPreferences || {},
      },
    });
    return upsertRes.ok
      ? { ok: true, preferences: upsertRes.data?.[0] }
      : { ok: false, error: upsertRes.data?.message };
  }

  async savePet({ petName, species, personality }) {
    if (!this.user?.id || !this.schemaReady) return { ok: false };
    const res = await this._fetchJson("/rest/v1/pets?select=*,pet_settings(*)", {
      method: "POST",
      prefer: "return=representation",
      body: { user_id: this.user.id, pet_name: petName, species, personality },
    });
    if (!res.ok || !Array.isArray(res.data) || !res.data[0]) return { ok: false };
    const row = res.data[0];
    return {
      ok: true,
      pet: {
        ...row,
        settings: Array.isArray(row.pet_settings) ? row.pet_settings[0] : row.pet_settings,
      },
    };
  }

  async updatePetSettings(petId, settings) {
    if (!this.user?.id || !this.schemaReady) return { ok: true };
    await this._fetchJson(`/rest/v1/pet_settings?pet_id=eq.${petId}`, {
      method: "PATCH",
      body: settings,
    });
    return { ok: true };
  }

  async deletePet(petId) {
    if (!this.user?.id || !this.schemaReady) return { ok: true };
    await this._fetchJson(`/rest/v1/pets?id=eq.${petId}&user_id=eq.${this.user.id}`, {
      method: "DELETE",
    });
    return { ok: true };
  }

  async deleteAllUserPets() {
    if (!this.user?.id || !this.schemaReady) return { ok: true };
    await this._fetchJson(`/rest/v1/pets?user_id=eq.${this.user.id}`, {
      method: "DELETE",
    });
    return { ok: true };
  }
}
