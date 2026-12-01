/**
 * My Pets management section listing every active pet on the desktop with
 * live activity, personality, per-pet movement/sound settings, pause/resume,
 * individual remove, and confirmed Remove All.
 */
export class MyPetsPanel {
  constructor(
    mountEl,
    {
      assetsRootUrl = "../assets",
      onRemovePet,
      onTogglePause,
      onUpdateSettings,
      onRemoveAll,
    }
  ) {
    this._assetsRootUrl = assetsRootUrl.replace(/\/+$/, "");
    this._onRemovePet = onRemovePet;
    this._onTogglePause = onTogglePause;
    this._onUpdateSettings = onUpdateSettings;
    this._onRemoveAll = onRemoveAll;
    this._confirmingRemoveAll = false;
    this._openSettingsIds = new Set();

    this.panelEl = document.createElement("section");
    this.panelEl.className = "section-card my-pets-section";

    const header = document.createElement("div");
    header.className = "section-header";

    const titleWrap = document.createElement("div");
    const titleRow = document.createElement("div");
    titleRow.className = "my-pets-title-row";

    const heading = document.createElement("h2");
    heading.className = "section-title";
    heading.textContent = "MY PETS";

    this.countBadgeEl = document.createElement("span");
    this.countBadgeEl.className = "my-pets-count";
    this.countBadgeEl.textContent = "0 / 16";

    titleRow.append(heading, this.countBadgeEl);
    const sub = document.createElement("p");
    sub.className = "section-sub";
    sub.textContent = "Each companion acts independently and saves to your account.";
    titleWrap.append(titleRow, sub);

    this.removeAllControls = document.createElement("div");
    this.removeAllControls.className = "remove-all-controls";

    this.removeAllBtn = document.createElement("button");
    this.removeAllBtn.type = "button";
    this.removeAllBtn.className = "btn btn-secondary btn-sm btn-remove-all";
    this.removeAllBtn.textContent = "REMOVE ALL";
    this.removeAllBtn.disabled = true;

    this.confirmWrap = document.createElement("div");
    this.confirmWrap.className = "confirm-remove-all";
    this.confirmWrap.hidden = true;

    this.confirmYesBtn = document.createElement("button");
    this.confirmYesBtn.type = "button";
    this.confirmYesBtn.className = "btn btn-secondary btn-xs";
    this.confirmYesBtn.textContent = "CONFIRM REMOVE ALL";

    this.confirmCancelBtn = document.createElement("button");
    this.confirmCancelBtn.type = "button";
    this.confirmCancelBtn.className = "btn btn-ghost btn-xs";
    this.confirmCancelBtn.textContent = "CANCEL";

    this.confirmWrap.append(this.confirmYesBtn, this.confirmCancelBtn);
    this.removeAllControls.append(this.removeAllBtn, this.confirmWrap);

    header.append(titleWrap, this.removeAllControls);

    this.listEl = document.createElement("div");
    this.listEl.className = "my-pets-list";

    this.emptyEl = document.createElement("p");
    this.emptyEl.className = "my-pets-empty";
    this.emptyEl.textContent =
      "No pets on screen yet. Pick companions from the Pet Collection above!";

    this.panelEl.append(header, this.listEl, this.emptyEl);
    mountEl.appendChild(this.panelEl);

    this.removeAllBtn.addEventListener("click", () => {
      this._setConfirming(true);
    });
    this.confirmCancelBtn.addEventListener("click", () => {
      this._setConfirming(false);
    });
    this.confirmYesBtn.addEventListener("click", () => {
      this._setConfirming(false);
      this._onRemoveAll?.();
    });
  }

  _setConfirming(flag) {
    this._confirmingRemoveAll = flag;
    this.removeAllBtn.hidden = flag;
    this.confirmWrap.hidden = !flag;
  }

  update(roster) {
    const pets = roster?.pets || [];
    const maxPets = roster?.maxPets ?? 16;

    this.countBadgeEl.textContent = `${pets.length} / ${maxPets}`;
    const hasRemovable = pets.some((p) => !p.isExiting);
    this.removeAllBtn.disabled = !hasRemovable;
    if (!hasRemovable && this._confirmingRemoveAll) {
      this._setConfirming(false);
    }

    this.emptyEl.hidden = pets.length > 0;
    this.listEl.innerHTML = "";

    for (const pet of pets) {
      const card = document.createElement("div");
      card.className = "my-pet-item";
      card.dataset.petId = pet.id;
      if (pet.paused) card.classList.add("is-paused");
      if (pet.isExiting) card.classList.add("is-exiting");

      const topRow = document.createElement("div");
      topRow.className = "my-pet-top-row";

      const left = document.createElement("div");
      left.className = "my-pet-left";

      const iconWrap = document.createElement("div");
      iconWrap.className = "my-pet-icon-wrap";
      iconWrap.style.setProperty("--pet-accent", pet.accentColor);
      const icon = document.createElement("img");
      icon.className = "my-pet-icon pixel-art";
      icon.src = `${this._assetsRootUrl}/${pet.iconPath}`;
      icon.alt = pet.name;
      icon.width = 36;
      icon.height = 36;
      iconWrap.appendChild(icon);

      const meta = document.createElement("div");
      meta.className = "my-pet-meta";

      const nameLine = document.createElement("div");
      nameLine.className = "my-pet-name-line";

      const nameEl = document.createElement("span");
      nameEl.className = "my-pet-name";
      nameEl.textContent = pet.name;

      const activityEl = document.createElement("span");
      activityEl.className = "my-pet-activity";
      activityEl.textContent = pet.paused ? "Paused" : pet.activityLabel;

      nameLine.append(nameEl, activityEl);

      const personalityEl = document.createElement("span");
      personalityEl.className = "my-pet-personality";
      personalityEl.textContent = pet.personalityLabel;

      meta.append(nameLine, personalityEl);
      left.append(iconWrap, meta);

      const actions = document.createElement("div");
      actions.className = "my-pet-actions";

      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "btn btn-ghost btn-xs btn-pet-settings";
      settingsBtn.textContent = this._openSettingsIds.has(pet.id)
        ? "DONE"
        : "TUNE";
      settingsBtn.disabled = pet.isExiting;
      settingsBtn.addEventListener("click", () => {
        if (this._openSettingsIds.has(pet.id)) {
          this._openSettingsIds.delete(pet.id);
        } else {
          this._openSettingsIds.add(pet.id);
        }
        this.update(roster);
      });

      const pauseBtn = document.createElement("button");
      pauseBtn.type = "button";
      pauseBtn.className = "btn btn-ghost btn-xs btn-pet-pause";
      pauseBtn.textContent = pet.paused ? "RESUME" : "PAUSE";
      pauseBtn.disabled = pet.isExiting;
      pauseBtn.addEventListener("click", () => this._onTogglePause?.(pet.id));

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn btn-outline-danger btn-xs btn-pet-remove";
      removeBtn.textContent = pet.isExiting ? "LEAVING" : "REMOVE";
      removeBtn.disabled = pet.isExiting;
      removeBtn.addEventListener("click", () => this._onRemovePet?.(pet.id));

      actions.append(settingsBtn, pauseBtn, removeBtn);
      topRow.append(left, actions);
      card.appendChild(topRow);

      if (this._openSettingsIds.has(pet.id) && !pet.isExiting) {
        const speedVal = Number(pet.settings?.movement_speed ?? 1.0);
        const soundOn = Boolean(pet.settings?.sound_enabled);
        const drawer = document.createElement("div");
        drawer.className = "pet-settings-drawer";
        drawer.innerHTML = `
          <label class="pet-setting-control">
            <span>Speed: <strong>${speedVal.toFixed(1)}×</strong></span>
            <input type="range" min="0.5" max="2.0" step="0.1" value="${speedVal}" class="pet-speed-slider" />
          </label>
          <label class="checkbox-row">
            <input type="checkbox" class="pet-sound-toggle" ${soundOn ? "checked" : ""} />
            <span>Sound effects</span>
          </label>
        `;
        const slider = drawer.querySelector(".pet-speed-slider");
        const soundChk = drawer.querySelector(".pet-sound-toggle");
        slider.addEventListener("change", () => {
          this._onUpdateSettings?.(pet.id, {
            movement_speed: Number(slider.value),
            sound_enabled: soundChk.checked,
          });
        });
        soundChk.addEventListener("change", () => {
          this._onUpdateSettings?.(pet.id, {
            movement_speed: Number(slider.value),
            sound_enabled: soundChk.checked,
          });
        });
        card.appendChild(drawer);
      }

      this.listEl.appendChild(card);
    }
  }
}
