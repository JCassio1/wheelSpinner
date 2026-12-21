import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import { applyEntriesText, getActiveEntries, serializeEntries } from "../core/entries";
import {
  hasDuplicateEntries,
  removeDuplicateEntries,
  shuffleEntries,
  sortEntries,
  type SortDirection,
} from "../core/listOps";
import type { WheelEntry } from "../core/types";

export const DEFAULT_COMMIT_DELAY_MS = 300;

export type EntriesEditorProps = {
  entries: readonly WheelEntry[];
  onChange: (entries: WheelEntry[]) => void;
  onUndo?: () => void;
  canUndo?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  label?: string;
  placeholder?: string;
  commitDelayMs?: number;
  rows?: number;
  className?: string;
};

const sameEntries = (a: readonly WheelEntry[], b: readonly WheelEntry[]) =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

const buttonClass =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-sm font-medium text-zinc-800 transition-colors " +
  "hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 " +
  "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent " +
  "dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800";

export function EntriesEditor({
  entries,
  onChange,
  onUndo,
  canUndo = false,
  disabled = false,
  readOnly = false,
  label = "Entries",
  placeholder = "One entry per line. Add *3 to make an entry three times as likely.",
  commitDelayMs = DEFAULT_COMMIT_DELAY_MS,
  rows = 10,
  className,
}: EntriesEditorProps) {
  const id = useId();
  const textareaId = `${id}-text`;
  const hintId = `${id}-hint`;
  const locked = disabled || readOnly;

  const [text, setText] = useState(() => serializeEntries(entries));
  const [pendingState, setPendingState] = useState(false);
  const textRef = useRef(text);
  const entriesRef = useRef(entries);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
    setPendingState(false);
  }, []);

  const commit = useCallback(() => {
    cancelPending();
    const next = applyEntriesText(textRef.current, entriesRef.current);
    if (sameEntries(next, entriesRef.current)) return;
    entriesRef.current = next;
    onChangeRef.current(next);
  }, [cancelPending]);

  useEffect(() => {
    entriesRef.current = entries;
    const shown = applyEntriesText(textRef.current, entries);
    if (sameEntries(shown, entries)) return;
    cancelPending();
    const serialized = serializeEntries(entries);
    textRef.current = serialized;
    setText(serialized);
  }, [entries, cancelPending]);

  useEffect(() => cancelPending, [cancelPending]);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      const value = event.target.value;
      textRef.current = value;
      setText(value);
      cancelPending();
      if (commitDelayMs <= 0) commit();
      else {
        timerRef.current = setTimeout(commit, commitDelayMs);
        setPendingState(true);
      }
    },
    [cancelPending, commit, commitDelayMs],
  );

  const apply = useCallback(
    (transform: (list: readonly WheelEntry[]) => WheelEntry[]) => {
      commit();
      const next = transform(entriesRef.current);
      if (sameEntries(next, entriesRef.current)) return;
      onChangeRef.current(next);
    },
    [commit],
  );

  const undo = useCallback(() => {
    if (timerRef.current !== null) {
      cancelPending();
      const serialized = serializeEntries(entriesRef.current);
      textRef.current = serialized;
      setText(serialized);
      return;
    }
    onUndo?.();
  }, [cancelPending, onUndo]);

  const sort = (direction: SortDirection) => apply((list) => sortEntries(list, direction));

  const activeCount = useMemo(() => getActiveEntries(entries).length, [entries]);
  const hiddenCount = entries.length - activeCount;
  const duplicates = useMemo(() => hasDuplicateEntries(entries), [entries]);
  const canReorder = !locked && entries.length > 1;

  return (
    <div className={["flex flex-col gap-2", className].filter(Boolean).join(" ")}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={textareaId} className="text-sm font-semibold">
          {label}
        </label>
        <span
          className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-semibold tabular-nums text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
          aria-label={`${activeCount} ${activeCount === 1 ? "entry" : "entries"} on the wheel`}
          data-testid="entries-count"
        >
          {activeCount}
          {hiddenCount > 0 ? ` (+${hiddenCount} off)` : ""}
        </span>
      </div>
      <div role="toolbar" aria-label={`${label} tools`} aria-controls={textareaId} className="flex flex-wrap gap-1.5">
        <button type="button" className={buttonClass} disabled={!canReorder} onClick={() => apply(shuffleEntries)}>
          Shuffle
        </button>
        <button type="button" className={buttonClass} disabled={!canReorder} onClick={() => sort("asc")}>
          Sort A→Z
        </button>
        <button type="button" className={buttonClass} disabled={!canReorder} onClick={() => sort("desc")}>
          Sort Z→A
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={locked || !duplicates}
          onClick={() => apply(removeDuplicateEntries)}
        >
          Remove duplicates
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={locked || entries.length === 0}
          onClick={() => apply(() => [])}
        >
          Clear
        </button>
        {onUndo ? (
          <button
            type="button"
            className={buttonClass}
            disabled={locked || (!canUndo && !pendingState)}
            onClick={undo}
          >
            Undo
          </button>
        ) : null}
      </div>
      <textarea
        id={textareaId}
        value={text}
        onChange={handleChange}
        onBlur={commit}
        readOnly={locked}
        aria-disabled={disabled || undefined}
        aria-describedby={hintId}
        placeholder={placeholder}
        rows={rows}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        wrap="off"
        className={
          "w-full resize-y rounded-md border border-zinc-300 bg-white px-3 py-2 font-mono text-sm leading-6 text-zinc-900 " +
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 " +
          "read-only:opacity-70 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        }
      />
      <p id={hintId} className="text-xs text-zinc-600 dark:text-zinc-400">
        One entry per line. Write <code>Alice*3</code> to make Alice three times as likely.
      </p>
    </div>
  );
}
