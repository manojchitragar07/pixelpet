import { PUBLIC_SUPABASE_CONFIG } from "./config.js";

const SESSION_STORAGE_KEY = "pixel_pet_web_session_v1";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validatePassword(pw) {
  const raw = String(pw || "");
  if (raw.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Za-z]/.test(raw) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(raw)) {
    return "Password must include letters and at least one number or symbol.";
  }
  return null;
}

function friendlyError(msg) {
  const s = String(msg || "Authentication failed.");
  const lower = s.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Invalid email address or password.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please verify your email address before signing in.";
  }
  if (lower.includes("already registered")) {
    return "An account with this email already exists.";
  }
  return s;
}

/**
 * Browser-safe Supabase Auth & PostgREST RLS client for Web & Mobile mode.
 * Uses ONLY the public publishable key + user JWT access token.
 */
export class WebSupabaseClient {
  constructor() {
    this.url = PUBLIC_SUPABASE_CONFIG.url.replace(/\/+$/, "");
    this.apikey = PUBLIC_SUPABASE_CONFIG.publishableKey;
    this.session = null;
    this.user = null;
    this.schemaReady = true;
  }

  _saveSession(session) {
    this.session = session;
    this.user = session?.user || null;
    try {
      if (session) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  _loadStoredSession() {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async _fetchJson(endpoint, { method = "GET", body = null, token = null, prefer = null } = {}) {
    const headers = {
      apikey: this.apikey,
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (prefer) headers.Prefer = prefer;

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

  async restoreSession() {
    const saved = this._loadStoredSession();
    if (!saved?.access_token) {
      return { ok: true, authenticated: false };
    }
    const me = await this._fetchJson("/auth/v1/user", { token: saved.access_token });
    if (me.ok && me.data?.id) {
      this._saveSession({ ...saved, user: me.data });
      return this.loadUserBundle();
    }
    if (saved.refresh_token) {
      const ref = await this._fetchJson("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: { refresh_token: saved.refresh_token },
      });
      if (ref.ok && ref.data?.access_token) {
        this._saveSession(ref.data);
        return this.loadUserBundle();
      }
    }
    this._saveSession(null);
    return { ok: true, authenticated: false };
  }

  async register({ fullName, email, password, confirmPassword }) {
    const name = String(fullName || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (name.length < 2) return { ok: false, error: "Full name must be at least 2 characters." };
    if (!EMAIL_RE.test(cleanEmail)) return { ok: false, error: "Please enter a valid email address." };
    const pwErr = validatePassword(password);
    if (pwErr) return { ok: false, error: pwErr };
    if (password !== confirmPassword) return { ok: false, error: "Passwords do not match." };

    const res = await this._fetchJson("/auth/v1/signup", {
      method: "POST",
      body: { email: cleanEmail, password, data: { full_name: name } },
    });
    if (!res.ok) {
      return { ok: false, error: friendlyError(res.data?.msg || res.data?.error_description || res.data?.message) };
    }
    if (res.data?.user && Array.isArray(res.data.user.identities) && res.data.user.identities.length === 0) {
      return { ok: false, error: "An account with this email already exists." };
    }
    if (!res.data?.access_token) {
      return {
        ok: true,
        authenticated: false,
        needsEmailVerification: true,
        message: "Account created! Please verify your email address, then sign in.",
      };
    }
    this._saveSession(res.data);
    return this.loadUserBundle();
  }

  async login({ email, password }) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) return { ok: false, error: "Please enter a valid email address." };
    if (!password) return { ok: false, error: "Password is required." };

    const res = await this._fetchJson("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email: cleanEmail, password },
    });
    if (!res.ok || !res.data?.access_token) {
      return { ok: false, error: friendlyError(res.data?.error_description || res.data?.msg || res.data?.message) };
    }
    this._saveSession(res.data);
    return this.loadUserBundle();
  }

  async resetPassword(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) return { ok: false, error: "Please enter a valid email address." };
    const res = await this._fetchJson("/auth/v1/recover", {
      method: "POST",
      body: { email: cleanEmail },
    });
    if (!res.ok) {
      return { ok: false, error: friendlyError(res.data?.msg || res.data?.message) };
    }
    return { ok: true, message: "Password reset email sent! Check your inbox." };
  }

  async logout() {
    if (this.session?.access_token) {
      await this._fetchJson("/auth/v1/logout", {
        method: "POST",
        token: this.session.access_token,
      }).catch(() => {});
    }
    this._saveSession(null);
    return { ok: true, authenticated: false };
  }

  async loadUserBundle() {
    if (!this.session?.access_token || !this.user) {
      return { ok: true, authenticated: false };
    }
    const token = this.session.access_token;
    const uid = this.user.id;
    const fallbackProfile = {
      id: uid,
      email: this.user.email,
      full_name: this.user.user_metadata?.full_name || "",
      avatar_url: this.user.user_metadata?.avatar_url || "",
      created_at: this.user.created_at,
    };

    const profRes = await this._fetchJson(`/rest/v1/profiles?id=eq.${uid}&select=*`, { token });
    if (!profRes.ok) {
      this.schemaReady = false;
      return {
        ok: true,
        authenticated: true,
        schemaMissing: true,
        schemaMessage:
          "Database tables are not migrated yet. Run supabase/migrations/001_initial_schema.sql in Supabase SQL Editor.",
        profile: fallbackProfile,
        preferences: { theme: "warm-retro", application_preferences: {} },
        pets: [],
      };
    }

    this.schemaReady = true;
    const prefsRes = await this._fetchJson(`/rest/v1/user_preferences?user_id=eq.${uid}&select=*`, { token });
    const petsRes = await this._fetchJson(
      `/rest/v1/pets?user_id=eq.${uid}&select=*,pet_settings(*)&order=created_at.asc`,
      { token }
    );

    const pets = (Array.isArray(petsRes.data) ? petsRes.data : []).map((row) => ({
      ...row,
      settings: Array.isArray(row.pet_settings) ? row.pet_settings[0] : row.pet_settings,
    }));

    return {
      ok: true,
      authenticated: true,
      schemaMissing: false,
      profile: (Array.isArray(profRes.data) && profRes.data[0]) || fallbackProfile,
      preferences: (Array.isArray(prefsRes.data) && prefsRes.data[0]) || {
        theme: "warm-retro",
        application_preferences: { restorePetsOnLogin: true },
      },
      pets,
    };
  }

  async updateProfile({ fullName, avatarUrl }) {
    if (!this.session?.access_token) return { ok: false, error: "Not signed in." };
    const name = String(fullName || "").trim();
    if (name.length < 2) return { ok: false, error: "Full name must be at least 2 characters." };
    const cleanAvatar = String(avatarUrl || "").trim();

    await this._fetchJson("/auth/v1/user", {
      method: "PUT",
      token: this.session.access_token,
      body: { data: { full_name: name, avatar_url: cleanAvatar } },
    });

    if (!this.schemaReady) {
      return {
        ok: true,
        profile: { ...this.user, full_name: name, avatar_url: cleanAvatar },
      };
    }

    const res = await this._fetchJson(`/rest/v1/profiles?id=eq.${this.user.id}`, {
      method: "PATCH",
      token: this.session.access_token,
      prefer: "return=representation",
      body: { full_name: name, avatar_url: cleanAvatar },
    });
    if (!res.ok) return { ok: false, error: res.data?.message || "Update failed." };
    return { ok: true, profile: res.data?.[0] };
  }

  async changePassword({ newPassword, confirmPassword }) {
    if (!this.session?.access_token) return { ok: false, error: "Not signed in." };
    const err = validatePassword(newPassword);
    if (err) return { ok: false, error: err };
    if (newPassword !== confirmPassword) return { ok: false, error: "Passwords do not match." };

    const res = await this._fetchJson("/auth/v1/user", {
      method: "PUT",
      token: this.session.access_token,
      body: { password: newPassword },
    });
    if (!res.ok) return { ok: false, error: friendlyError(res.data?.msg || res.data?.message) };
    return { ok: true, message: "Password updated successfully." };
  }

  async updatePreferences({ theme, applicationPreferences }) {
    if (!this.session?.access_token || !this.schemaReady) return { ok: true };
    const res = await this._fetchJson(`/rest/v1/user_preferences?user_id=eq.${this.user.id}`, {
      method: "PATCH",
      token: this.session.access_token,
      prefer: "return=representation",
      body: { theme, application_preferences: applicationPreferences },
    });
    return res.ok ? { ok: true, preferences: res.data?.[0] } : { ok: false, error: res.data?.message };
  }

  async savePet({ petName, species, personality }) {
    if (!this.session?.access_token || !this.schemaReady) return { ok: false };
    const res = await this._fetchJson("/rest/v1/pets?select=*,pet_settings(*)", {
      method: "POST",
      token: this.session.access_token,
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
    if (!this.session?.access_token || !this.schemaReady) return { ok: true };
    await this._fetchJson(`/rest/v1/pet_settings?pet_id=eq.${petId}`, {
      method: "PATCH",
      token: this.session.access_token,
      body: settings,
    });
    return { ok: true };
  }

  async deletePet(petId) {
    if (!this.session?.access_token || !this.schemaReady) return { ok: true };
    await this._fetchJson(`/rest/v1/pets?id=eq.${petId}&user_id=eq.${this.user.id}`, {
      method: "DELETE",
      token: this.session.access_token,
    });
    return { ok: true };
  }

  async deleteAllUserPets() {
    if (!this.session?.access_token || !this.schemaReady) return { ok: true };
    await this._fetchJson(`/rest/v1/pets?user_id=eq.${this.user.id}`, {
      method: "DELETE",
      token: this.session.access_token,
    });
    return { ok: true };
  }
}
