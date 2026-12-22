import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeEntries } from "../core/entries";
import { EASINGS } from "../core/spinMath";
import { DEFAULT_SETTINGS, mergeSettings } from "../core/settings";
import type { SpinResult } from "../core/types";
import {
  clearWheelState,
  loadWheelState,
  MAX_HISTORY,
  readSettings,
  saveWheelState,
  STORAGE_VERSION,
} from "./storage";

const KEY = "test-wheel";

const result = (label: string, i = 0): SpinResult => ({
  winner: normalizeEntries([label])[0] ?? { id: "x", label },
  index: i,
  spinId: `spin-${i}`,
  startedAt: 1000 + i,
  endedAt: 2000 + i,
  source: "client-random",
});

describe("wheel storage", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("round-trips entries, settings and history", () => {
    const entries = normalizeEntries([{ label: "A", weight: 2, meta: { x: 1 } }, { label: "B", disabled: true }]);
    const settings = mergeSettings({ easing: "easeOutBack", sound: { enabled: false } });
    const history = [result("A")];
    expect(saveWheelState(KEY, { entries, settings, history })).toBe(true);
    expect(loadWheelState(KEY)).toEqual({ entries, settings, history });
  });

  it("returns null when nothing is stored, the JSON is broken or the version differs", () => {
    expect(loadWheelState(KEY)).toBeNull();
    localStorage.setItem(KEY, "{not json");
    expect(loadWheelState(KEY)).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ v: STORAGE_VERSION + 1, entries: [] }));
    expect(loadWheelState(KEY)).toBeNull();
  });

  it("drops invalid entries and history items", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        v: STORAGE_VERSION,
        entries: [{ label: "ok" }, { label: 5 }, null, "str", { label: "w", weight: -3 }],
        history: [result("A"), { winner: { label: "B" } }, 7],
      }),
    );
    const loaded = loadWheelState(KEY);
    expect(loaded?.entries?.map((e) => e.label)).toEqual(["ok", "w"]);
    expect(loaded?.entries?.[1]?.weight).toBeUndefined();
    expect(loaded?.history).toHaveLength(1);
  });

  it.each(Object.keys(EASINGS))("restores a saved %s motion", (easing) => {
    expect(readSettings({ easing })?.easing).toBe(easing);
  });

  it("sanitises stored settings", () => {
    const settings = readSettings({
      easing: "spiral",
      pointerPosition: "left",
      spinDurationMs: 999999,
      palette: ["#000", 4],
      sound: { volume: 7, enabled: "yes" },
      confetti: "no",
    });
    expect(settings?.easing).toBe(DEFAULT_SETTINGS.easing);
    expect(settings?.pointerPosition).toBe(DEFAULT_SETTINGS.pointerPosition);
    expect(settings?.spinDurationMs).toBe(30000);
    expect(settings?.palette).toEqual(["#000"]);
    expect(settings?.sound.volume).toBe(1);
    expect(settings?.sound.enabled).toBe(DEFAULT_SETTINGS.sound.enabled);
    expect(settings?.confetti).toBe(DEFAULT_SETTINGS.confetti);
    expect(readSettings("nope")).toBeUndefined();
  });

  it("keeps at most MAX_HISTORY results", () => {
    const history = Array.from({ length: MAX_HISTORY + 20 }, (_, i) => result(`E${i}`, i));
    saveWheelState(KEY, { history });
    expect(loadWheelState(KEY)?.history).toHaveLength(MAX_HISTORY);
  });

  it("clears the stored state", () => {
    saveWheelState(KEY, { entries: [] });
    expect(clearWheelState(KEY)).toBe(true);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("survives a storage that throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceeded");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(saveWheelState(KEY, { entries: [] })).toBe(false);
    expect(loadWheelState(KEY)).toBeNull();
  });
});
