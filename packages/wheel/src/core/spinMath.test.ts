import { describe, expect, it, vi } from "vitest";
import { normalizeEntries } from "./entries";
import {
  EASINGS,
  TAU,
  computeSlices,
  createEaseOutBack,
  cryptoRandom,
  easeOutBack,
  getEasing,
  normalizeAngle,
  pickWeightedEntry,
  pickWeightedIndex,
  randomInt,
  type RandomSource,
} from "./spinMath";

const sequence = (...values: number[]): RandomSource => {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
};

describe("normalizeAngle", () => {
  it.each([
    [0, 0],
    [Math.PI, Math.PI],
    [TAU, 0],
    [TAU + 1, 1],
    [-1, TAU - 1],
    [-TAU * 3 - 0.5, TAU - 0.5],
  ])("wraps %s into [0, 2π)", (input, expected) => {
    expect(normalizeAngle(input)).toBeCloseTo(expected, 12);
  });
});

describe("computeSlices", () => {
  it("returns no slices for no entries", () => {
    expect(computeSlices([])).toEqual([]);
  });

  it("gives a single entry the whole wheel", () => {
    const [slice] = computeSlices(normalizeEntries(["Solo"]));
    expect(slice?.startAngle).toBe(0);
    expect(slice?.endAngle).toBe(TAU);
  });

  it("sizes slices in proportion to weight", () => {
    const slices = computeSlices(
      normalizeEntries([
        { label: "A", weight: 1 },
        { label: "B", weight: 3 },
      ]),
    );
    expect(slices[0]?.sweep).toBeCloseTo(TAU / 4, 12);
    expect(slices[1]?.sweep).toBeCloseTo((TAU * 3) / 4, 12);
  });

  it("ignores weight when equalSlices is on", () => {
    const slices = computeSlices(
      normalizeEntries([
        { label: "A", weight: 1 },
        { label: "B", weight: 9 },
      ]),
      { equalSlices: true },
    );
    expect(slices.map((s) => s.sweep)).toEqual([Math.PI, Math.PI]);
  });

  it("tiles the circle with no gaps or overlaps", () => {
    const entries = normalizeEntries(
      Array.from({ length: 37 }, (_, i) => ({ label: `E${i}`, weight: (i % 5) + 0.3 })),
    );
    const slices = computeSlices(entries);
    expect(slices[0]?.startAngle).toBe(0);
    expect(slices.at(-1)?.endAngle).toBe(TAU);
    for (let i = 1; i < slices.length; i++) {
      expect(slices[i]?.startAngle).toBe(slices[i - 1]?.endAngle);
    }
    slices.forEach((s, i) => {
      expect(s.index).toBe(i);
      expect(s.entry).toBe(entries[i]);
      expect(s.centerAngle).toBeCloseTo((s.startAngle + s.endAngle) / 2, 12);
    });
  });
});

describe("cryptoRandom", () => {
  it("uses crypto.getRandomValues, not Math.random", () => {
    const cryptoSpy = vi.spyOn(globalThis.crypto, "getRandomValues");
    const mathSpy = vi.spyOn(Math, "random");
    cryptoRandom();
    expect(cryptoSpy).toHaveBeenCalled();
    expect(mathSpy).not.toHaveBeenCalled();
  });

  it("returns numbers in [0, 1)", () => {
    for (let i = 0; i < 1000; i++) {
      const value = cryptoRandom();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("randomInt", () => {
  it("maps the random source onto 0..max-1", () => {
    expect(randomInt(4, sequence(0))).toBe(0);
    expect(randomInt(4, sequence(0.5))).toBe(2);
    expect(randomInt(4, sequence(0.999999))).toBe(3);
  });

  it("rejects non-positive or fractional bounds", () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(2.5)).toThrow(RangeError);
  });
});

describe("pickWeightedIndex", () => {
  it("maps random values onto cumulative weight ranges", () => {
    const weights = [1, 2, 7];
    expect(pickWeightedIndex(weights, sequence(0))).toBe(0);
    expect(pickWeightedIndex(weights, sequence(0.099))).toBe(0);
    expect(pickWeightedIndex(weights, sequence(0.1))).toBe(1);
    expect(pickWeightedIndex(weights, sequence(0.299))).toBe(1);
    expect(pickWeightedIndex(weights, sequence(0.3))).toBe(2);
    expect(pickWeightedIndex(weights, sequence(0.9999999))).toBe(2);
  });

  it("never picks zero or invalid weights", () => {
    const weights = [0, 5, -1, Number.NaN, 0];
    for (const r of [0, 0.25, 0.5, 0.999999]) {
      expect(pickWeightedIndex(weights, sequence(r))).toBe(1);
    }
  });

  it("always picks the only entry", () => {
    expect(pickWeightedIndex([3], cryptoRandom)).toBe(0);
  });

  it("throws when nothing can be picked", () => {
    expect(() => pickWeightedIndex([])).toThrow(RangeError);
    expect(() => pickWeightedIndex([0, 0])).toThrow(RangeError);
  });

  it("matches the weights over many crypto-random picks", () => {
    const weights = [1, 2, 7];
    const total = 10;
    const samples = 100_000;
    const counts = [0, 0, 0];
    for (let i = 0; i < samples; i++) {
      const index = pickWeightedIndex(weights);
      counts[index] = (counts[index] ?? 0) + 1;
    }
    weights.forEach((weight, i) => {
      expect(Math.abs((counts[i] ?? 0) / samples - weight / total)).toBeLessThan(0.01);
    });
  });
});

describe("pickWeightedEntry", () => {
  it("returns the entry and its index, using entry weights", () => {
    const entries = normalizeEntries([
      { label: "A", weight: 1 },
      { label: "B", weight: 3 },
    ]);
    expect(pickWeightedEntry(entries, sequence(0.1))).toEqual({ entry: entries[0], index: 0 });
    expect(pickWeightedEntry(entries, sequence(0.3))).toEqual({ entry: entries[1], index: 1 });
  });

  it("treats entries without a weight as weight 1", () => {
    const entries = normalizeEntries(["A", "B"]);
    expect(pickWeightedEntry(entries, sequence(0.49)).index).toBe(0);
    expect(pickWeightedEntry(entries, sequence(0.5)).index).toBe(1);
  });

  it("throws for an empty list", () => {
    expect(() => pickWeightedEntry([])).toThrow(RangeError);
  });
});

describe("easings", () => {
  it.each(Object.entries(EASINGS))("%s starts at 0 and ends at 1", (_, easing) => {
    expect(easing(0)).toBeCloseTo(0, 12);
    expect(easing(1)).toBeCloseTo(1, 12);
  });

  it.each(Object.entries(EASINGS))("%s clamps t outside [0, 1]", (_, easing) => {
    expect(easing(-1)).toBeCloseTo(0, 12);
    expect(easing(2)).toBeCloseTo(1, 12);
  });

  it.each(["easeOutCubic", "easeOutQuart"] as const)(
    "%s only moves forward and decelerates",
    (name) => {
      const easing = EASINGS[name];
      let previous = 0;
      let previousStep = Number.POSITIVE_INFINITY;
      for (let i = 1; i <= 100; i++) {
        const value = easing(i / 100);
        const step = value - previous;
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThanOrEqual(previousStep + 1e-12);
        previous = value;
        previousStep = step;
      }
    },
  );

  it("easeOutBack overshoots past 1 before settling", () => {
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100)));
    expect(peak).toBeGreaterThan(1);
  });

  it("createEaseOutBack scales the overshoot", () => {
    const peakOf = (overshoot: number) =>
      Math.max(...Array.from({ length: 1001 }, (_, i) => createEaseOutBack(overshoot)(i / 1000)));
    expect(peakOf(0.5)).toBeLessThan(peakOf(1.70158));
    expect(peakOf(0)).toBeCloseTo(1, 12);
  });

  it("getEasing returns the named easing", () => {
    expect(getEasing("easeOutQuart")).toBe(EASINGS.easeOutQuart);
  });
});
