import type { WheelEntry, WheelEntryInput } from "./types";

export const DEFAULT_WEIGHT = 1;

export function isValidWeight(weight: unknown): weight is number {
  return typeof weight === "number" && Number.isFinite(weight) && weight > 0;
}

export function getWeight(entry: Pick<WheelEntry, "weight">): number {
  return isValidWeight(entry.weight) ? entry.weight : DEFAULT_WEIGHT;
}

export function getActiveEntries(entries: readonly WheelEntry[]): WheelEntry[] {
  return entries.filter((entry) => !entry.disabled);
}

function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeEntries(inputs: readonly WheelEntryInput[]): WheelEntry[] {
  const usedIds = new Set<string>();
  const labelRepeats = new Map<string, number>();
  const result: WheelEntry[] = [];

  const reserve = (base: string): string => {
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);
    return id;
  };

  for (const input of inputs) {
    const { id: givenId, ...rest } = typeof input === "string" ? { label: input } : input;
    const label = String(rest.label ?? "").trim();
    if (label === "") continue;

    const entry: WheelEntry = { ...rest, id: "", label };
    if (entry.weight !== undefined && !isValidWeight(entry.weight)) delete entry.weight;

    const trimmedId = typeof givenId === "string" ? givenId.trim() : "";
    if (trimmedId !== "") {
      entry.id = reserve(trimmedId);
    } else {
      const repeat = labelRepeats.get(label) ?? 0;
      labelRepeats.set(label, repeat + 1);
      entry.id = reserve(`e-${hashString(label)}-${repeat}`);
    }

    result.push(entry);
  }

  return result;
}

export function createSpinId(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const WEIGHT_SUFFIX = /(?<!\\)\*\s*(\d+(?:\.\d+)?)$/;
const ESCAPED_WEIGHT_SUFFIX = /\\\*(\s*\d+(?:\.\d+)?)$/;
const LOOKS_WEIGHTED = /\*(\s*\d+(?:\.\d+)?)$/;

export function parseEntryLine(line: string): { label: string; weight?: number } | null {
  const text = line.trim();
  if (text === "") return null;

  const match = WEIGHT_SUFFIX.exec(text);
  if (match?.[1] !== undefined) {
    const weight = Number(match[1]);
    const label = text.slice(0, match.index).trim().replace(ESCAPED_WEIGHT_SUFFIX, "*$1");
    if (label !== "" && isValidWeight(weight)) {
      return weight === DEFAULT_WEIGHT ? { label } : { label, weight };
    }
    return { label: text };
  }

  return { label: text.replace(ESCAPED_WEIGHT_SUFFIX, "*$1") };
}

export function parseEntriesText(text: string): WheelEntry[] {
  const inputs: WheelEntryInput[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseEntryLine(line);
    if (parsed) inputs.push(parsed);
  }
  return normalizeEntries(inputs);
}

export function serializeEntries(entries: readonly WheelEntry[]): string {
  return entries
    .map((entry) => {
      const label = entry.label.replace(LOOKS_WEIGHTED, "\\*$1");
      const weight = getWeight(entry);
      return weight === DEFAULT_WEIGHT ? label : `${label}*${weight}`;
    })
    .join("\n");
}

export function applyEntriesText(text: string, previous: readonly WheelEntry[]): WheelEntry[] {
  const pool = new Map<string, WheelEntry[]>();
  for (const entry of previous) {
    const list = pool.get(entry.label);
    if (list) list.push(entry);
    else pool.set(entry.label, [entry]);
  }
  const inputs: WheelEntryInput[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseEntryLine(line);
    if (!parsed) continue;
    const match = pool.get(parsed.label)?.shift();
    if (match) {
      const { weight: _weight, ...rest } = match;
      inputs.push(parsed.weight === undefined ? rest : { ...rest, weight: parsed.weight });
    } else {
      inputs.push(parsed);
    }
  }
  return normalizeEntries(inputs);
}
