export {
  PetState,
  PetLifecycleStatus,
  STATUS_LABELS,
  DEFAULT_ANIMATION_SPECS,
  DEFAULT_MOVEMENT_CONFIG,
} from "./constants.js";
export { PetStateMachine } from "./stateMachine.js";
export {
  SpriteSheetLoader,
  SpriteAnimationController,
} from "./spriteAnimator.js";
export { MovementEngine } from "./movementEngine.js";
export { CanvasPetRenderer } from "./adapters/canvasRenderer.js";
export { PetCompanion } from "./petCompanion.js";

// Multi-Pet Ecosystem Exports
export {
  SPECIES_CATALOG,
  getSpeciesById,
  resolveSpeciesClipUrls,
} from "./speciesRegistry.js";
export { createIndividualPersonality } from "./personality.js";
export {
  PetActivity,
  ACTIVITY_LABELS,
  MOVING_ACTIVITIES,
  AIRBORNE_ACTIVITIES,
  ACTIVITY_CLIP_PREFERENCE,
  ActivityScheduler,
} from "./activityScheduler.js";
export { PetBehaviourController } from "./petBehaviourController.js";
export { PetMovementController } from "./petMovementController.js";
export { PetAnimationController } from "./petAnimationController.js";
export { PetInstance } from "./petInstance.js";
export { PetInteractionManager } from "./petInteractionManager.js";
export { PetManager } from "./petManager.js";
export { DesktopPetRenderer } from "./desktopPetRenderer.js";
