const { createClient } = require("@supabase/supabase-js");
const { getSupabaseConfig } = require("./env.cjs");
const { SessionStore } = require("./sessionStore.cjs");
const {
  validateEmail,
  validateFullName,
  validatePasswordStrength,
  validateRegistration,
} = require("./validators.cjs");

function friendlyAuthError(err) {
  const msg = String(err?.message || err || "Authentication error.");
  const lower = msg.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Invalid email address or password.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please verify your email address before signing in.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "An account with this email already exists.";
  }
  if (lower.includes("rate limit")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return msg;
}

function isMissingSchemaError(err) {
  const code = String(err?.code || "");
  const msg = String(err?.message || "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("Could not find the table") ||
    msg.includes("does not exist")
  );
}

class SupabaseService {
  constructor({ sessionStore = new SessionStore() } = {}) {
    this.config = getSupabaseConfig();
    this.sessionStore = sessionStore;
    this.session = null;
    this.user = null;
    this.schemaReady = true;

    this._authClient = null;
    this._adminClient = null;

    if (this.config.configured) {
      this._authClient = createClient(this.config.url, this.config.publishableKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      if (this.config.secretKey) {
        this._adminClient = createClient(this.config.url, this.config.secretKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        });
      }
    }
  }

  _requireConfigured() {
    if (!this.config.configured || !this._authClient) {
      return {
        ok: false,
        error: `Missing Supabase configuration: ${this.config.missing.join(", ")}`,
      };
    }
    return { ok: true };
  }

  _getUserDbClient() {
    if (!this._authClient || !this.session?.access_token) return null;
    return createClient(this.config.url, this.config.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${this.session.access_token}`,
        },
      },
    });
  }

  _setActiveSession(session, user) {
    this.session = session;
    this.user = user || session?.user || null;
    if (session) {
      this.sessionStore.save(session);
    }
  }

  clearMemoryAndSession() {
    this.session = null;
    this.user = null;
    this.sessionStore.clear();
  }

  async ensureAuthenticatedSession() {
    if (!this.session?.access_token || !this._authClient) {
      return { ok: false, error: "Please sign in to continue." };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.session.expires_at && this.session.expires_at - nowSec < 60 && this.session.refresh_token) {
      const { data, error } = await this._authClient.auth.refreshSession({
        refresh_token: this.session.refresh_token,
      });
      if (error || !data?.session) {
        this.clearMemoryAndSession();
        return { ok: false, error: "Your session has expired. Please sign in again." };
      }
      this._setActiveSession(data.session, data.user);
    }
    return { ok: true };
  }

  async restoreSession() {
    const cfg = this._requireConfigured();
    if (!cfg.ok) return { authenticated: false, ...cfg };

    const saved = this.sessionStore.load();
    if (!saved?.access_token || !saved?.refresh_token) {
      return { ok: true, authenticated: false };
    }

    const { data, error } = await this._authClient.auth.setSession({
      access_token: saved.access_token,
      refresh_token: saved.refresh_token,
    });

    if (error || !data?.session || !data?.user) {
      this.clearMemoryAndSession();
      return { ok: true, authenticated: false };
    }

    this._setActiveSession(data.session, data.user);
    return this.loadUserBundle();
  }

  async register({ fullName, email, password, confirmPassword }) {
    const cfg = this._requireConfigured();
    if (!cfg.ok) return cfg;

    const valid = validateRegistration({ fullName, email, password, confirmPassword });
    if (!valid.ok) return valid;

    const { data, error } = await this._authClient.auth.signUp({
      email: valid.value.email,
      password: valid.value.password,
      options: {
        data: {
          full_name: valid.value.fullName,
        },
      },
    });

    if (error) {
      return { ok: false, error: friendlyAuthError(error) };
    }

    // Supabase returns empty identities array when email already exists and confirmation is enabled
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { ok: false, error: "An account with this email already exists." };
    }

    if (!data?.session) {
      return {
        ok: true,
        authenticated: false,
        needsEmailVerification: true,
        message:
          "Account created! We sent a verification link to your email. Please verify it, then sign in.",
      };
    }

    this._setActiveSession(data.session, data.user);
    await this._ensureProfileAndPrefs(valid.value.fullName);
    return this.loadUserBundle();
  }

  async login({ email, password }) {
    const cfg = this._requireConfigured();
    if (!cfg.ok) return cfg;

    const emailRes = validateEmail(email);
    if (!emailRes.ok) return emailRes;
    if (!password) return { ok: false, error: "Password is required." };

    const { data, error } = await this._authClient.auth.signInWithPassword({
      email: emailRes.value,
      password: String(password),
    });

    if (error || !data?.session || !data?.user) {
      return { ok: false, error: friendlyAuthError(error) };
    }

    this._setActiveSession(data.session, data.user);
    await this._ensureProfileAndPrefs(data.user.user_metadata?.full_name || "");
    return this.loadUserBundle();
  }

  async requestPasswordReset(email) {
    const cfg = this._requireConfigured();
    if (!cfg.ok) return cfg;

    const emailRes = validateEmail(email);
    if (!emailRes.ok) return emailRes;

    const { error } = await this._authClient.auth.resetPasswordForEmail(emailRes.value);
    if (error) {
      return { ok: false, error: friendlyAuthError(error) };
    }
    return {
      ok: true,
      message: "Password reset email sent! Check your inbox for reset instructions.",
    };
  }

  async logout() {
    try {
      if (this._authClient && this.session?.access_token && this.session?.refresh_token) {
        await this._authClient.auth.setSession({
          access_token: this.session.access_token,
          refresh_token: this.session.refresh_token,
        });
        await this._authClient.auth.signOut().catch(() => {});
      }
    } finally {
      this.clearMemoryAndSession();
    }
    return { ok: true, authenticated: false };
  }

  async _ensureProfileAndPrefs(fallbackName = "") {
    const db = this._getUserDbClient();
    if (!db || !this.user) return;

    const { data: existingProfile, error: profErr } = await db
      .from("profiles")
      .select("id")
      .eq("id", this.user.id)
      .maybeSingle();

    if (profErr) {
      if (isMissingSchemaError(profErr)) {
        this.schemaReady = false;
      }
      return;
    }

    this.schemaReady = true;
    if (!existingProfile) {
      await db.from("profiles").insert({
        id: this.user.id,
        full_name: fallbackName || this.user.user_metadata?.full_name || "",
        email: this.user.email || "",
        avatar_url: this.user.user_metadata?.avatar_url || "",
      });
    }

    const { data: existingPrefs } = await db
      .from("user_preferences")
      .select("id")
      .eq("user_id", this.user.id)
      .maybeSingle();

    if (!existingPrefs) {
      await db.from("user_preferences").insert({
        user_id: this.user.id,
        theme: "warm-retro",
        application_preferences: { restorePetsOnLogin: true, autoWalk: true },
      });
    }
  }

  async loadUserBundle() {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return { authenticated: false, ...authCheck };

    const db = this._getUserDbClient();
    const fallbackUser = {
      id: this.user.id,
      email: this.user.email,
      full_name: this.user.user_metadata?.full_name || "",
      avatar_url: this.user.user_metadata?.avatar_url || "",
      created_at: this.user.created_at,
    };

    const { data: profile, error: profErr } = await db
      .from("profiles")
      .select("*")
      .eq("id", this.user.id)
      .maybeSingle();

    if (profErr && isMissingSchemaError(profErr)) {
      this.schemaReady = false;
      return {
        ok: true,
        authenticated: true,
        schemaMissing: true,
        schemaMessage:
          "Database tables are not migrated yet. Run supabase/migrations/001_initial_schema.sql in Supabase SQL Editor.",
        profile: fallbackUser,
        preferences: { theme: "warm-retro", application_preferences: {} },
        pets: [],
      };
    }

    this.schemaReady = true;
    const { data: prefs } = await db
      .from("user_preferences")
      .select("*")
      .eq("user_id", this.user.id)
      .maybeSingle();

    const { data: pets } = await db
      .from("pets")
      .select("*, pet_settings(*)")
      .eq("user_id", this.user.id)
      .order("created_at", { ascending: true });

    const normalizedPets = (pets || []).map((row) => {
      const settingsRow = Array.isArray(row.pet_settings)
        ? row.pet_settings[0]
        : row.pet_settings;
      return {
        id: row.id,
        user_id: row.user_id,
        pet_name: row.pet_name,
        species: row.species,
        personality: row.personality || {},
        created_at: row.created_at,
        settings: settingsRow || {
          movement_speed: 1.0,
          animation_preferences: {},
          activity_preferences: {},
          sound_enabled: false,
        },
      };
    });

    return {
      ok: true,
      authenticated: true,
      schemaMissing: false,
      profile: profile || fallbackUser,
      preferences: prefs || {
        theme: "warm-retro",
        application_preferences: { restorePetsOnLogin: true, autoWalk: true },
      },
      pets: normalizedPets,
    };
  }

  async updateProfile({ fullName, avatarUrl }) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;

    const nameRes = validateFullName(fullName);
    if (!nameRes.ok) return nameRes;

    const cleanAvatar = String(avatarUrl || "").trim();
    if (cleanAvatar && !/^https?:\/\//i.test(cleanAvatar) && !cleanAvatar.startsWith("data:image/")) {
      return { ok: false, error: "Avatar URL must start with http://, https://, or be empty." };
    }

    await this._authClient.auth.setSession({
      access_token: this.session.access_token,
      refresh_token: this.session.refresh_token,
    });
    const { data: userData, error: authUpdateErr } = await this._authClient.auth.updateUser({
      data: { full_name: nameRes.value, avatar_url: cleanAvatar },
    });
    if (authUpdateErr) {
      return { ok: false, error: friendlyAuthError(authUpdateErr) };
    }
    if (userData?.user) {
      this.user = userData.user;
    }

    const db = this._getUserDbClient();

    if (!this.schemaReady) {
      return {
        ok: true,
        profile: {
          id: this.user.id,
          email: this.user.email,
          full_name: nameRes.value,
          avatar_url: cleanAvatar,
          created_at: this.user.created_at,
        },
      };
    }

    const { data, error } = await db
      .from("profiles")
      .update({ full_name: nameRes.value, avatar_url: cleanAvatar })
      .eq("id", this.user.id)
      .select("*")
      .single();

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, profile: data };
  }

  async changePassword({ newPassword, confirmPassword }) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;

    const passRes = validatePasswordStrength(newPassword);
    if (!passRes.ok) return passRes;
    if (newPassword !== confirmPassword) {
      return { ok: false, error: "Passwords do not match." };
    }

    await this._authClient.auth.setSession({
      access_token: this.session.access_token,
      refresh_token: this.session.refresh_token,
    });
    const { error } = await this._authClient.auth.updateUser({
      password: passRes.value,
    });
    if (error) {
      return { ok: false, error: friendlyAuthError(error) };
    }
    return { ok: true, message: "Password updated successfully." };
  }

  async updateUserPreferences({ theme, applicationPreferences }) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;
    if (!this.schemaReady) return { ok: true };

    const db = this._getUserDbClient();
    const { data, error } = await db
      .from("user_preferences")
      .upsert(
        {
          user_id: this.user.id,
          theme: theme || "warm-retro",
          application_preferences: applicationPreferences || {},
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, preferences: data };
  }

  async savePet({ petName, species, personality }) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;
    if (!this.schemaReady) return { ok: false, skipped: true };

    const db = this._getUserDbClient();
    const { data: petRow, error } = await db
      .from("pets")
      .insert({
        user_id: this.user.id,
        pet_name: petName,
        species,
        personality: personality || {},
      })
      .select("*, pet_settings(*)")
      .single();

    if (error) {
      return { ok: false, error: error.message };
    }

    const settingsRow = Array.isArray(petRow.pet_settings)
      ? petRow.pet_settings[0]
      : petRow.pet_settings;

    return {
      ok: true,
      pet: {
        ...petRow,
        settings: settingsRow || {
          movement_speed: 1.0,
          animation_preferences: {},
          activity_preferences: {},
          sound_enabled: false,
        },
      },
    };
  }

  async updatePetSettings(petId, settings) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;
    if (!this.schemaReady) return { ok: true };

    const speed = Math.max(0.4, Math.min(2.5, Number(settings.movement_speed ?? 1)));
    const db = this._getUserDbClient();
    const { data, error } = await db
      .from("pet_settings")
      .update({
        movement_speed: speed,
        sound_enabled: Boolean(settings.sound_enabled),
        animation_preferences: settings.animation_preferences || {},
        activity_preferences: settings.activity_preferences || {},
      })
      .eq("pet_id", petId)
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };
    return { ok: true, settings: data };
  }

  async deletePet(petId) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;
    if (!this.schemaReady) return { ok: true };

    const db = this._getUserDbClient();
    const { error } = await db
      .from("pets")
      .delete()
      .eq("id", petId)
      .eq("user_id", this.user.id);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  async deleteAllUserPets() {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;
    if (!this.schemaReady) return { ok: true };

    const db = this._getUserDbClient();
    const { error } = await db.from("pets").delete().eq("user_id", this.user.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  async deleteAccount({ confirmText }) {
    const authCheck = await this.ensureAuthenticatedSession();
    if (!authCheck.ok) return authCheck;

    if (String(confirmText || "").trim() !== "DELETE") {
      return { ok: false, error: 'Type "DELETE" to confirm account deletion.' };
    }
    if (!this._adminClient) {
      return {
        ok: false,
        error: "Server admin credentials are not configured for account deletion.",
      };
    }

    // Verify ownership of token via Supabase Auth before deleting
    const { data: verified, error: verifyErr } = await this._authClient.auth.getUser(
      this.session.access_token
    );
    if (verifyErr || !verified?.user || verified.user.id !== this.user.id) {
      return { ok: false, error: "Could not verify active user session." };
    }

    const { error: delErr } = await this._adminClient.auth.admin.deleteUser(this.user.id);
    if (delErr) {
      return { ok: false, error: delErr.message };
    }

    this.clearMemoryAndSession();
    return { ok: true, authenticated: false, deleted: true };
  }
}

module.exports = { SupabaseService };
