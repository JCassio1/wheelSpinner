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
  TAU,
  computeSlices,
  createEaseOutBack,
  cryptoRandom,
  easeOutBack,
  easeOutCubic,
  easeOutQuart,
  getEasing,
  normalizeAngle,
  pickWeightedEntry,
  pickWeightedIndex,
  randomInt,
} from "./spinMath";
export type { EasingFn, RandomSource, Slice } from "./spinMath";
