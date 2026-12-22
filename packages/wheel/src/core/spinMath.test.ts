import { describe, expect, it, vi } from "vitest";
import { normalizeEntries } from "./entries";
import type { PointerPosition } from "./types";
import {
  EASINGS,
  SLICE_MARGIN,
  TAU,
  computeSlices,
  computeTargetRotation,
  createEaseOutBack,
  createLandingEasing,
  createEaseInOut,
  createFrictionEasing,
  createStandingStartEasing,
  EASE_IN_FRACTION,
  easeInOut,
  easeInOutLanding,
  createSpinUpProfile,
  cryptoRandom,
  natural,
  easeOutBack,
  easeOutBackPeak,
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

const POINTERS: PointerPosition[] = ["right", "top"];

const weightedSlices = () =>
  computeSlices(
    normalizeEntries([
      { label: "A", weight: 1 },
      { label: "B", weight: 2 },
      { label: "C", weight: 1 },
    ]),
  );

describe("pointer angles", () => {
  it("places the right pointer at 3 o'clock and the top pointer at 12 o'clock", () => {
    expect(getPointerAngle("right")).toBe(0);
    expect(Math.cos(getPointerAngle("top"))).toBeCloseTo(0, 12);
    expect(Math.sin(getPointerAngle("top"))).toBeCloseTo(-1, 12);
  });

  it("reads the wheel angle under the pointer after rotating", () => {
    expect(getAngleAtPointer(0, "right")).toBe(0);
    expect(getAngleAtPointer(Math.PI / 2, "right")).toBeCloseTo((3 * Math.PI) / 2, 12);
    expect(getAngleAtPointer(0, "top")).toBeCloseTo((3 * Math.PI) / 2, 12);
    expect(getAngleAtPointer(-Math.PI / 2, "top")).toBeCloseTo(0, 12);
  });
});

describe("findSliceIndexAtAngle", () => {
  it("returns -1 when there are no slices", () => {
    expect(findSliceIndexAtAngle([], 1)).toBe(-1);
  });

  it("finds the slice containing an angle, start inclusive and end exclusive", () => {
    const slices = weightedSlices();
    expect(findSliceIndexAtAngle(slices, 0)).toBe(0);
    expect(findSliceIndexAtAngle(slices, Math.PI / 2 - 1e-9)).toBe(0);
    expect(findSliceIndexAtAngle(slices, Math.PI / 2)).toBe(1);
    expect(findSliceIndexAtAngle(slices, Math.PI)).toBe(1);
    expect(findSliceIndexAtAngle(slices, (3 * Math.PI) / 2)).toBe(2);
    expect(findSliceIndexAtAngle(slices, TAU - 1e-9)).toBe(2);
    expect(findSliceIndexAtAngle(slices, TAU)).toBe(0);
    expect(findSliceIndexAtAngle(slices, -0.1)).toBe(2);
  });

  it("agrees with a linear scan on a large wheel", () => {
    const slices = computeSlices(
      normalizeEntries(Array.from({ length: 1500 }, (_, i) => ({ label: `E${i}`, weight: (i % 7) + 1 }))),
    );
    for (let i = 0; i < 2000; i++) {
      const angle = cryptoRandom() * TAU;
      const expected = slices.findIndex((s) => angle >= s.startAngle && angle < s.endAngle);
      expect(findSliceIndexAtAngle(slices, angle)).toBe(expected);
    }
  });
});

describe("getIndexAtPointer", () => {
  it.each(POINTERS)("finds the slice whose centre is rotated to the %s pointer", (pointer) => {
    const slices = weightedSlices();
    for (const slice of slices) {
      const rotation = getPointerAngle(pointer) - slice.centerAngle;
      expect(getIndexAtPointer(slices, rotation, pointer)).toBe(slice.index);
      expect(getIndexAtPointer(slices, rotation + TAU * 7, pointer)).toBe(slice.index);
      expect(getSliceAtPointer(slices, rotation, pointer)).toBe(slice);
    }
  });

  it("returns -1 and undefined for an empty wheel", () => {
    expect(getIndexAtPointer([], 1, "right")).toBe(-1);
    expect(getSliceAtPointer([], 1, "top")).toBeUndefined();
  });
});

describe("computeTargetRotation", () => {
  it.each(POINTERS)("lands the chosen slice under the %s pointer", (pointer) => {
    const slices = weightedSlices();
    for (const slice of slices) {
      const { rotation } = computeTargetRotation({
        currentRotation: 1.234,
        slice,
        pointerPosition: pointer,
        minFullRotations: 5,
      });
      expect(getIndexAtPointer(slices, rotation, pointer)).toBe(slice.index);
    }
  });

  it("adds the full rotations plus less than one extra turn", () => {
    const slice = weightedSlices()[1];
    if (!slice) throw new Error("missing slice");
    for (const currentRotation of [0, 2.5, -4, 100]) {
      const { rotation, distance } = computeTargetRotation({
        currentRotation,
        slice,
        pointerPosition: "right",
        minFullRotations: 5,
      });
      expect(rotation).toBeCloseTo(currentRotation + distance, 9);
      expect(distance).toBeGreaterThanOrEqual(5 * TAU);
      expect(distance).toBeLessThan(6 * TAU);
    }
  });

  it("maps the random offset across the slice inside the margins", () => {
    const slice = weightedSlices()[1];
    if (!slice) throw new Error("missing slice");
    const at = (r: number) =>
      computeTargetRotation({
        currentRotation: 0,
        slice,
        pointerPosition: "right",
        minFullRotations: 1,
        random: () => r,
      }).landingAngle;
    expect(at(0)).toBeCloseTo(slice.startAngle + slice.sweep * SLICE_MARGIN, 12);
    expect(at(0.5)).toBeCloseTo(slice.centerAngle, 12);
    expect(at(0.9999999)).toBeCloseTo(slice.endAngle - slice.sweep * SLICE_MARGIN, 6);
  });

  it("does not always land dead centre", () => {
    const slice = weightedSlices()[0];
    if (!slice) throw new Error("missing slice");
    const angles = new Set(
      Array.from({ length: 20 }, () =>
        computeTargetRotation({ currentRotation: 0, slice, pointerPosition: "top", minFullRotations: 3 })
          .landingAngle.toFixed(6),
      ),
    );
    expect(angles.size).toBeGreaterThan(1);
  });

  it.each(POINTERS)(
    "never lands within 10%% of a slice boundary (%s pointer, random wheels)",
    (pointer) => {
      for (let wheel = 0; wheel < 50; wheel++) {
        const count = 1 + randomInt(40);
        const slices = computeSlices(
          normalizeEntries(
            Array.from({ length: count }, (_, i) => ({ label: `E${i}`, weight: 0.2 + cryptoRandom() * 5 })),
          ),
          { equalSlices: wheel % 2 === 0 },
        );
        let currentRotation = cryptoRandom() * 50 - 25;
        for (let spin = 0; spin < 20; spin++) {
          const slice = slices[randomInt(slices.length)];
          if (!slice) throw new Error("missing slice");
          const { rotation } = computeTargetRotation({
            currentRotation,
            slice,
            pointerPosition: pointer,
            minFullRotations: 5,
          });
          const angle = getAngleAtPointer(rotation, pointer);
          const landed = slices[findSliceIndexAtAngle(slices, angle)];
          expect(landed?.index).toBe(slice.index);
          const fromStart = normalizeAngle(angle - slice.startAngle);
          const fromEnd = slice.sweep - fromStart;
          const minGap = slice.sweep * SLICE_MARGIN - 1e-9;
          expect(fromStart).toBeGreaterThanOrEqual(minGap);
          expect(fromEnd).toBeGreaterThanOrEqual(minGap);
          currentRotation = rotation;
        }
      }
    },
  );

  it.each(POINTERS)("round-trips index → rotation → index for every slice (%s pointer)", (pointer) => {
    const slices = computeSlices(
      normalizeEntries(Array.from({ length: 1000 }, (_, i) => ({ label: `E${i}`, weight: (i % 3) + 1 }))),
    );
    let currentRotation = 0;
    for (const slice of slices) {
      const { rotation } = computeTargetRotation({
        currentRotation,
        slice,
        pointerPosition: pointer,
        minFullRotations: 5,
      });
      expect(getIndexAtPointer(slices, rotation, pointer)).toBe(slice.index);
      currentRotation = rotation;
    }
  });

  it("gives a single entry the whole wheel and still keeps the margin", () => {
    const [slice] = computeSlices(normalizeEntries(["Solo"]));
    if (!slice) throw new Error("missing slice");
    const { landingAngle } = computeTargetRotation({
      currentRotation: 0,
      slice,
      pointerPosition: "right",
      minFullRotations: 5,
    });
    expect(landingAngle).toBeGreaterThanOrEqual(TAU * SLICE_MARGIN);
    expect(landingAngle).toBeLessThanOrEqual(TAU * (1 - SLICE_MARGIN));
  });
});

describe("landing easing", () => {
  const peakOf = (fn: (t: number) => number) =>
    Math.max(...Array.from({ length: 4001 }, (_, i) => fn(i / 4000)));

  it("matches the closed-form easeOutBack peak", () => {
    expect(1 + easeOutBackPeak(1.70158)).toBeCloseTo(peakOf(easeOutBack), 4);
  });

  it("solves the overshoot constant for a wanted peak", () => {
    for (const fraction of [0.001, 0.01, 0.1, 0.5]) {
      expect(easeOutBackPeak(solveBackOvershoot(fraction))).toBeCloseTo(fraction, 9);
    }
    expect(solveBackOvershoot(0)).toBe(0);
    expect(solveBackOvershoot(Number.NaN)).toBe(0);
  });

  it("limits the back overshoot to the given angle", () => {
    const distance = 5 * TAU + 1;
    const maxOvershoot = 0.2;
    const easing = createLandingEasing("easeOutBack", distance, maxOvershoot);
    const overshootAngle = (peakOf(easing) - 1) * distance;
    expect(overshootAngle).toBeGreaterThan(0);
    expect(overshootAngle).toBeLessThanOrEqual(maxOvershoot + 1e-3);
    expect(easing(1)).toBeCloseTo(1, 12);
  });

  it("returns the plain easing for non-back curves", () => {
    expect(createLandingEasing("easeOutQuart", 10, 1)).toBe(EASINGS.easeOutQuart);
  });

  it("caps overshoot at 15 degrees or half the slice", () => {
    expect(getMaxOvershootAngle({ sweep: TAU })).toBeCloseTo(TAU / 24, 12);
    expect(getMaxOvershootAngle({ sweep: 0.1 })).toBeCloseTo(0.05, 12);
  });
});

describe("cruise and handoff", () => {
  it("measures the starting slope of each easing", () => {
    expect(getInitialSlope(EASINGS.easeOutCubic)).toBeCloseTo(3, 3);
    expect(getInitialSlope(EASINGS.easeOutQuart)).toBeCloseTo(4, 3);
    expect(getInitialSlope(createEaseOutBack(0.5))).toBeCloseTo(3.5, 3);
  });

  it("cruises at the opening speed of a normal spin", () => {
    const settings = { spinDurationMs: 5000, minFullRotations: 5 };
    const speed = getCruiseSpeed(settings, EASINGS.easeOutCubic);
    expect(speed).toBeCloseTo((3 * (5 * TAU + Math.PI)) / 5000, 4);
  });

  it("ramps up smoothly, then moves at constant speed", () => {
    const speed = 0.01;
    const ramp = 400;
    expect(getCruiseOffset(0, speed, ramp)).toBe(0);
    expect(getCruiseOffset(200, speed, ramp)).toBeCloseTo(0.5, 12);
    expect(getCruiseOffset(400, speed, ramp)).toBeCloseTo(2, 12);
    expect(getCruiseOffset(1400, speed, ramp)).toBeCloseTo(12, 12);
    const velocity = (t: number) => (getCruiseOffset(t + 0.01, speed, ramp) - getCruiseOffset(t, speed, ramp)) / 0.01;
    expect(velocity(100)).toBeLessThan(velocity(300));
    expect(velocity(500)).toBeCloseTo(speed, 6);
    expect(velocity(5000)).toBeCloseTo(speed, 6);
    expect(getCruiseOffset(100, speed, 0)).toBeCloseTo(1, 12);
  });

  it("caps the ramp at 600 ms", () => {
    expect(getRampDuration(1000)).toBe(150);
    expect(getRampDuration(30000)).toBe(600);
  });

  it("chooses a landing duration whose opening speed matches the cruise speed", () => {
    for (const name of ["easeOutCubic", "easeOutQuart", "easeOutBack"] as const) {
      const distance = 5 * TAU + 2;
      const easing = createLandingEasing(name, distance, 0.2);
      const speed = 0.0123;
      const duration = getHandoffDuration(distance, speed, easing);
      const h = 1e-6;
      const openingSpeed = (distance * (easing(h) - easing(0))) / (h * duration);
      expect(openingSpeed).toBeCloseTo(speed, 6);
    }
    expect(getHandoffDuration(10, 0, EASINGS.easeOutCubic)).toBe(0);
  });
});

describe("spin-up profile", () => {
  const derivative = (fn: (t: number) => number, t: number) => (fn(t + 1e-6) - fn(t - 1e-6)) / 2e-6;

  it.each(["easeInOut", "natural", "easeOutCubic", "easeOutQuart", "easeOutBack"] as const)(
    "starts at rest, ends at 1 and has no jump in speed (%s)",
    (name) => {
      const landing = createLandingEasing(name, 5 * TAU, 0.2);
      const rho = 0.08;
      const profile = createSpinUpProfile(landing, rho);
      expect(profile(0)).toBe(0);
      expect(profile(1)).toBeCloseTo(1, 12);
      expect(derivative(profile, 1e-5)).toBeLessThan(0.01);
      expect(derivative(profile, rho - 1e-4)).toBeCloseTo(derivative(profile, rho + 1e-4), 2);
    },
  );

  it("accelerates during spin-up, then only slows down", () => {
    const profile = createSpinUpProfile(EASINGS.easeOutCubic, 0.1);
    const speeds = Array.from({ length: 99 }, (_, i) => derivative(profile, (i + 1) / 100));
    const peak = speeds.indexOf(Math.max(...speeds));
    expect(peak).toBeGreaterThanOrEqual(8);
    expect(peak).toBeLessThanOrEqual(11);
    speeds.slice(peak + 1).forEach((s, i) => expect(s).toBeLessThanOrEqual((speeds[peak + i] ?? 0) + 1e-6));
  });

  it("has a lower top speed than the plain easing", () => {
    const plainPeak = derivative(EASINGS.easeOutCubic, 1e-5);
    const profile = createSpinUpProfile(EASINGS.easeOutCubic, 0.08);
    const peak = Math.max(...Array.from({ length: 200 }, (_, i) => derivative(profile, (i + 0.5) / 200)));
    expect(peak).toBeLessThan(plainPeak);
  });

  it("returns the landing easing unchanged when there is no spin-up", () => {
    expect(createSpinUpProfile(EASINGS.easeOutQuart, 0)).toBe(EASINGS.easeOutQuart);
  });

  it("keeps spin-up short", () => {
    expect(getSpinUpDuration(1000)).toBe(40);
    expect(getSpinUpDuration(30000)).toBe(160);
  });
});

describe("natural easing", () => {
  const speedAt = (fn: (t: number) => number, t: number) => (fn(t + 1e-6) - fn(t - 1e-6)) / 2e-6;

  it("goes from 0 to 1", () => {
    expect(getEasing("natural")).toBe(natural);
    expect(natural(0)).toBe(0);
    expect(natural(1)).toBeCloseTo(1, 12);
    expect(natural(-1)).toBe(0);
    expect(natural(2)).toBeCloseTo(1, 12);
  });

  it("only ever slows down", () => {
    const speeds = Array.from({ length: 99 }, (_, i) => speedAt(natural, (i + 1) / 100));
    speeds.slice(1).forEach((s, i) => expect(s).toBeLessThan(speeds[i] ?? Infinity));
  });

  it("comes to a firm stop instead of creeping in like a cubic curve", () => {
    const tailNatural = speedAt(natural, 0.9) / speedAt(natural, 0.5);
    const tailCubic = speedAt(EASINGS.easeOutCubic, 0.9) / speedAt(EASINGS.easeOutCubic, 0.5);
    expect(tailNatural).toBeGreaterThan(tailCubic);
    expect(speedAt(natural, 1 - 1e-5)).toBeLessThan(1e-3);
    expect(speedAt(natural, 0.98) / speedAt(natural, 0.96)).toBeGreaterThan(0.45);
    expect(speedAt(EASINGS.easeOutCubic, 0.98) / speedAt(EASINGS.easeOutCubic, 0.96)).toBeLessThan(0.3);
  });

  it("falls back to constant friction without drag", () => {
    const friction = createFrictionEasing(0);
    expect(friction(0.5)).toBeCloseTo(0.75, 12);
  });
});

describe("ease in, ease out", () => {
  const speedAt = (fn: (t: number) => number, t: number) => (fn(t + 1e-6) - fn(t - 1e-6)) / 2e-6;

  it("starts and ends at rest", () => {
    expect(speedAt(easeInOut, 1e-4)).toBeLessThan(0.01);
    expect(speedAt(easeInOut, 1 - 1e-4)).toBeLessThan(0.01);
  });

  it("speeds up to one smooth peak, then slows down for longer", () => {
    const speeds = Array.from({ length: 199 }, (_, i) => speedAt(easeInOut, (i + 1) / 200));
    const peak = speeds.indexOf(Math.max(...speeds));
    expect((peak + 1) / 200).toBeCloseTo(EASE_IN_FRACTION, 1);
    speeds.slice(1, peak + 1).forEach((s, i) => expect(s).toBeGreaterThan((speeds[i] ?? 0) - 1e-6));
    speeds.slice(peak + 1).forEach((s, i) => expect(s).toBeLessThan((speeds[peak + i] ?? 0) + 1e-6));
    const jumps = speeds.slice(1).map((s, i) => Math.abs(s - (speeds[i] ?? 0)));
    expect(Math.max(...jumps)).toBeLessThan(0.05);
  });

  it("uses only the slowing half when the wheel is already moving", () => {
    expect(createLandingEasing("easeInOut", 5 * TAU, 0.2)).toBe(easeInOutLanding);
    expect(getInitialSlope(easeInOutLanding)).toBeCloseTo(2, 3);
    expect(createEaseInOut(0)).toBe(easeInOutLanding);
  });

  it("gives a full ease-in from a standing start, and a short flick to the other motions", () => {
    expect(createStandingStartEasing("easeInOut", easeInOutLanding, 4000)).toBe(easeInOut);
    const flick = createStandingStartEasing("natural", natural, 4000);
    expect(flick(0.1)).toBeGreaterThan(easeInOut(0.1) * 2);
  });
});
