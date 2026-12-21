import { cryptoRandom, randomInt, type RandomSource } from "./spinMath";
import type { WheelEntry } from "./types";

export type SortDirection = "asc" | "desc";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function shuffleEntries<T>(list: readonly T[], random: RandomSource = cryptoRandom): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, random);
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

export function sortEntries(list: readonly WheelEntry[], direction: SortDirection = "asc"): WheelEntry[] {
  const sign = direction === "desc" ? -1 : 1;
  return [...list].sort((a, b) => sign * collator.compare(a.label, b.label));
}

export function duplicateKey(label: string): string {
  return label.trim().toLocaleLowerCase();
}

export function removeDuplicateEntries(list: readonly WheelEntry[]): WheelEntry[] {
  const seen = new Set<string>();
  return list.filter((entry) => {
    const key = duplicateKey(entry.label);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function hasDuplicateEntries(list: readonly WheelEntry[]): boolean {
  return removeDuplicateEntries(list).length !== list.length;
}
