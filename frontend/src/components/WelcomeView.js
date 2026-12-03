/**
 * Minimal pixel-art Welcome / Name Entry screen (no email or password auth).
 */
export class WelcomeView {
  constructor(mountEl, { assetsRootUrl = "../assets", onEnterWorld }) {
    this._mountEl = mountEl;
    this._assetsRootUrl = assetsRootUrl.replace(/\/+$/, "");
    this._onEnterWorld = onEnterWorld;
    this._busy = false;

    this.root = document.createElement("section");
    this.root.className = "section-card welcome-card";

    this._render();
    this._mountEl.appendChild(this.root);
  }

  _setFeedback(message = "", kind = "error") {
    const box = this.root.querySelector(".welcome-feedback");
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      return;
    }
    box.hidden = false;
    box.dataset.kind = kind;
    box.textContent = message;
  }

  _setBusy(flag) {
    this._busy = flag;
    const btn = this.root.querySelector(".welcome-submit");
    const input = this.root.querySelector('input[name="name"]');
    if (btn) {
      btn.disabled = flag;
      btn.textContent = flag ? "Entering..." : "Enter World";
    }
    if (input) {
      input.disabled = flag;
    }
  }

  _render() {
    const a = this._assetsRootUrl;

    this.root.innerHTML = `
      <div class="auth-mascot-strip" aria-hidden="true">
        <img class="auth-mascot pixel-art" src="${a}/character/base.png" alt="" width="44" height="44" />
        <img class="auth-mascot pixel-art" src="${a}/pets/coco/base.png" alt="" width="44" height="44" />
        <img class="auth-mascot pixel-art" src="${a}/pets/piko/base.png" alt="" width="44" height="44" />
      </div>
      <div class="auth-heading-wrap">
        <h2 class="auth-title">Welcome to Your Little Pet World!</h2>
        <p class="auth-sub">Tell us your name to meet your cozy pixel companions.</p>
      </div>
      <div class="welcome-feedback auth-feedback" hidden role="alert"></div>
      <form class="welcome-form auth-form" novalidate>
        <label class="field-group">
          <span class="field-label">Enter Your Name</span>
          <input
            class="field-input"
            name="name"
            type="text"
            autocomplete="name"
            placeholder="Enter Your Name"
            maxlength="80"
            required
          />
        </label>
        <button type="submit" class="btn btn-primary welcome-submit auth-submit">
          Enter World
        </button>
      </form>
    `;

    const form = this.root.querySelector(".welcome-form");
    const input = form.querySelector('input[name="name"]');

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (this._busy) return;

      const name = String(input?.value || "").trim();
      if (!name) {
        this._setFeedback("Please enter your name to continue.", "error");
        input?.focus();
        return;
      }

      this._setFeedback("");
      this._setBusy(true);
      try {
        const res = await this._onEnterWorld?.({ name });
        if (res && !res.ok) {
          this._setFeedback(res.error || "Could not enter world. Please try again.", "error");
        }
      } catch (err) {
        this._setFeedback(err?.message || "Unexpected error.", "error");
      } finally {
        this._setBusy(false);
      }
    });
  }

  show() {
    this.root.hidden = false;
    this._setFeedback("");
    const input = this.root.querySelector('input[name="name"]');
    if (input) input.value = "";
    if (!this.root.isConnected && this._mountEl) {
      this._mountEl.appendChild(this.root);
    }
  }

  hide() {
    this.root.hidden = true;
    if (this.root.isConnected) {
      this.root.remove();
    }
  }
}
