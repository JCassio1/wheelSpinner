import { describe, expect, it } from "vitest";
import { normalizeEntries } from "./entries";
import {
  hasDuplicateEntries,
  removeDuplicateEntries,
  shuffleEntries,
  sortEntries,
} from "./listOps";

const labels = (list: { label: string }[]) => list.map((e) => e.label);

describe("shuffleEntries", () => {
  it("keeps every item exactly once and does not mutate the input", () => {
    const input = Array.from({ length: 50 }, (_, i) => i);
    const copy = [...input];
    const shuffled = shuffleEntries(input);
    expect(input).toEqual(copy);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(copy);
  });

  it("follows Fisher–Yates for a known random sequence", () => {
    const values = [0, 0, 0];
    let i = 0;
    const random = () => values[i++] ?? 0;
    expect(shuffleEntries(["a", "b", "c", "d"], random)).toEqual(["b", "c", "d", "a"]);
  });

  it("puts each item in each position about equally often", () => {
    const counts = [0, 0, 0, 0];
    const runs = 20000;
    for (let r = 0; r < runs; r++) {
      const first = shuffleEntries([0, 1, 2, 3])[0] ?? 0;
      counts[first] = (counts[first] ?? 0) + 1;
    }
    counts.forEach((c) => expect(Math.abs(c / runs - 0.25)).toBeLessThan(0.02));
  });

  it("handles empty and single lists", () => {
    expect(shuffleEntries([])).toEqual([]);
    expect(shuffleEntries(["x"])).toEqual(["x"]);
  });
});

describe("sortEntries", () => {
  const list = normalizeEntries(["banana", "Apple", "item 10", "item 2", "cherry"]);

  it("sorts A→Z ignoring case and with natural numbers", () => {
    expect(labels(sortEntries(list))).toEqual(["Apple", "banana", "cherry", "item 2", "item 10"]);
  });

  it("sorts Z→A", () => {
    expect(labels(sortEntries(list, "desc"))).toEqual([
      "item 10",
      "item 2",
      "cherry",
      "banana",
      "Apple",
    ]);
  });

  it("keeps ids attached to their labels", () => {
    const sorted = sortEntries(list);
    sorted.forEach((entry) => expect(list.find((e) => e.id === entry.id)?.label).toBe(entry.label));
  });
});

describe("removeDuplicateEntries", () => {
  it("keeps the first of each label, ignoring case and spaces", () => {
    const list = normalizeEntries(["Alice", "bob", "ALICE", "Bob ", "Carol"]);
    expect(labels(removeDuplicateEntries(list))).toEqual(["Alice", "bob", "Carol"]);
    expect(hasDuplicateEntries(list)).toBe(true);
    expect(hasDuplicateEntries(removeDuplicateEntries(list))).toBe(false);
  });
});
