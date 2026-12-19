import { describe, expect, it } from "vitest";
import { contrastRatio, getContrastTextColor, parseColor, relativeLuminance } from "./color";

describe("parseColor", () => {
  it.each([
    ["#fff", { r: 255, g: 255, b: 255 }],
    ["#ffff", { r: 255, g: 255, b: 255 }],
    ["#3369e8", { r: 51, g: 105, b: 232 }],
    ["#3369E8CC", { r: 51, g: 105, b: 232 }],
    ["rgb(10, 20, 30)", { r: 10, g: 20, b: 30 }],
    ["rgba(10,20,30,0.5)", { r: 10, g: 20, b: 30 }],
    ["rgb(10 20 30 / 50%)", { r: 10, g: 20, b: 30 }],
    ["  #000  ", { r: 0, g: 0, b: 0 }],
  ])("parses %s", (input, expected) => {
    expect(parseColor(input)).toEqual(expected);
  });

  it.each(["red", "#12", "hsl(0 100% 50%)", ""])("returns null for %j", (input) => {
    expect(parseColor(input)).toBeNull();
  });
});

describe("contrast", () => {
  it("gives black and white the extreme luminances", () => {
    expect(relativeLuminance({ r: 0, g: 0, b: 0 })).toBe(0);
    expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 12);
  });

  it("gives black on white a ratio of 21", () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 6);
  });

  it.each([
    ["#ffffff", "#000000"],
    ["#eeb211", "#000000"],
    ["#000000", "#ffffff"],
    ["#3369e8", "#ffffff"],
    ["#1f2937", "#ffffff"],
    ["#d50f25", "#ffffff"],
  ])("picks readable text on %s", (background, expected) => {
    expect(getContrastTextColor(background)).toBe(expected);
  });

  it("falls back to white for colours it cannot read", () => {
    expect(getContrastTextColor("not-a-colour")).toBe("#ffffff");
  });
});
