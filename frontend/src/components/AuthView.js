/**
 * Cute pixel-art Authentication experience (Sign In, Create Account, Forgot Password).
 */
export class AuthView {
  constructor(
    mountEl,
    { assetsRootUrl = "../assets", onLogin, onRegister, onResetPassword }
  ) {
    this._assetsRootUrl = assetsRootUrl.replace(/\/+$/, "");
    this._onLogin = onLogin;
    this._onRegister = onRegister;
    this._onResetPassword = onResetPassword;
    this._mode = "login"; // "login" | "register" | "reset"
    this._busy = false;

    this.root = document.createElement("section");
    this.root.className = "section-card auth-card";

    this._render();
    mountEl.appendChild(this.root);
  }

  setMode(mode) {
    this._mode = mode;
    this._render();
  }

  _setFeedback(message = "", kind = "error") {
    const box = this.root.querySelector(".auth-feedback");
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
    for (const btn of this.root.querySelectorAll("button")) {
      btn.disabled = flag;
    }
  }

  _render() {
    const a = this._assetsRootUrl;
    const isLogin = this._mode === "login";
    const isReg = this._mode === "register";
    const isReset = this._mode === "reset";

    const headingText = isLogin
      ? "WELCOME BACK!"
      : isReg
      ? "CREATE ACCOUNT"
      : "RESET PASSWORD";
    const subText = isLogin
      ? "Sign in to load your saved pets and desktop preferences."
      : isReg
      ? "Join Pixel Pet and build your personal desktop companion family."
      : "Enter your email and we will send you a password reset link.";

    this.root.innerHTML = `
      <div class="auth-mascot-strip" aria-hidden="true">
        <img class="auth-mascot pixel-art" src="${a}/character/base.png" alt="" width="44" height="44" />
        <img class="auth-mascot pixel-art" src="${a}/pets/coco/base.png" alt="" width="44" height="44" />
        <img class="auth-mascot pixel-art" src="${a}/pets/piko/base.png" alt="" width="44" height="44" />
      </div>
      <div class="auth-heading-wrap">
        <h2 class="auth-title">${headingText}</h2>
        <p class="auth-sub">${subText}</p>
      </div>
      <div class="auth-feedback" hidden role="alert"></div>
      <form class="auth-form" novalidate>
        ${
          isReg
            ? `
          <label class="field-group">
            <span class="field-label">Full Name</span>
            <input class="field-input" name="fullName" type="text" autocomplete="name" placeholder="Mochi Lover" required />
          </label>
        `
            : ""
        }
        <label class="field-group">
          <span class="field-label">Email Address</span>
          <input class="field-input" name="email" type="email" autocomplete="email" placeholder="you@example.com" required />
        </label>
        ${
          !isReset
            ? `
          <label class="field-group">
            <span class="field-label">Password</span>
            <input class="field-input" name="password" type="password" autocomplete="${
              isReg ? "new-password" : "current-password"
            }" placeholder="At least 8 characters" required />
          </label>
        `
            : ""
        }
        ${
          isReg
            ? `
          <label class="field-group">
            <span class="field-label">Confirm Password</span>
            <input class="field-input" name="confirmPassword" type="password" autocomplete="new-password" placeholder="Repeat password" required />
          </label>
          <p class="field-hint">Use 8+ characters with letters and at least one number or symbol.</p>
        `
            : ""
        }
        <button type="submit" class="btn btn-primary auth-submit">
          ${isLogin ? "SIGN IN" : isReg ? "CREATE ACCOUNT" : "SEND RESET LINK"}
        </button>
      </form>
      <div class="auth-links">
        ${
          isLogin
            ? `
          <button type="button" class="link-btn" data-go="reset">Forgot Password?</button>
          <button type="button" class="link-btn link-strong" data-go="register">Create Account</button>
        `
            : `
          <button type="button" class="link-btn link-strong" data-go="login">Back to Sign In</button>
        `
        }
      </div>
    `;

    const form = this.root.querySelector(".auth-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (this._busy) return;

      const fd = new FormData(form);
      const email = String(fd.get("email") || "").trim();
      const password = String(fd.get("password") || "");
      const fullName = String(fd.get("fullName") || "").trim();
      const confirmPassword = String(fd.get("confirmPassword") || "");

      this._setFeedback("");
      this._setBusy(true);
      try {
        let res;
        if (isLogin) {
          res = await this._onLogin?.({ email, password });
        } else if (isReg) {
          res = await this._onRegister?.({
            fullName,
            email,
            password,
            confirmPassword,
          });
        } else {
          res = await this._onResetPassword?.(email);
        }

        if (res && !res.ok) {
          this._setFeedback(res.error || "Something went wrong.", "error");
        } else if (res?.message) {
          this._setFeedback(res.message, "success");
          if (isReg && res.needsEmailVerification) {
            form.reset();
          }
        }
      } catch (err) {
        this._setFeedback(err?.message || "Unexpected error.", "error");
      } finally {
        this._setBusy(false);
      }
    });

    for (const btn of this.root.querySelectorAll("[data-go]")) {
      btn.addEventListener("click", () => {
        this.setMode(btn.dataset.go);
      });
    }
  }

  show() {
    this.root.hidden = false;
  }

  hide() {
    this.root.hidden = true;
  }
}
