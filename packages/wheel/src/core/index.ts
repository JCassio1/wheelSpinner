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
  cryptoRandom,
  easeOutBack,
  easeOutBackPeak,
  easeOutCubic,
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

export { contrastRatio, getContrastTextColor, parseColor, relativeLuminance } from "./color";
export type { Rgb } from "./color";
