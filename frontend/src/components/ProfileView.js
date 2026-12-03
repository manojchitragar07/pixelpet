/**
 * Minimal User Profile & Theme Preferences drawer/card (name + theme + pet restore).
 */
export class ProfileView {
  constructor(
    mountEl,
    {
      assetsRootUrl = "../assets",
      onClose,
      onUpdateProfile,
      onUpdatePreferences,
    }
  ) {
    this._assetsRootUrl = assetsRootUrl.replace(/\/+$/, "");
    this._onClose = onClose;
    this._onUpdateProfile = onUpdateProfile;
    this._onUpdatePreferences = onUpdatePreferences;

    this.root = document.createElement("section");
    this.root.className = "section-card profile-section";
    this.root.hidden = true;
    mountEl.appendChild(this.root);
  }

  open(userState, petCount) {
    this.root.hidden = false;
    this.render(userState, petCount);
  }

  close() {
    this.root.hidden = true;
  }

  toggle(userState, petCount) {
    if (this.root.hidden) {
      this.open(userState, petCount);
    } else {
      this.close();
    }
  }

  _setNotice(msg = "", kind = "success") {
    const el = this.root.querySelector(".profile-feedback");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.dataset.kind = kind;
    el.textContent = msg;
  }

  render(userState, petCount = 0) {
    if (this.root.hidden) return;
    const user = userState?.user || userState?.profile || {};
    const prefs = userState?.preferences || {};
    const appPrefs = prefs.application_preferences || {};
    const theme = prefs.theme || "warm-retro";
    const createdStr = user.created_at
      ? new Date(user.created_at).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "Today";
    const avatarSrc = `${this._assetsRootUrl}/character/base.png`;

    this.root.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">YOUR PROFILE</h2>
          <p class="section-sub">Update your display name, theme, and saved pet preferences.</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm btn-close-profile">CLOSE</button>
      </div>

      <div class="profile-feedback auth-feedback" hidden role="status"></div>

      <div class="profile-summary">
        <img class="profile-avatar pixel-art" src="${avatarSrc}" alt="Pixel trainer" width="56" height="56" />
        <div class="profile-stats">
          <div class="profile-stat-line"><strong>Name:</strong> ${escapeHtml(user.name || "Friend")}</div>
          <div class="profile-stat-line"><strong>Joined:</strong> ${escapeHtml(createdStr)}</div>
          <div class="profile-stat-line"><strong>Pets Owned:</strong> <span class="profile-pet-count">${petCount}</span></div>
        </div>
      </div>

      <div class="profile-grid">
        <form class="profile-subcard profile-info-form">
          <h3 class="subcard-title">DISPLAY NAME</h3>
          <label class="field-group">
            <span class="field-label">Your Name</span>
            <input class="field-input" name="name" type="text" maxlength="80" value="${escapeAttr(user.name || "")}" required />
          </label>
          <button type="submit" class="btn btn-primary btn-sm">SAVE NAME</button>
        </form>

        <form class="profile-subcard profile-prefs-form">
          <h3 class="subcard-title">PREFERENCES</h3>
          <label class="field-group">
            <span class="field-label">Theme</span>
            <select class="field-input" name="theme">
              <option value="warm-retro" ${theme === "warm-retro" ? "selected" : ""}>Warm Retro Cream</option>
              <option value="pastel-mint" ${theme === "pastel-mint" ? "selected" : ""}>Pastel Mint</option>
              <option value="cozy-lavender" ${theme === "cozy-lavender" ? "selected" : ""}>Cozy Lavender</option>
            </select>
          </label>
          <label class="checkbox-row">
            <input type="checkbox" name="restorePetsOnLogin" ${appPrefs.restorePetsOnLogin !== false ? "checked" : ""} />
            <span>Restore saved pets automatically when returning</span>
          </label>
          <button type="submit" class="btn btn-outline btn-sm">SAVE PREFERENCES</button>
        </form>
      </div>
    `;

    this.root.querySelector(".btn-close-profile").addEventListener("click", () => {
      this.close();
      this._onClose?.();
    });

    this.root.querySelector(".profile-info-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await this._onUpdateProfile?.({
        name: fd.get("name"),
      });
      this._setNotice(
        res?.ok ? "Name updated!" : res?.error || "Update failed.",
        res?.ok ? "success" : "error"
      );
    });

    this.root.querySelector(".profile-prefs-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await this._onUpdatePreferences?.({
        theme: fd.get("theme"),
        applicationPreferences: {
          restorePetsOnLogin: fd.get("restorePetsOnLogin") === "on",
        },
      });
      this._setNotice(
        res?.ok ? "Preferences saved!" : res?.error || "Failed to save preferences.",
        res?.ok ? "success" : "error"
      );
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll('"', "&quot;");
}
