const { randomUUID } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { getSupabaseConfig } = require("./env.cjs");
const { SessionStore } = require("./sessionStore.cjs");
const { validateName } = require("./validators.cjs");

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
    this.user = null;
    this.schemaReady = true;
  }

  _requireConfigured() {
    if (!this.config.configured) {
      return {
        ok: false,
        error: `Missing Supabase configuration: ${this.config.missing.join(", ")}`,
      };
    }
    return { ok: true };
  }

  _getDbClient(userId = this.user?.id) {
    if (!this.config.configured || !userId) return null;
    return createClient(this.config.url, this.config.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          "x-pixel-user-id": userId,
        },
      },
    });
  }

  _setLocalUser(user) {
    this.user = user || null;
    if (user?.id) {
      this.sessionStore.save({ id: user.id, name: user.name || "" });
    } else {
      this.sessionStore.clear();
    }
  }

  clearLocalUser() {
    this._setLocalUser(null);
  }

  async restoreUser() {
    const cfg = this._requireConfigured();
    if (!cfg.ok) return { entered: false, ...cfg };

    const saved = this.sessionStore.load();
    if (!saved?.id) {
      this.clearLocalUser();
      return { ok: true, entered: false };
    }

    this.user = { id: saved.id, name: saved.name || "" };
    const db = this._getDbClient(saved.id);
    const { data, error } = await db
      .from("users")
      .select("*")
      .eq("id", saved.id)
      .maybeSingle();

    if (error) {
      if (isMissingSchemaError(error)) {
        this.schemaReady = false;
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

    if (!data) {
      this.clearLocalUser();
      return { ok: true, entered: false };
    }

    this._setLocalUser(data);
    return this.loadUserBundle();
  }

  async enterWorld({ name }) {
    const cfg = this._requireConfigured();
    if (!cfg.ok) return cfg;

    const valid = validateName(name);
    if (!valid.ok) return valid;

    const newId = randomUUID();
    const db = this._getDbClient(newId);
    const { data, error } = await db
      .from("users")
      .insert({ id: newId, name: valid.value })
      .select("*")
      .single();

    if (error) {
      if (isMissingSchemaError(error)) {
        this.schemaReady = false;
        const localUser = {
          id: newId,
          name: valid.value,
          created_at: new Date().toISOString(),
        };
        this._setLocalUser(localUser);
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
      return { ok: false, error: error.message || "Could not save your name." };
    }

    this._setLocalUser(data);
    return this.loadUserBundle();
  }

  async switchUser() {
    this.clearLocalUser();
    return { ok: true, entered: false };
  }

  async loadUserBundle() {
    if (!this.user?.id) {
      return { ok: true, entered: false };
    }
    const db = this._getDbClient(this.user.id);
    if (!db) return { ok: false, entered: false, error: "Supabase not configured." };

    const fallbackUser = {
      id: this.user.id,
      name: this.user.name || "Friend",
      created_at: this.user.created_at || new Date().toISOString(),
    };

    const { data: userRow, error: userErr } = await db
      .from("users")
      .select("*")
      .eq("id", this.user.id)
      .maybeSingle();

    if (userErr && isMissingSchemaError(userErr)) {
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

    if (userErr) {
      return { ok: false, entered: false, error: userErr.message };
    }

    if (!userRow) {
      this.clearLocalUser();
      return { ok: true, entered: false };
    }

    this.schemaReady = true;
    this._setLocalUser(userRow);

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
      entered: true,
      schemaMissing: false,
      user: userRow,
      preferences: prefs || {
        theme: "warm-retro",
        application_preferences: { restorePetsOnLogin: true, autoWalk: true },
      },
      pets: normalizedPets,
    };
  }

  async updateProfile({ name }) {
    if (!this.user?.id) return { ok: false, error: "Please enter your name first." };
    const nameRes = validateName(name);
    if (!nameRes.ok) return nameRes;

    if (!this.schemaReady) {
      const updated = { ...this.user, name: nameRes.value };
      this._setLocalUser(updated);
      return { ok: true, user: updated };
    }

    const db = this._getDbClient(this.user.id);
    const { data, error } = await db
      .from("users")
      .update({ name: nameRes.value })
      .eq("id", this.user.id)
      .select("*")
      .single();

    if (error) return { ok: false, error: error.message };
    this._setLocalUser(data);
    return { ok: true, user: data };
  }

  async updateUserPreferences({ theme, applicationPreferences }) {
    if (!this.user?.id || !this.schemaReady) return { ok: true };

    const db = this._getDbClient(this.user.id);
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
    if (!this.user?.id) return { ok: false, error: "Please enter your name first." };
    if (!this.schemaReady) return { ok: false, skipped: true };

    const db = this._getDbClient(this.user.id);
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
    if (!this.user?.id || !this.schemaReady) return { ok: true };

    const speed = Math.max(0.4, Math.min(2.5, Number(settings.movement_speed ?? 1)));
    const db = this._getDbClient(this.user.id);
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
    if (!this.user?.id || !this.schemaReady) return { ok: true };

    const db = this._getDbClient(this.user.id);
    const { error } = await db
      .from("pets")
      .delete()
      .eq("id", petId)
      .eq("user_id", this.user.id);

    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  async deleteAllUserPets() {
    if (!this.user?.id || !this.schemaReady) return { ok: true };

    const db = this._getDbClient(this.user.id);
    const { error } = await db.from("pets").delete().eq("user_id", this.user.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
}

module.exports = { SupabaseService };
