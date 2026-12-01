import { SPECIES_CATALOG } from "../../../packages/pet-core/src/index.js";

/**
 * Interactive Pet Collection grid showing all 8 pixel-art pets with
 * multi-select checkboxes, quick + ADD buttons, and ADD TO DESKTOP batch spawn.
 */
export class PetCollection {
  constructor(mountEl, { assetsRootUrl = "../assets", onAddSingle, onAddSelected }) {
    this._assetsRootUrl = assetsRootUrl.replace(/\/+$/, "");
    this._onAddSingle = onAddSingle;
    this._onAddSelected = onAddSelected;
    this._selected = new Set();

    this.panelEl = document.createElement("section");
    this.panelEl.className = "section-card collection-section";

    const header = document.createElement("div");
    header.className = "section-header";

    const titleWrap = document.createElement("div");
    const heading = document.createElement("h2");
    heading.className = "section-title";
    heading.textContent = "PET COLLECTION";
    const sub = document.createElement("p");
    sub.className = "section-sub";
    sub.textContent = "Select one or more companions, or click + ADD to spawn multiples.";
    titleWrap.append(heading, sub);

    const headerActions = document.createElement("div");
    headerActions.className = "collection-actions";

    this.selectedCountEl = document.createElement("span");
    this.selectedCountEl.className = "selected-badge";
    this.selectedCountEl.textContent = "0 selected";

    this.clearBtn = document.createElement("button");
    this.clearBtn.type = "button";
    this.clearBtn.className = "btn btn-ghost btn-sm";
    this.clearBtn.textContent = "CLEAR";
    this.clearBtn.disabled = true;

    this.addSelectedBtn = document.createElement("button");
    this.addSelectedBtn.type = "button";
    this.addSelectedBtn.className = "btn btn-primary btn-sm btn-add-selected";
    this.addSelectedBtn.textContent = "ADD TO DESKTOP";
    this.addSelectedBtn.disabled = true;

    headerActions.append(this.selectedCountEl, this.clearBtn, this.addSelectedBtn);
    header.append(titleWrap, headerActions);

    this.gridEl = document.createElement("div");
    this.gridEl.className = "collection-grid";

    for (const species of SPECIES_CATALOG) {
      const card = document.createElement("div");
      card.className = "pet-card";
      card.dataset.speciesId = species.id;
      card.tabIndex = 0;
      card.setAttribute("role", "checkbox");
      card.setAttribute("aria-checked", "false");

      const topRow = document.createElement("div");
      topRow.className = "pet-card-top";

      const avatarWrap = document.createElement("div");
      avatarWrap.className = "pet-card-avatar";
      avatarWrap.style.setProperty("--pet-accent", species.accentColor);

      const img = document.createElement("img");
      img.className = "pet-card-sprite pixel-art";
      img.src = `${this._assetsRootUrl}/${species.clips.base.path}`;
      img.alt = species.name;
      img.width = 48;
      img.height = 48;
      avatarWrap.appendChild(img);

      const checkBadge = document.createElement("span");
      checkBadge.className = "pet-card-check";
      checkBadge.textContent = "✓";

      topRow.append(avatarWrap, checkBadge);

      const nameEl = document.createElement("div");
      nameEl.className = "pet-card-name";
      nameEl.textContent = species.name;

      const subEl = document.createElement("div");
      subEl.className = "pet-card-subtitle";
      subEl.textContent = species.subtitle;

      const descEl = document.createElement("p");
      descEl.className = "pet-card-desc";
      descEl.textContent = species.personalityDesc;

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn btn-outline btn-xs pet-card-add";
      addBtn.textContent = "+ ADD";
      addBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._onAddSingle?.(species.id);
      });

      card.addEventListener("click", () => this._toggleSelect(species.id, card));
      card.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          this._toggleSelect(species.id, card);
        }
      });

      card.append(topRow, nameEl, subEl, descEl, addBtn);
      this.gridEl.appendChild(card);
    }

    this._onClear = () => this.clearSelection();
    this._onBatchAdd = () => {
      if (this._selected.size === 0) return;
      this._onAddSelected?.(Array.from(this._selected));
    };

    this.clearBtn.addEventListener("click", this._onClear);
    this.addSelectedBtn.addEventListener("click", this._onBatchAdd);

    this.panelEl.append(header, this.gridEl);
    mountEl.appendChild(this.panelEl);
  }

  _toggleSelect(speciesId, cardEl) {
    if (this._selected.has(speciesId)) {
      this._selected.delete(speciesId);
      cardEl.classList.remove("is-selected");
      cardEl.setAttribute("aria-checked", "false");
    } else {
      this._selected.add(speciesId);
      cardEl.classList.add("is-selected");
      cardEl.setAttribute("aria-checked", "true");
    }
    this._syncSelectionUI();
  }

  clearSelection() {
    this._selected.clear();
    for (const card of this.gridEl.querySelectorAll(".pet-card")) {
      card.classList.remove("is-selected");
      card.setAttribute("aria-checked", "false");
    }
    this._syncSelectionUI();
  }

  _syncSelectionUI() {
    const count = this._selected.size;
    this.selectedCountEl.textContent = `${count} selected`;
    this.clearBtn.disabled = count === 0;
    this.addSelectedBtn.disabled = count === 0;
  }

  setCapacityReached(reached) {
    this.addSelectedBtn.disabled = reached || this._selected.size === 0;
    for (const btn of this.gridEl.querySelectorAll(".pet-card-add")) {
      btn.disabled = reached;
    }
  }

  destroy() {
    this.clearBtn.removeEventListener("click", this._onClear);
    this.addSelectedBtn.removeEventListener("click", this._onBatchAdd);
  }
}
