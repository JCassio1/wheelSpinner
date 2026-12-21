export type {
  EasingName,
  PointerPosition,
  SoundSettings,
  SpinContext,
  SpinResult,
  SpinSource,
  WheelEntry,
  WheelEntryInput,
  WheelSettings,
  WheelSettingsInput,
} from "./types";

export {
  DEFAULT_PALETTE,
  DEFAULT_SETTINGS,
  DEFAULT_SOUND,
  SPIN_DURATION_MAX_MS,
  SPIN_DURATION_MIN_MS,
  mergeSettings,
} from "./settings";

export {
  DEFAULT_WEIGHT,
  applyEntriesText,
  createSpinId,
  getActiveEntries,
  getWeight,
  isValidWeight,
  normalizeEntries,
  parseEntriesText,
  parseEntryLine,
  serializeEntries,
} from "./entries";

export {
  EASINGS,
  POINTER_ANGLES,
  SLICE_MARGIN,
  TAU,
  computeSlices,
  computeTargetRotation,
  createEaseOutBack,
  createLandingEasing,
  createFrictionEasing,
  createSpinUpProfile,
  cryptoRandom,
  easeOutBack,
  easeOutBackPeak,
  easeOutCubic,
  FRICTION_DRAG,
  natural,
  easeOutQuart,
  findSliceIndexAtAngle,
  getAngleAtPointer,
  getCruiseOffset,
  getCruiseSpeed,
  getEasing,
  getHandoffDuration,
  getIndexAtPointer,
  getInitialSlope,
  getMaxOvershootAngle,
  getPointerAngle,
  getRampDuration,
  getSpinUpDuration,
  getSliceAtPointer,
  normalizeAngle,
  pickWeightedEntry,
  pickWeightedIndex,
  randomInt,
  solveBackOvershoot,
} from "./spinMath";
export type {
  EasingFn,
  RandomSource,
  Slice,
  TargetRotation,
  TargetRotationOptions,
} from "./spinMath";

export { contrastRatio, getContrastTextColor, parseColor, relativeLuminance, toHexColor } from "./color";
export type { Rgb } from "./color";

export {
  duplicateKey,
  hasDuplicateEntries,
  removeDuplicateEntries,
  shuffleEntries,
  sortEntries,
} from "./listOps";
export type { SortDirection } from "./listOps";

export { DEFAULT_TICK_URL } from "./sounds";
