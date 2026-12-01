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
    this.nameEl.textContent = "MOCHI";

    this.moodEl = document.createElement("span");
    this.moodEl.className = "pet-preview-mood";
    this.moodEl.textContent = "READY";

    this.frameEl.appendChild(this.imgEl);
    this.metaEl.append(this.nameEl, this.moodEl);
    this.root.append(this.frameEl, this.metaEl);
    mountEl.appendChild(this.root);
  }

  setSpriteUrl(url) {
    if (url) {
      this.imgEl.src = url;
    }
  }

  update(status, animationState) {
    this.root.dataset.status = status.toLowerCase();
    if (status === PetLifecycleStatus.AWAY) {
      this.moodEl.textContent = "SLEEPING OFF-SCREEN";
    } else if (status === PetLifecycleStatus.LEAVING) {
      this.moodEl.textContent = "HEADING OUT";
    } else {
      this.moodEl.textContent = animationState;
    }
  }
}
