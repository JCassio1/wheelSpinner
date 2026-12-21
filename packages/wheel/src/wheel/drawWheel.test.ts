import { describe, expect, it, type Mock } from "vitest";
import { normalizeEntries } from "../core/entries";
import { DEFAULT_SETTINGS, mergeSettings } from "../core/settings";
import { computeSlices } from "../core/spinMath";
import {
  BLUR_STEP_RADIANS,
  drawCachedWheel,
  drawWheel,
  getBlurAngles,
  MAX_BLUR_SAMPLES,
  getLabelFontSize,
  getSliceColor,
  getWheelLayout,
  MIN_FONT_SIZE,
  truncateText,
} from "./drawWheel";

const measure = (text: string) => text.length * 10;

const makeContext = () => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no context");
  return ctx;
};

const calls = (fn: unknown) => (fn as Mock).mock.calls;

describe("truncateText", () => {
  it("leaves text that fits", () => {
    expect(truncateText("Alice", 50, measure)).toBe("Alice");
  });

  it("cuts text with an ellipsis to fit", () => {
    const result = truncateText("Bartholomew", 60, measure);
    expect(result).toBe("Barth…");
    expect(measure(result)).toBeLessThanOrEqual(60);
  });

  it("trims trailing spaces before the ellipsis", () => {
    expect(truncateText("Ab cdefgh", 40, measure)).toBe("Ab…");
  });

  it("returns only an ellipsis or nothing when space is tiny", () => {
    expect(truncateText("Alice", 15, measure)).toBe("…");
    expect(truncateText("Alice", 5, measure)).toBe("");
    expect(truncateText("Alice", 0, measure)).toBe("");
  });
});

describe("getSliceColor", () => {
  const palette = ["#a", "#b", "#c"];
  const slice = (index: number, color?: string) => ({ index, entry: { color } });

  it("cycles through the palette", () => {
    expect([0, 1, 2, 3].map((i) => getSliceColor(slice(i), 5, palette))).toEqual([
      "#a",
      "#b",
      "#c",
      "#a",
    ]);
  });

  it("uses the entry colour when set", () => {
    expect(getSliceColor(slice(0, "#123456"), 3, palette)).toBe("#123456");
  });

  it("stops the last slice matching the first", () => {
    expect(getSliceColor(slice(3), 4, palette)).toBe("#b");
  });

  it("keeps a lone slice on the first colour", () => {
    expect(getSliceColor(slice(0), 1, palette)).toBe("#a");
  });
});

describe("layout and font size", () => {
  it("keeps the wheel and pointer inside the canvas", () => {
    const layout = getWheelLayout(400);
    expect(layout.cx).toBe(200);
    expect(layout.radius + layout.pointerLength / 2).toBeLessThanOrEqual(200);
    expect(layout.hubRadius).toBeLessThan(layout.radius);
  });

  it("shrinks the font as slices get thinner", () => {
    expect(getLabelFontSize(200, 0.1)).toBeLessThan(getLabelFontSize(200, 0.5));
    expect(getLabelFontSize(200, Math.PI)).toBeCloseTo(20, 6);
  });
});

describe("drawWheel", () => {
  const draw = (labels: string[], overrides: Parameters<typeof mergeSettings>[0] = {}) => {
    const ctx = makeContext();
    const slices = computeSlices(normalizeEntries(labels));
    drawWheel(ctx, { slices, rotation: 0, size: 400, settings: mergeSettings(overrides) });
    return ctx;
  };

  it("draws one label per slice", () => {
    const ctx = draw(["Alice", "Bob", "Carol"]);
    expect(calls(ctx.fillText).map((c) => c[0])).toEqual(["Alice", "Bob", "Carol"]);
  });

  it("hides labels above maxVisibleLabels", () => {
    const ctx = draw(["A", "B", "C"], { maxVisibleLabels: 2 });
    expect(calls(ctx.fillText)).toHaveLength(0);
  });

  it("skips labels whose slices are too thin to read", () => {
    const labels = Array.from({ length: 400 }, (_, i) => `E${i}`);
    expect(getLabelFontSize(getWheelLayout(400).radius, (Math.PI * 2) / 400)).toBeLessThan(
      MIN_FONT_SIZE,
    );
    const ctx = draw(labels, { maxVisibleLabels: 1000 });
    expect(calls(ctx.fillText)).toHaveLength(0);
  });

  it("draws an empty wheel without labels", () => {
    const ctx = draw([]);
    expect(calls(ctx.fillText)).toHaveLength(0);
    expect(calls(ctx.fill).length).toBeGreaterThan(0);
  });

  it("uses a fixed text colour when one is set", () => {
    const ctx = draw(["Alice"], { textColor: "#ff00ff" });
    expect(ctx.fillStyle).not.toBe(DEFAULT_SETTINGS.palette[0]);
    expect(calls(ctx.fillText)).toHaveLength(1);
  });

  it("does nothing but clear when the canvas has no size", () => {
    const ctx = makeContext();
    drawWheel(ctx, {
      slices: computeSlices(normalizeEntries(["A"])),
      rotation: 0,
      size: 0,
      settings: DEFAULT_SETTINGS,
    });
    expect(calls(ctx.clearRect)).toHaveLength(1);
    expect(calls(ctx.arc)).toHaveLength(0);
  });
});

describe("motion blur", () => {
  it("uses a single sample when the wheel barely moves", () => {
    expect(getBlurAngles(1, 1)).toEqual([1]);
    expect(getBlurAngles(1, 1 + BLUR_STEP_RADIANS / 2)).toEqual([1 + BLUR_STEP_RADIANS / 2]);
  });

  it("spreads samples evenly between the last and current angle, ending on the current one", () => {
    const angles = getBlurAngles(0, BLUR_STEP_RADIANS * 4);
    expect(angles).toHaveLength(4);
    expect(angles.at(-1)).toBeCloseTo(BLUR_STEP_RADIANS * 4, 12);
    expect(angles[0]).toBeCloseTo(BLUR_STEP_RADIANS, 12);
  });

  it("caps the number of samples", () => {
    expect(getBlurAngles(0, 10)).toHaveLength(MAX_BLUR_SAMPLES);
  });

  it("draws the cached face once per sample with averaging alpha", () => {
    const ctx = makeContext();
    const face = document.createElement("canvas");
    const alphas: number[] = [];
    (ctx.drawImage as unknown as Mock).mockImplementation(() => alphas.push(ctx.globalAlpha));
    drawCachedWheel(ctx, {
      face,
      size: 300,
      angles: [0.1, 0.2, 0.3],
      settings: DEFAULT_SETTINGS,
    });
    expect(calls(ctx.drawImage).filter((c) => c[0] === face)).toHaveLength(3);
    expect(alphas).toEqual([1, 1 / 2, 1 / 3]);
    expect(ctx.globalAlpha).toBe(1);
  });
});

describe("pointer deflection", () => {
  it("rotates the pointer around its outer pivot when deflected", () => {
    const still = makeContext();
    drawCachedWheel(still, { face: document.createElement("canvas"), size: 300, angles: [0], settings: DEFAULT_SETTINGS });
    const pushed = makeContext();
    drawCachedWheel(pushed, {
      face: document.createElement("canvas"),
      size: 300,
      angles: [0],
      settings: DEFAULT_SETTINGS,
      pointerDeflection: 0.3,
    });
    expect(calls(pushed.rotate).some((c) => c[0] === -0.3)).toBe(true);
    expect(calls(still.rotate).some((c) => c[0] === -0.3)).toBe(false);
  });
});
