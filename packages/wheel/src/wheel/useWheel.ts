import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { getActiveEntries, normalizeEntries } from "../core/entries";
import {
  removeDuplicateEntries,
  shuffleEntries,
  sortEntries,
  type SortDirection,
} from "../core/listOps";
import { mergeSettings } from "../core/settings";
import type {
  SpinContext,
  SpinResult,
  WheelEntry,
  WheelEntryInput,
  WheelSettings,
  WheelSettingsInput,
} from "../core/types";
import {
  clearWheelState,
  DEFAULT_STORAGE_KEY,
  loadWheelState,
  MAX_HISTORY,
  saveWheelState,
} from "./storage";
import type { RequestWinner, WheelHandle } from "./Wheel";

export const MAX_UNDO = 50;

export type WheelController = {
  spin(): Promise<SpinResult>;
  spinTo(entryId: string): Promise<SpinResult>;
  stop(): void;
  setEntries(entries: readonly WheelEntryInput[]): void;
  shuffle(): void;
  sort(direction?: SortDirection): void;
  reset(): void;
  readonly isSpinning: boolean;
};

export type UseWheelOptions = {
  entries?: readonly WheelEntryInput[];
  settings?: WheelSettingsInput;
  controlled?: boolean;
  requestWinner?: RequestWinner;
  requestTimeoutMs?: number;
  persist?: boolean;
  storageKey?: string;
  onSpinStart?: (context: SpinContext) => void;
  onSpinEnd?: (result: SpinResult) => void;
  onError?: (error: Error) => void;
  onEntriesChange?: (entries: WheelEntry[]) => void;
  onSettingsChange?: (settings: WheelSettings) => void;
  onWinnerRemoved?: (entry: WheelEntry) => void;
};

export type WheelBindings = {
  ref: RefObject<WheelHandle | null>;
  entries: WheelEntry[];
  settings: WheelSettings;
  controlled?: boolean;
  requestWinner?: RequestWinner;
  requestTimeoutMs?: number;
  beforeSpin: () => WheelEntry[] | void;
  onSpinStart: (context: SpinContext) => void;
  onSpinEnd: (result: SpinResult) => void;
  onError: (error: Error) => void;
  onSpinningChange: (spinning: boolean) => void;
};

export type UseWheelResult = {
  entries: WheelEntry[];
  activeEntries: WheelEntry[];
  settings: WheelSettings;
  history: SpinResult[];
  lastResult: SpinResult | null;
  winner: SpinResult | null;
  isSpinning: boolean;
  canUndo: boolean;
  setEntries(entries: readonly WheelEntryInput[]): void;
  updateSettings(patch: WheelSettingsInput): void;
  shuffle(): void;
  sort(direction?: SortDirection): void;
  removeDuplicates(): void;
  clearEntries(): void;
  removeEntry(entryId: string): WheelEntry | undefined;
  removeWinner(entryId: string): WheelEntry | undefined;
  undo(): void;
  clearHistory(): void;
  dismissWinner(): void;
  reset(): void;
  spin(): Promise<SpinResult>;
  spinTo(entryId: string): Promise<SpinResult>;
  stop(): void;
  controller: WheelController;
  wheelProps: WheelBindings;
};

type EntriesState = { entries: WheelEntry[]; past: WheelEntry[][] };

function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

const sameList = (a: readonly WheelEntry[], b: readonly WheelEntry[]) =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

export function useWheel(options: UseWheelOptions = {}): UseWheelResult {
  const {
    entries: entriesProp,
    settings: settingsProp,
    controlled,
    requestWinner,
    requestTimeoutMs,
    persist = true,
    storageKey = DEFAULT_STORAGE_KEY,
  } = options;

  const wheelRef = useRef<WheelHandle | null>(null);
  const callbacksRef = useLatest(options);

  const propEntries = useMemo(() => normalizeEntries(entriesProp ?? []), [entriesProp]);
  const propEntriesKey = useMemo(() => JSON.stringify(propEntries), [propEntries]);
  const propSettingsKey = useMemo(() => JSON.stringify(settingsProp ?? {}), [settingsProp]);

  const [state, setState] = useState<EntriesState>(() => ({ entries: propEntries, past: [] }));
  const [settings, setSettings] = useState<WheelSettings>(() => mergeSettings(settingsProp));
  const [history, setHistory] = useState<SpinResult[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<SpinResult | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const stateRef = useRef(state);
  const pendingRemovalRef = useRef<string | null>(null);
  const settingsRef = useRef(settings);
  const initialRef = useLatest({ entries: propEntries, settingsInput: settingsProp });

  const commitEntries = useCallback(
    (next: WheelEntry[], { undoable = true, notify = true } = {}) => {
      const current = stateRef.current;
      if (sameList(current.entries, next)) return;
      const updated: EntriesState = {
        entries: next,
        past: undoable ? [...current.past, current.entries].slice(-MAX_UNDO) : current.past,
      };
      stateRef.current = updated;
      setState(updated);
      if (notify) callbacksRef.current.onEntriesChange?.(next);
    },
    [callbacksRef],
  );

  const commitSettings = useCallback(
    (next: WheelSettings, notify = true) => {
      settingsRef.current = next;
      setSettings(next);
      if (notify) callbacksRef.current.onSettingsChange?.(next);
    },
    [callbacksRef],
  );

  const applyDuplicatePolicy = useCallback(
    (list: WheelEntry[]) =>
      settingsRef.current.allowDuplicates ? list : removeDuplicateEntries(list),
    [],
  );

  useEffect(() => {
    let entries = stateRef.current.entries;
    let loadedSettings = settingsRef.current;
    if (persist) {
      const stored = loadWheelState(storageKey);
      if (stored?.settings) {
        const { spinDurationMs, minFullRotations } = initialRef.current.settingsInput ?? {};
        loadedSettings = mergeSettings({ spinDurationMs, minFullRotations }, stored.settings);
      }
      if (stored?.entries) entries = stored.entries;
      if (stored?.history) setHistory(stored.history);
    }
    if (loadedSettings !== settingsRef.current) commitSettings(loadedSettings, false);
    if (loadedSettings.shuffleOnLoad) entries = shuffleEntries(entries);
    if (entries !== stateRef.current.entries) {
      const next = { entries, past: [] };
      stateRef.current = next;
      setState(next);
    }
    setHydrated(true);
  }, [persist, storageKey, commitSettings, initialRef]);

  const appliedEntriesKey = useRef(propEntriesKey);
  useEffect(() => {
    if (appliedEntriesKey.current === propEntriesKey) return;
    appliedEntriesKey.current = propEntriesKey;
    commitEntries(applyDuplicatePolicy(JSON.parse(propEntriesKey) as WheelEntry[]), { notify: false });
  }, [propEntriesKey, commitEntries, applyDuplicatePolicy]);

  const appliedSettingsKey = useRef(propSettingsKey);
  useEffect(() => {
    if (appliedSettingsKey.current === propSettingsKey) return;
    appliedSettingsKey.current = propSettingsKey;
    commitSettings(
      mergeSettings(JSON.parse(propSettingsKey) as WheelSettingsInput, settingsRef.current),
      false,
    );
  }, [propSettingsKey, commitSettings]);

  useEffect(() => {
    if (!hydrated || !persist) return;
    saveWheelState(storageKey, { entries: state.entries, settings, history });
  }, [hydrated, persist, storageKey, state.entries, settings, history]);

  const setEntries = useCallback(
    (input: readonly WheelEntryInput[]) => commitEntries(applyDuplicatePolicy(normalizeEntries(input))),
    [commitEntries, applyDuplicatePolicy],
  );

  const updateSettings = useCallback(
    (patch: WheelSettingsInput) => {
      const next = mergeSettings(patch, settingsRef.current);
      commitSettings(next);
      if (patch.allowDuplicates === false) {
        commitEntries(removeDuplicateEntries(stateRef.current.entries));
      }
    },
    [commitSettings, commitEntries],
  );

  const shuffle = useCallback(
    () => commitEntries(shuffleEntries(stateRef.current.entries)),
    [commitEntries],
  );

  const sort = useCallback(
    (direction: SortDirection = "asc") => commitEntries(sortEntries(stateRef.current.entries, direction)),
    [commitEntries],
  );

  const removeDuplicates = useCallback(
    () => commitEntries(removeDuplicateEntries(stateRef.current.entries)),
    [commitEntries],
  );

  const clearEntries = useCallback(() => commitEntries([]), [commitEntries]);

  const removeEntry = useCallback(
    (entryId: string) => {
      const entry = stateRef.current.entries.find((e) => e.id === entryId);
      if (entry) commitEntries(stateRef.current.entries.filter((e) => e.id !== entryId));
      return entry;
    },
    [commitEntries],
  );

  const removeWinner = useCallback(
    (entryId: string) => {
      const entry = removeEntry(entryId);
      if (entry) callbacksRef.current.onWinnerRemoved?.(entry);
      return entry;
    },
    [removeEntry, callbacksRef],
  );

  const undo = useCallback(() => {
    const current = stateRef.current;
    const previous = current.past.at(-1);
    if (!previous) return;
    const updated = { entries: previous, past: current.past.slice(0, -1) };
    stateRef.current = updated;
    setState(updated);
    callbacksRef.current.onEntriesChange?.(previous);
  }, [callbacksRef]);

  const clearHistory = useCallback(() => setHistory([]), []);

  const reset = useCallback(() => {
    wheelRef.current?.returnToIdle();
    const initial = initialRef.current;
    const nextSettings = mergeSettings(initial.settingsInput);
    commitSettings(nextSettings);
    const updated = { entries: initial.entries, past: [] };
    stateRef.current = updated;
    setState(updated);
    callbacksRef.current.onEntriesChange?.(initial.entries);
    setHistory([]);
    setWinner(null);
    pendingRemovalRef.current = null;
    if (persist) clearWheelState(storageKey);
  }, [initialRef, commitSettings, callbacksRef, persist, storageKey]);

  const missingWheel = () => Promise.reject(new Error("The wheel is not mounted"));
  const spin = useCallback(() => wheelRef.current?.spin() ?? missingWheel(), []);
  const spinTo = useCallback(
    (entryId: string) => wheelRef.current?.spinTo(entryId) ?? missingWheel(),
    [],
  );
  const stop = useCallback(() => wheelRef.current?.stop(), []);

  const handleSpinEnd = useCallback(
    (result: SpinResult) => {
      setHistory((previous) => [result, ...previous].slice(0, MAX_HISTORY));
      pendingRemovalRef.current = result.winner.id;
      if (settingsRef.current.showWinnerModal) setWinner(result);
      callbacksRef.current.onSpinEnd?.(result);
    },
    [callbacksRef],
  );

  const renderedEntriesRef = useLatest(state.entries);
  const beforeSpin = useCallback((): WheelEntry[] | void => {
    const pending = pendingRemovalRef.current;
    pendingRemovalRef.current = null;
    if (pending && settingsRef.current.autoRemoveWinner) removeWinner(pending);
    const { entries } = stateRef.current;
    if (entries !== renderedEntriesRef.current) return entries;
  }, [removeWinner, renderedEntriesRef]);

  const handleSpinStart = useCallback(
    (context: SpinContext) => {
      setWinner(null);
      callbacksRef.current.onSpinStart?.(context);
    },
    [callbacksRef],
  );

  const dismissWinner = useCallback(() => setWinner(null), []);

  const handleError = useCallback(
    (error: Error) => callbacksRef.current.onError?.(error),
    [callbacksRef],
  );

  const controller = useMemo<WheelController>(
    () => ({
      spin,
      spinTo,
      stop,
      setEntries,
      shuffle,
      sort,
      reset,
      get isSpinning() {
        return wheelRef.current?.isSpinning ?? false;
      },
    }),
    [spin, spinTo, stop, setEntries, shuffle, sort, reset],
  );

  const activeEntries = useMemo(() => getActiveEntries(state.entries), [state.entries]);

  const wheelProps = useMemo<WheelBindings>(
    () => ({
      ref: wheelRef,
      entries: state.entries,
      settings,
      controlled,
      requestWinner,
      requestTimeoutMs,
      beforeSpin,
      onSpinStart: handleSpinStart,
      onSpinEnd: handleSpinEnd,
      onError: handleError,
      onSpinningChange: setIsSpinning,
    }),
    [
      state.entries,
      settings,
      controlled,
      requestWinner,
      requestTimeoutMs,
      beforeSpin,
      handleSpinStart,
      handleSpinEnd,
      handleError,
    ],
  );

  return {
    entries: state.entries,
    activeEntries,
    settings,
    history,
    lastResult: history[0] ?? null,
    winner,
    isSpinning,
    canUndo: state.past.length > 0,
    setEntries,
    updateSettings,
    shuffle,
    sort,
    removeDuplicates,
    clearEntries,
    removeEntry,
    removeWinner,
    undo,
    clearHistory,
    dismissWinner,
    reset,
    spin,
    spinTo,
    stop,
    controller,
    wheelProps,
  };
}
