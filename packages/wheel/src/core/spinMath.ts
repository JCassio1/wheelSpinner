import { getWeight } from "./entries";
import type { EasingName, WheelEntry } from "./types";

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

export const EASINGS: Readonly<Record<EasingName, EasingFn>> = {
  easeOutCubic,
  easeOutQuart,
  easeOutBack,
};

export function getEasing(name: EasingName): EasingFn {
  return EASINGS[name] ?? easeOutCubic;
}
