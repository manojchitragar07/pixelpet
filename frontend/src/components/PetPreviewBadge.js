import { PetLifecycleStatus } from "../../../packages/pet-core/src/index.js";

/**
 * Small crisp pixel-art pet preview badge shown in the control panel.
 */
export class PetPreviewBadge {
  constructor(mountEl, baseSpriteUrl) {
    this.root = document.createElement("div");
    this.root.className = "pet-preview-badge";

    this.frameEl = document.createElement("div");
    this.frameEl.className = "pet-preview-frame";

    this.imgEl = document.createElement("img");
    this.imgEl.className = "pet-preview-sprite pixel-art";
    this.imgEl.alt = "Pixel pet preview";
    this.imgEl.src = baseSpriteUrl;
    this.imgEl.width = 48;
    this.imgEl.height = 48;

    this.metaEl = document.createElement("div");
    this.metaEl.className = "pet-preview-meta";

    this.nameEl = document.createElement("span");
    this.nameEl.className = "pet-preview-name";
    this.nameEl.textContent = "PIXEL PETS";

    this.moodEl = document.createElement("span");
    this.moodEl.className = "pet-preview-mood";
    this.moodEl.textContent = "0 ON SCREEN";

    this.frameEl.appendChild(this.imgEl);
    this.metaEl.append(this.nameEl, this.moodEl);
    this.root.append(this.frameEl, this.metaEl);
    mountEl.appendChild(this.root);
  }

  update(status, count = 0, latestPet = null) {
    this.root.dataset.status = status.toLowerCase();
    if (latestPet && latestPet.iconPath) {
      this.imgEl.src = `../assets/${latestPet.iconPath}`;
    }
    if (count === 0) {
      this.nameEl.textContent = "MOCHI & FRIENDS";
      this.moodEl.textContent = "0 ON SCREEN";
    } else {
      this.nameEl.textContent = latestPet ? latestPet.name.toUpperCase() : "PIXEL PETS";
      this.moodEl.textContent =
        count === 1
          ? latestPet?.activityLabel?.toUpperCase() || "PLAYING"
          : `${count} PETS ACTIVE`;
    }
  }
}
