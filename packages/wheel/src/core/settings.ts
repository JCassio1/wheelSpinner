import { DEFAULT_TICK_URL } from "./sounds";
import type { SoundSettings, WheelSettings, WheelSettingsInput } from "./types";

export const SPIN_DURATION_MIN_MS = 1000;
export const SPIN_DURATION_MAX_MS = 30000;

export const DEFAULT_PALETTE: readonly string[] = [
  "#3369e8",
  "#d50f25",
  "#eeb211",
  "#009925",
  "#8e44ad",
  "#f07c19",
  "#16a2b8",
  "#e84393",
];

export const DEFAULT_SOUND: Readonly<SoundSettings> = {
  enabled: true,
  tickUrl: DEFAULT_TICK_URL,
  cheer: true,
  volume: 0.6,
};

export const DEFAULT_SETTINGS: Readonly<WheelSettings> = {
  spinDurationMs: 5000,
  minFullRotations: 5,
  easing: "easeInOut",
  shuffleOnLoad: false,
  autoRemoveWinner: false,
  allowDuplicates: true,
  showWinnerModal: true,
  confetti: true,
  sound: DEFAULT_SOUND,
  palette: [...DEFAULT_PALETTE],
  textColor: "auto",
  pointerPosition: "right",
  maxVisibleLabels: 200,
  equalSlices: false,
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const finiteOr = (value: number | undefined, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function withoutUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

export function mergeSettings(
  input: WheelSettingsInput = {},
  base: Readonly<WheelSettings> = DEFAULT_SETTINGS,
): WheelSettings {
  const sound: SoundSettings = { ...base.sound, ...withoutUndefined(input.sound ?? {}) };
  sound.volume = clamp(finiteOr(sound.volume, base.sound.volume), 0, 1);

  const merged: WheelSettings = { ...base, ...withoutUndefined(input), sound };

  merged.spinDurationMs = clamp(
    finiteOr(merged.spinDurationMs, base.spinDurationMs),
    SPIN_DURATION_MIN_MS,
    SPIN_DURATION_MAX_MS,
  );
  merged.minFullRotations = Math.max(
    1,
    Math.round(finiteOr(merged.minFullRotations, base.minFullRotations)),
  );
  merged.maxVisibleLabels = Math.max(
    0,
    Math.floor(finiteOr(merged.maxVisibleLabels, base.maxVisibleLabels)),
  );
  merged.palette =
    Array.isArray(merged.palette) && merged.palette.length > 0
      ? [...merged.palette]
      : [...DEFAULT_PALETTE];

  return merged;
}
