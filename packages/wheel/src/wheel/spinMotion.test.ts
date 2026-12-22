import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeEntries } from "../core/entries";
import { DEFAULT_SETTINGS } from "../core/settings";
import { computeSlices, getIndexAtPointer } from "../core/spinMath";
import type { EasingName } from "../core/types";
import { COAST_MS, REDUCED_MOTION_FADE_MS, SpinMotion } from "./spinMotion";

const slices = computeSlices(normalizeEntries(["A", "B", "C", "D", "E"]));

const create = (overrides: { reducedMotion?: boolean; easing?: EasingName } = {}) => {
  const rotations: number[] = [];
  const opacities: number[] = [];
  const motion = new SpinMotion({
    from: 0,
    slices,
    settings: { ...DEFAULT_SETTINGS, spinDurationMs: 3000, easing: overrides.easing ?? "easeOutCubic" },
    reducedMotion: overrides.reducedMotion ?? false,
    onRotate: (r) => rotations.push(r),
    onFade: (o) => opacities.push(o),
  });
  return { motion, rotations, opacities };
};

const steps = (values: number[]) => values.slice(1).map((v, i) => v - (values[i] ?? 0));

describe("SpinMotion", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lands from rest on the chosen slice", async () => {
    const { motion } = create();
    const landed = motion.land(3);
    vi.advanceTimersByTime(3200);
    const rotation = await landed;
    expect(getIndexAtPointer(slices, rotation, "right")).toBe(3);
    expect(motion.currentRotation).toBe(rotation);
  });

  it("keeps spinning at a steady speed while waiting", () => {
    const { motion, rotations } = create();
    motion.startCruise();
    vi.advanceTimersByTime(5000);
    const late = steps(rotations.slice(-60));
    const average = late.reduce((a, b) => a + b, 0) / late.length;
    late.forEach((step) => expect(step).toBeCloseTo(average, 6));
    expect(average).toBeGreaterThan(0);
    motion.cancel();
  });

  it.each(["easeInOut", "natural", "easeOutCubic", "easeOutQuart", "easeOutBack"] as const)(
    "hands off from cruising to landing without a jump in speed (%s)",
    async (easing) => {
      const { motion, rotations } = create({ easing });
      motion.startCruise();
      vi.advanceTimersByTime(2000);
      const cruiseStep = steps(rotations).at(-1) ?? 0;
      const handoffIndex = rotations.length;
      const landed = motion.land(1);
      vi.advanceTimersByTime(10000);
      const rotation = await landed;
      const around = steps(rotations.slice(handoffIndex - 3, handoffIndex + 3));
      around.forEach((step) => expect(Math.abs(step - cruiseStep)).toBeLessThan(cruiseStep * 0.05));
      expect(getIndexAtPointer(slices, rotation, "right")).toBe(1);
    },
  );

  it("finishes the speed-up before landing when the answer comes early", async () => {
    const { motion, rotations } = create();
    motion.startCruise();
    const landed = motion.land(2);
    vi.advanceTimersByTime(10000);
    const rotation = await landed;
    const speeds = steps(rotations);
    const peak = speeds.indexOf(Math.max(...speeds));
    expect(speeds.slice(0, peak).every((s, i) => i === 0 || s >= (speeds[i - 1] ?? 0) - 1e-9)).toBe(true);
    expect(getIndexAtPointer(slices, rotation, "right")).toBe(2);
  });

  it("coasts to a gentle stop", async () => {
    const { motion, rotations } = create();
    motion.startCruise();
    vi.advanceTimersByTime(1500);
    const stopped = motion.coastToStop();
    const from = rotations.length;
    vi.advanceTimersByTime(COAST_MS + 100);
    await stopped;
    const coast = steps(rotations.slice(from - 1));
    expect(coast.every((s) => s >= 0)).toBe(true);
    expect(coast.at(-1)).toBeLessThan((coast[0] ?? 0) * 0.05);
  });

  it("stops moving when cancelled and never resolves the landing", async () => {
    const { motion, rotations } = create();
    const onLanded = vi.fn();
    void motion.land(0).then(onLanded);
    vi.advanceTimersByTime(500);
    motion.cancel();
    const count = rotations.length;
    vi.advanceTimersByTime(5000);
    await Promise.resolve();
    expect(rotations).toHaveLength(count);
    expect(onLanded).not.toHaveBeenCalled();
  });

  it("fades instead of spinning when reduced motion is on", async () => {
    const { motion, rotations, opacities } = create({ reducedMotion: true });
    motion.startCruise();
    vi.advanceTimersByTime(1000);
    expect(rotations).toHaveLength(0);
    const landed = motion.land(4);
    vi.advanceTimersByTime(REDUCED_MOTION_FADE_MS + 50);
    const rotation = await landed;
    expect(rotations).toHaveLength(1);
    expect(Math.min(...opacities)).toBeLessThan(0.1);
    expect(opacities.at(-1)).toBe(1);
    expect(getIndexAtPointer(slices, rotation, "right")).toBe(4);
  });
});
