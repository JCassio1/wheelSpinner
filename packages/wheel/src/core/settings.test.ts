import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE, DEFAULT_SETTINGS, mergeSettings } from "./settings";

describe("mergeSettings", () => {
  it("returns the defaults when given nothing", () => {
    expect(mergeSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it("overrides only the fields provided", () => {
    const merged = mergeSettings({ easing: "easeOutBack", pointerPosition: "top" });
    expect(merged.easing).toBe("easeOutBack");
    expect(merged.pointerPosition).toBe("top");
    expect(merged.spinDurationMs).toBe(DEFAULT_SETTINGS.spinDurationMs);
  });

  it("merges sound settings field by field", () => {
    const merged = mergeSettings({ sound: { tickUrl: "/tick.wav" } });
    expect(merged.sound).toEqual({ ...DEFAULT_SETTINGS.sound, tickUrl: "/tick.wav" });
  });

  it("ignores explicit undefined values", () => {
    const merged = mergeSettings({ easing: undefined, sound: { volume: undefined } });
    expect(merged.easing).toBe(DEFAULT_SETTINGS.easing);
    expect(merged.sound.volume).toBe(DEFAULT_SETTINGS.sound.volume);
  });

  it.each([
    [500, 1000],
    [5000, 5000],
    [60000, 30000],
    [Number.NaN, DEFAULT_SETTINGS.spinDurationMs],
  ])("clamps spinDurationMs %s to %s", (input, expected) => {
    expect(mergeSettings({ spinDurationMs: input }).spinDurationMs).toBe(expected);
  });

  it("keeps minFullRotations a whole number of at least 1", () => {
    expect(mergeSettings({ minFullRotations: 0 }).minFullRotations).toBe(1);
    expect(mergeSettings({ minFullRotations: 3.6 }).minFullRotations).toBe(4);
  });

  it("clamps volume to 0–1", () => {
    expect(mergeSettings({ sound: { volume: 2 } }).sound.volume).toBe(1);
    expect(mergeSettings({ sound: { volume: -1 } }).sound.volume).toBe(0);
  });

  it("keeps maxVisibleLabels a non-negative whole number", () => {
    expect(mergeSettings({ maxVisibleLabels: -5 }).maxVisibleLabels).toBe(0);
    expect(mergeSettings({ maxVisibleLabels: 10.9 }).maxVisibleLabels).toBe(10);
  });

  it("falls back to the default palette when given an empty one", () => {
    expect(mergeSettings({ palette: [] }).palette).toEqual(DEFAULT_PALETTE);
  });

  it("does not share arrays with the input or the defaults", () => {
    const palette = ["#000", "#fff"];
    const merged = mergeSettings({ palette });
    merged.palette.push("#123");
    expect(palette).toEqual(["#000", "#fff"]);
    expect(mergeSettings().palette).not.toBe(DEFAULT_SETTINGS.palette);
  });
});
