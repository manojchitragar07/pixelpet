import { PetLifecycleStatus } from "../../../packages/pet-core/src/index.js";
import { PetPreviewBadge } from "./PetPreviewBadge.js";
import { StatusIndicator } from "./StatusIndicator.js";

/**
 * Top quick control panel preserving ADD PET and safe single-pet REMOVE PET.
 */
export class ControlPanel {
  constructor(mountEl, { baseSpriteUrl, onAddPet, onRemovePet }) {
    this._onAddPet = onAddPet;
    this._onRemovePet = onRemovePet;

    this.cardEl = document.createElement("div");
    this.cardEl.className = "control-panel";

    const infoCol = document.createElement("div");
    infoCol.className = "control-info";

    this.previewBadge = new PetPreviewBadge(infoCol, baseSpriteUrl);
    this.statusIndicator = new StatusIndicator(infoCol);

    const actionsCol = document.createElement("div");
    actionsCol.className = "control-actions";

    this.addButton = document.createElement("button");
    this.addButton.type = "button";
    this.addButton.className = "btn btn-primary";
    this.addButton.textContent = "ADD PET";
    this.addButton.title = "Add Mochi to desktop";

    this.removeButton = document.createElement("button");
    this.removeButton.type = "button";
    this.removeButton.className = "btn btn-secondary";
    this.removeButton.textContent = "REMOVE PET";
    this.removeButton.title = "Remove latest pet from desktop";

    actionsCol.append(this.addButton, this.removeButton);
    this.cardEl.append(infoCol, actionsCol);
    mountEl.appendChild(this.cardEl);

    this._handleAdd = () => this._onAddPet?.();
    this._handleRemove = () => this._onRemovePet?.();
    this.addButton.addEventListener("click", this._handleAdd);
    this.removeButton.addEventListener("click", this._handleRemove);

    this.update({ status: PetLifecycleStatus.AWAY, count: 0, maxPets: 16, pets: [] });
  }

  update(roster) {
    const status = roster?.status || PetLifecycleStatus.AWAY;
    const pets = roster?.pets || [];
    const count = roster?.count ?? pets.length;
    const maxPets = roster?.maxPets ?? 16;
    const hasRemovable = pets.some((p) => !p.isExiting);
    const latestPet = pets.length > 0 ? pets[pets.length - 1] : null;

    this.statusIndicator.setStatus(status, count);
    this.previewBadge.update(status, count, latestPet);

    this.addButton.disabled = count >= maxPets;
    this.removeButton.disabled = !hasRemovable;
  }

  destroy() {
    this.addButton.removeEventListener("click", this._handleAdd);
    this.removeButton.removeEventListener("click", this._handleRemove);
  }
}
