import { normalizeEntries } from "../core/entries";
import { mergeSettings } from "../core/settings";
import { EASINGS } from "../core/spinMath";
import type {
  EasingName,
  PointerPosition,
  SpinResult,
  WheelEntry,
  WheelEntryInput,
  WheelSettings,
  WheelSettingsInput,
} from "../core/types";

export const DEFAULT_STORAGE_KEY = "wheel-spinner";
export const STORAGE_VERSION = 1;
export const MAX_HISTORY = 100;

export type PersistedWheelState = {
  entries?: WheelEntry[];
  settings?: WheelSettings;
  history?: SpinResult[];
};

type Stored = PersistedWheelState & { v: number };

const POINTERS: readonly PointerPosition[] = ["right", "top"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function getStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readEntries(value: unknown): WheelEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const inputs: WheelEntryInput[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.label !== "string") continue;
    inputs.push({
      id: typeof item.id === "string" ? item.id : undefined,
      label: item.label,
      weight: typeof item.weight === "number" ? item.weight : undefined,
      color: typeof item.color === "string" ? item.color : undefined,
      imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : undefined,
      disabled: item.disabled === true ? true : undefined,
      meta: isRecord(item.meta) ? item.meta : undefined,
    });
  }
  return normalizeEntries(inputs).map((entry) => {
    const clean: WheelEntry = { id: entry.id, label: entry.label };
    if (entry.weight !== undefined) clean.weight = entry.weight;
    if (entry.color !== undefined) clean.color = entry.color;
    if (entry.imageUrl !== undefined) clean.imageUrl = entry.imageUrl;
    if (entry.disabled) clean.disabled = true;
    if (entry.meta !== undefined) clean.meta = entry.meta;
    return clean;
  });
}

export function readSettings(value: unknown): WheelSettings | undefined {
  if (!isRecord(value)) return undefined;
  const input: WheelSettingsInput = {};
  const num = (key: string) => (typeof value[key] === "number" ? (value[key] as number) : undefined);
  const bool = (key: string) => (typeof value[key] === "boolean" ? (value[key] as boolean) : undefined);
  const str = (key: string) => (typeof value[key] === "string" ? (value[key] as string) : undefined);

  input.spinDurationMs = num("spinDurationMs");
  input.minFullRotations = num("minFullRotations");
  input.maxVisibleLabels = num("maxVisibleLabels");
  input.shuffleOnLoad = bool("shuffleOnLoad");
  input.autoRemoveWinner = bool("autoRemoveWinner");
  input.allowDuplicates = bool("allowDuplicates");
  input.showWinnerModal = bool("showWinnerModal");
  input.confetti = bool("confetti");
  input.equalSlices = bool("equalSlices");
  input.textColor = str("textColor");
  input.centerImageUrl = str("centerImageUrl");

  const easing = str("easing");
  if (easing && Object.keys(EASINGS).includes(easing)) input.easing = easing as EasingName;
  const pointer = str("pointerPosition");
  if (pointer && POINTERS.includes(pointer as PointerPosition)) {
    input.pointerPosition = pointer as PointerPosition;
  }
  if (Array.isArray(value.palette)) {
    input.palette = value.palette.filter((c): c is string => typeof c === "string");
  }
  if (isRecord(value.sound)) {
    const sound = value.sound;
    input.sound = {
      enabled: typeof sound.enabled === "boolean" ? sound.enabled : undefined,
      volume: typeof sound.volume === "number" ? sound.volume : undefined,
      tickUrl: typeof sound.tickUrl === "string" ? sound.tickUrl : undefined,
      winUrl: typeof sound.winUrl === "string" ? sound.winUrl : undefined,
      cheer: typeof sound.cheer === "boolean" ? sound.cheer : undefined,
    };
  }
  return mergeSettings(input);
}

function readHistory(value: unknown): SpinResult[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const history: SpinResult[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const [winner] = readEntries([item.winner]) ?? [];
    if (
      !winner ||
      typeof item.spinId !== "string" ||
      typeof item.index !== "number" ||
      typeof item.startedAt !== "number" ||
      typeof item.endedAt !== "number" ||
      (item.source !== "client-random" && item.source !== "controlled")
    ) {
      continue;
    }
    history.push({
      winner,
      index: item.index,
      spinId: item.spinId,
      startedAt: item.startedAt,
      endedAt: item.endedAt,
      source: item.source,
    });
  }
  return history.slice(0, MAX_HISTORY);
}

export function loadWheelState(key: string = DEFAULT_STORAGE_KEY): PersistedWheelState | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.v !== STORAGE_VERSION) return null;
    return {
      entries: readEntries(parsed.entries),
      settings: readSettings(parsed.settings),
      history: readHistory(parsed.history),
    };
  } catch {
    return null;
  }
}

export function saveWheelState(key: string, state: PersistedWheelState): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    const stored: Stored = {
      v: STORAGE_VERSION,
      entries: state.entries,
      settings: state.settings,
      history: state.history?.slice(0, MAX_HISTORY),
    };
    storage.setItem(key, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

export function clearWheelState(key: string = DEFAULT_STORAGE_KEY): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
