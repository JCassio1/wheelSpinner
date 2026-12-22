import { getWeight } from "./entries";
import type { EasingName, PointerPosition, WheelEntry } from "./types";

export const TAU = Math.PI * 2;

export type Slice = {
  entry: WheelEntry;
  index: number;
  startAngle: number;
  endAngle: number;
  centerAngle: number;
  sweep: number;
};

export function normalizeAngle(angle: number): number {
  const wrapped = angle % TAU;
  return wrapped < 0 ? wrapped + TAU : wrapped;
}

export function computeSlices(
  entries: readonly WheelEntry[],
  options: { equalSlices?: boolean } = {},
): Slice[] {
  if (entries.length === 0) return [];

  const sizes = entries.map((entry) => (options.equalSlices ? 1 : getWeight(entry)));
  const total = sizes.reduce((sum, size) => sum + size, 0);

  const slices: Slice[] = [];
  let start = 0;
  entries.forEach((entry, index) => {
    const sweep = ((sizes[index] ?? 0) / total) * TAU;
    const end = index === entries.length - 1 ? TAU : start + sweep;
    slices.push({
      entry,
      index,
      startAngle: start,
      endAngle: end,
      centerAngle: (start + end) / 2,
      sweep: end - start,
    });
    start = end;
  });

  return slices;
}

export const POINTER_ANGLES: Readonly<Record<PointerPosition, number>> = {
  right: 0,
  top: (3 * Math.PI) / 2,
};

export function getPointerAngle(position: PointerPosition): number {
  return POINTER_ANGLES[position] ?? 0;
}

export function getAngleAtPointer(rotation: number, pointerPosition: PointerPosition): number {
  return normalizeAngle(getPointerAngle(pointerPosition) - rotation);
}

export function findSliceIndexAtAngle(slices: readonly Slice[], angle: number): number {
  if (slices.length === 0) return -1;
  const target = normalizeAngle(angle);
  let low = 0;
  let high = slices.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    const slice = slices[mid];
    if (slice && target >= slice.endAngle) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function getIndexAtPointer(
  slices: readonly Slice[],
  rotation: number,
  pointerPosition: PointerPosition,
): number {
  return findSliceIndexAtAngle(slices, getAngleAtPointer(rotation, pointerPosition));
}

export function getSliceAtPointer(
  slices: readonly Slice[],
  rotation: number,
  pointerPosition: PointerPosition,
): Slice | undefined {
  return slices[getIndexAtPointer(slices, rotation, pointerPosition)];
}

export type RandomSource = () => number;

const TWO_POW_21 = 2 ** 21;
const TWO_POW_53 = 2 ** 53;

export const cryptoRandom: RandomSource = () => {
  const [high = 0, low = 0] = globalThis.crypto.getRandomValues(new Uint32Array(2));
  return (high * TWO_POW_21 + (low >>> 11)) / TWO_POW_53;
};

export function randomInt(maxExclusive: number, random: RandomSource = cryptoRandom): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`randomInt needs a positive integer, got ${maxExclusive}`);
  }
  return Math.min(maxExclusive - 1, Math.floor(random() * maxExclusive));
}

export function pickWeightedIndex(
  weights: readonly number[],
  random: RandomSource = cryptoRandom,
): number {
  const safe = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const total = safe.reduce((sum, w) => sum + w, 0);
  if (total <= 0) throw new RangeError("Cannot pick from an empty or zero-weight list");

  const target = random() * total;
  let cumulative = 0;
  let lastPositive = -1;
  for (let i = 0; i < safe.length; i++) {
    const weight = safe[i] ?? 0;
    if (weight <= 0) continue;
    cumulative += weight;
    lastPositive = i;
    if (target < cumulative) return i;
  }
  return lastPositive;
}

export function pickWeightedEntry(
  entries: readonly WheelEntry[],
  random: RandomSource = cryptoRandom,
): { entry: WheelEntry; index: number } {
  const index = pickWeightedIndex(entries.map(getWeight), random);
  const entry = entries[index];
  if (!entry) throw new RangeError("Cannot pick from an empty list");
  return { entry, index };
}

export type EasingFn = (t: number) => number;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

export const easeOutCubic: EasingFn = (t) => 1 - (1 - clamp01(t)) ** 3;

export const easeOutQuart: EasingFn = (t) => 1 - (1 - clamp01(t)) ** 4;

export function createEaseOutBack(overshoot = 1.70158): EasingFn {
  const c3 = overshoot + 1;
  return (t) => {
    const x = clamp01(t) - 1;
    return 1 + c3 * x ** 3 + overshoot * x ** 2;
  };
}

export const easeOutBack: EasingFn = createEaseOutBack();

export function easeOutBackPeak(overshoot: number): number {
  const c = Math.max(0, overshoot);
  return (4 * c ** 3) / (27 * (c + 1) ** 2);
}

export function solveBackOvershoot(peakFraction: number): number {
  if (!(peakFraction > 0)) return 0;
  let low = 0;
  let high = 1;
  while (easeOutBackPeak(high) < peakFraction && high < 1e6) high *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (easeOutBackPeak(mid) < peakFraction) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

export const FRICTION_DRAG = 2.2;

export function createFrictionEasing(drag: number): EasingFn {
  const k = Math.max(0, drag);
  if (k < 1e-6) return (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 2;
  const growth = Math.exp(k);
  const total = (growth - 1) / k - 1;
  return (t) => {
    const u = Math.min(1, Math.max(0, t));
    return ((growth * (1 - Math.exp(-k * u))) / k - u) / total;
  };
}

export const natural: EasingFn = createFrictionEasing(FRICTION_DRAG);

export const EASE_IN_FRACTION = 0.35;

export const easeInOutLanding: EasingFn = (t) => {
  const u = clamp01(t);
  return u + Math.sin(Math.PI * u) / Math.PI;
};

export function createEaseInOut(easeInFraction: number): EasingFn {
  const rho = Math.min(0.9, Math.max(0, easeInFraction));
  if (rho === 0) return easeInOutLanding;
  const easeInArea = (rho * 2) / Math.PI;
  const easeInDistance = easeInArea / (easeInArea + (1 - rho) / 2);
  return (t) => {
    const u = clamp01(t);
    if (u < rho) return easeInDistance * (1 - Math.cos((Math.PI * u) / (2 * rho)));
    return easeInDistance + (1 - easeInDistance) * easeInOutLanding((u - rho) / (1 - rho));
  };
}

export const easeInOut: EasingFn = createEaseInOut(EASE_IN_FRACTION);

export const EASINGS: Readonly<Record<EasingName, EasingFn>> = {
  easeInOut,
  natural,
  easeOutCubic,
  easeOutQuart,
  easeOutBack,
};

export function getEasing(name: EasingName): EasingFn {
  return EASINGS[name] ?? easeInOut;
}

export function createLandingEasing(
  name: EasingName,
  distance: number,
  maxOvershootAngle: number,
): EasingFn {
  if (name === "easeInOut") return easeInOutLanding;
  if (name !== "easeOutBack" || !(distance > 0)) return getEasing(name);
  return createEaseOutBack(solveBackOvershoot(Math.max(0, maxOvershootAngle) / distance));
}

export function getMaxOvershootAngle(slice: Pick<Slice, "sweep">): number {
  return Math.min(TAU / 24, slice.sweep * 0.5);
}

export const SLICE_MARGIN = 0.1;

export type TargetRotationOptions = {
  currentRotation: number;
  slice: Slice;
  pointerPosition: PointerPosition;
  minFullRotations: number;
  margin?: number;
  random?: RandomSource;
};

export type TargetRotation = {
  rotation: number;
  landingAngle: number;
  distance: number;
};

export function computeTargetRotation({
  currentRotation,
  slice,
  pointerPosition,
  minFullRotations,
  margin = SLICE_MARGIN,
  random = cryptoRandom,
}: TargetRotationOptions): TargetRotation {
  const safeMargin = Math.min(0.49, Math.max(0, margin));
  const offset = safeMargin + random() * (1 - 2 * safeMargin);
  const landingAngle = slice.startAngle + slice.sweep * offset;
  const turns = Math.max(0, Math.floor(minFullRotations));
  const delta = normalizeAngle(getPointerAngle(pointerPosition) - landingAngle - currentRotation);
  const distance = turns * TAU + delta;
  return { rotation: currentRotation + distance, landingAngle, distance };
}

export function getInitialSlope(easing: EasingFn): number {
  const step = 1e-6;
  return (easing(step) - easing(0)) / step;
}

export function getCruiseSpeed(
  settings: { spinDurationMs: number; minFullRotations: number },
  easing: EasingFn,
): number {
  const typicalDistance = Math.max(1, settings.minFullRotations) * TAU + Math.PI;
  return (getInitialSlope(easing) * typicalDistance) / Math.max(1, settings.spinDurationMs);
}

export function getRampDuration(spinDurationMs: number): number {
  return Math.min(600, Math.max(0, spinDurationMs) * 0.15);
}

export function getCruiseOffset(elapsedMs: number, speed: number, rampMs: number): number {
  const t = Math.max(0, elapsedMs);
  if (rampMs <= 0) return speed * t;
  if (t <= rampMs) return (speed * t * t) / (2 * rampMs);
  return (speed * rampMs) / 2 + speed * (t - rampMs);
}

export function getHandoffDuration(distance: number, speed: number, easing: EasingFn): number {
  if (!(speed > 0) || !(distance > 0)) return 0;
  return (getInitialSlope(easing) * distance) / speed;
}

export function getSpinUpDuration(spinDurationMs: number): number {
  return Math.min(160, Math.max(0, spinDurationMs) * 0.04);
}

export function createSpinUpProfile(landing: EasingFn, spinUpFraction: number): EasingFn {
  const rho = Math.min(0.5, Math.max(0, spinUpFraction));
  if (rho === 0) return landing;
  const slope = getInitialSlope(landing);
  const speed = slope / (1 - rho + (slope * rho) / 2);
  const rampEnd = (speed * rho) / 2;
  return (t) => {
    const u = Math.min(1, Math.max(0, t));
    if (u < rho) return (speed * u * u) / (2 * rho);
    return rampEnd + (1 - rampEnd) * landing((u - rho) / (1 - rho));
  };
}

export function createStandingStartEasing(
  name: EasingName,
  landing: EasingFn,
  durationMs: number,
): EasingFn {
  if (name === "easeInOut") return easeInOut;
  return createSpinUpProfile(landing, getSpinUpDuration(durationMs) / Math.max(1, durationMs));
}
