import { PetLifecycleStatus } from "../../../packages/pet-core/src/index.js";
import { PetPreviewBadge } from "./PetPreviewBadge.js";
import { StatusIndicator } from "./StatusIndicator.js";

/**
 * Rounded retro control panel with pet preview, status pill, and ADD / REMOVE buttons.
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

    this.removeButton = document.createElement("button");
    this.removeButton.type = "button";
    this.removeButton.className = "btn btn-secondary";
    this.removeButton.textContent = "REMOVE PET";

    actionsCol.append(this.addButton, this.removeButton);
    this.cardEl.append(infoCol, actionsCol);
    mountEl.appendChild(this.cardEl);

    this._handleAdd = () => this._onAddPet?.();
    this._handleRemove = () => this._onRemovePet?.();
    this.addButton.addEventListener("click", this._handleAdd);
    this.removeButton.addEventListener("click", this._handleRemove);

    this.update(PetLifecycleStatus.AWAY, "IDLE");
  }

  setBaseSpriteUrl(url) {
    this.previewBadge.setSpriteUrl(url);
  }

  update(status, animationState = "IDLE") {
    this.statusIndicator.setStatus(status);
    this.previewBadge.update(status, animationState);

    const petExists = status !== PetLifecycleStatus.AWAY;
    const isLeaving = status === PetLifecycleStatus.LEAVING;

    this.addButton.disabled = petExists;
    this.removeButton.disabled = !petExists || isLeaving;
  }

  destroy() {
    this.addButton.removeEventListener("click", this._handleAdd);
    this.removeButton.removeEventListener("click", this._handleRemove);
  }
}
