import {
  PetLifecycleStatus,
  STATUS_LABELS,
} from "../../../packages/pet-core/src/index.js";

/**
 * Renders the companion status indicator ("Pet is away.", "Pet is playing.", etc.).
 */
export class StatusIndicator {
  constructor(mountEl) {
    this.root = document.createElement("div");
    this.root.className = "status-pill";
    this.root.setAttribute("role", "status");
    this.root.setAttribute("aria-live", "polite");

    this.dotEl = document.createElement("span");
    this.dotEl.className = "status-dot";

    this.textEl = document.createElement("span");
    this.textEl.className = "status-text";

    this.root.append(this.dotEl, this.textEl);
    mountEl.appendChild(this.root);

    this.setStatus(PetLifecycleStatus.AWAY, 0);
  }

  setStatus(status, count = 0) {
    this.root.dataset.status = status.toLowerCase();
    if (status === PetLifecycleStatus.PLAYING && count > 1) {
      this.textEl.textContent = `${count} pets playing.`;
    } else if (status === PetLifecycleStatus.LEAVING && count > 1) {
      this.textEl.textContent = "Pets are leaving.";
    } else {
      this.textEl.textContent =
        STATUS_LABELS[status] || STATUS_LABELS[PetLifecycleStatus.AWAY];
    }
  }
}
