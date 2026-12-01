/**
 * User Profile, App Preferences, Password Update, and Account Deletion drawer/card.
 */
export class ProfileView {
  constructor(
    mountEl,
    {
      assetsRootUrl = "../assets",
      onClose,
      onUpdateProfile,
      onUpdatePreferences,
      onChangePassword,
      onDeleteAccount,
    }
  ) {
    this._assetsRootUrl = assetsRootUrl.replace(/\/+$/, "");
    this._onClose = onClose;
    this._onUpdateProfile = onUpdateProfile;
    this._onUpdatePreferences = onUpdatePreferences;
    this._onChangePassword = onChangePassword;
    this._onDeleteAccount = onDeleteAccount;

    this.root = document.createElement("section");
    this.root.className = "section-card profile-section";
    this.root.hidden = true;
    mountEl.appendChild(this.root);
  }

  open(authState, petCount) {
    this.root.hidden = false;
    this.render(authState, petCount);
  }

  close() {
    this.root.hidden = true;
  }

  toggle(authState, petCount) {
    if (this.root.hidden) {
      this.open(authState, petCount);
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

  render(authState, petCount = 0) {
    if (this.root.hidden) return;
    const profile = authState?.profile || {};
    const prefs = authState?.preferences || {};
    const appPrefs = prefs.application_preferences || {};
    const theme = prefs.theme || "warm-retro";
    const createdStr = profile.created_at
      ? new Date(profile.created_at).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "Today";
    const avatarSrc =
      profile.avatar_url || `${this._assetsRootUrl}/character/base.png`;

    this.root.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">USER PROFILE & ACCOUNT</h2>
          <p class="section-sub">Manage your account details, theme, password, and saved preferences.</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm btn-close-profile">CLOSE</button>
      </div>

      <div class="profile-feedback auth-feedback" hidden role="status"></div>

      <div class="profile-summary">
        <img class="profile-avatar pixel-art" src="${avatarSrc}" alt="Profile avatar" width="56" height="56" />
        <div class="profile-stats">
          <div class="profile-stat-line"><strong>Email:</strong> ${escapeHtml(profile.email || "")}</div>
          <div class="profile-stat-line"><strong>Joined:</strong> ${escapeHtml(createdStr)}</div>
          <div class="profile-stat-line"><strong>Pets Owned:</strong> <span class="profile-pet-count">${petCount}</span></div>
        </div>
      </div>

      <div class="profile-grid">
        <form class="profile-subcard profile-info-form">
          <h3 class="subcard-title">PROFILE DETAILS</h3>
          <label class="field-group">
            <span class="field-label">Full Name</span>
            <input class="field-input" name="fullName" type="text" value="${escapeAttr(profile.full_name || "")}" required />
          </label>
          <label class="field-group">
            <span class="field-label">Profile Picture URL (optional)</span>
            <input class="field-input" name="avatarUrl" type="url" placeholder="https://..." value="${escapeAttr(profile.avatar_url || "")}" />
          </label>
          <button type="submit" class="btn btn-primary btn-sm">SAVE PROFILE</button>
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
            <span>Restore saved pets automatically on login</span>
          </label>
          <button type="submit" class="btn btn-outline btn-sm">SAVE PREFERENCES</button>
        </form>

        <form class="profile-subcard profile-password-form">
          <h3 class="subcard-title">CHANGE PASSWORD</h3>
          <label class="field-group">
            <span class="field-label">New Password</span>
            <input class="field-input" name="newPassword" type="password" autocomplete="new-password" placeholder="8+ chars, letters & number" required />
          </label>
          <label class="field-group">
            <span class="field-label">Confirm New Password</span>
            <input class="field-input" name="confirmPassword" type="password" autocomplete="new-password" placeholder="Repeat password" required />
          </label>
          <button type="submit" class="btn btn-outline btn-sm">UPDATE PASSWORD</button>
        </form>

        <div class="profile-subcard danger-subcard">
          <h3 class="subcard-title">DELETE ACCOUNT</h3>
          <p class="danger-note">Permanently removes your account, profile, preferences, and saved pets. Type <strong>DELETE</strong> to confirm.</p>
          <input class="field-input delete-confirm-input" type="text" placeholder="Type DELETE to confirm" />
          <button type="button" class="btn btn-secondary btn-sm btn-delete-account">DELETE ACCOUNT</button>
        </div>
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
        fullName: fd.get("fullName"),
        avatarUrl: fd.get("avatarUrl"),
      });
      this._setNotice(
        res?.ok ? "Profile updated!" : res?.error || "Update failed.",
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

    this.root.querySelector(".profile-password-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await this._onChangePassword?.({
        newPassword: fd.get("newPassword"),
        confirmPassword: fd.get("confirmPassword"),
      });
      this._setNotice(
        res?.ok ? res.message || "Password updated!" : res?.error || "Password update failed.",
        res?.ok ? "success" : "error"
      );
      if (res?.ok) e.target.reset();
    });

    this.root.querySelector(".btn-delete-account").addEventListener("click", async () => {
      const confirmText = this.root.querySelector(".delete-confirm-input").value;
      const res = await this._onDeleteAccount?.({ confirmText });
      if (!res?.ok) {
        this._setNotice(res?.error || "Could not delete account.", "error");
      }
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
