import { describe, expect, it } from "vitest";
import {
  createSpinId,
  getActiveEntries,
  getWeight,
  normalizeEntries,
  parseEntriesText,
  parseEntryLine,
  serializeEntries,
} from "./entries";

describe("normalizeEntries", () => {
  it("turns strings into entries with ids", () => {
    const entries = normalizeEntries(["Alice", "Bob"]);
    expect(entries.map((e) => e.label)).toEqual(["Alice", "Bob"]);
    expect(entries.every((e) => e.id.length > 0)).toBe(true);
  });

  it("generates the same ids for the same list every time", () => {
    expect(normalizeEntries(["Alice", "Bob", "Alice"])).toEqual(
      normalizeEntries(["Alice", "Bob", "Alice"]),
    );
  });

  it("gives repeated labels distinct ids", () => {
    const [first, second] = normalizeEntries(["Alice", "Alice"]);
    expect(first?.id).not.toBe(second?.id);
  });

  it("keeps an entry's id when another entry is added before it", () => {
    const before = normalizeEntries(["Bob"])[0];
    const after = normalizeEntries(["Alice", "Bob"])[1];
    expect(after?.id).toBe(before?.id);
  });

  it("keeps provided ids and other fields", () => {
    const meta = { userId: 42 };
    const [entry] = normalizeEntries([
      { id: "u42", label: "Carol", weight: 2, color: "#f00", meta, disabled: true },
    ]);
    expect(entry).toEqual({
      id: "u42",
      label: "Carol",
      weight: 2,
      color: "#f00",
      meta,
      disabled: true,
    });
  });

  it("makes duplicate provided ids unique", () => {
    const ids = normalizeEntries([
      { id: "x", label: "A" },
      { id: "x", label: "B" },
      { id: "x", label: "C" },
    ]).map((e) => e.id);
    expect(ids).toEqual(["x", "x-2", "x-3"]);
  });

  it("trims labels and drops empty ones", () => {
    const entries = normalizeEntries(["  Alice  ", "", "   ", { label: " " }]);
    expect(entries.map((e) => e.label)).toEqual(["Alice"]);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("removes invalid weight %s", (weight) => {
    const [entry] = normalizeEntries([{ label: "A", weight }]);
    expect(entry?.weight).toBeUndefined();
    expect(entry && getWeight(entry)).toBe(1);
  });

  it("does not mutate its input", () => {
    const input = [{ label: " A ", weight: -1 }];
    normalizeEntries(input);
    expect(input).toEqual([{ label: " A ", weight: -1 }]);
  });
});

describe("getActiveEntries", () => {
  it("excludes disabled entries and keeps order", () => {
    const entries = normalizeEntries(["A", { label: "B", disabled: true }, "C"]);
    expect(getActiveEntries(entries).map((e) => e.label)).toEqual(["A", "C"]);
  });
});

describe("parseEntryLine", () => {
  it.each([
    ["Alice", { label: "Alice" }],
    ["  Alice  ", { label: "Alice" }],
    ["Alice*3", { label: "Alice", weight: 3 }],
    ["Bob * 1.5", { label: "Bob", weight: 1.5 }],
    ["Carol*1", { label: "Carol" }],
    ["5*3", { label: "5", weight: 3 }],
    ["Alice*0", { label: "Alice*0" }],
    ["*3", { label: "*3" }],
    ["Top\\*3", { label: "Top*3" }],
    ["Top\\*3*2", { label: "Top*3", weight: 2 }],
    ["2*3 apples", { label: "2*3 apples" }],
  ])("parses %j", (line, expected) => {
    expect(parseEntryLine(line)).toEqual(expected);
  });

  it("returns null for blank lines", () => {
    expect(parseEntryLine("   ")).toBeNull();
  });
});

describe("parseEntriesText / serializeEntries", () => {
  it("parses one entry per line, ignoring blank lines and CRLF", () => {
    const entries = parseEntriesText("Alice*3\r\n\r\n  Bob \nCarol\n");
    expect(entries.map((e) => [e.label, getWeight(e)])).toEqual([
      ["Alice", 3],
      ["Bob", 1],
      ["Carol", 1],
    ]);
  });

  it("round-trips through the text format", () => {
    const text = "Alice*3\nBob\nTop\\*3\nTop\\*3*2\nAlice*0.5";
    expect(serializeEntries(parseEntriesText(text))).toBe(text);
  });
});

describe("createSpinId", () => {
  it("returns a different id each call", () => {
    expect(createSpinId()).not.toBe(createSpinId());
  });
});
