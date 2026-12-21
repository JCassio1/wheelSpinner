import { useEffect, useId, useRef, useState } from "react";
import type { SpinResult } from "../core/types";
import { buttonClass, cx } from "./styles";

export type ResultsPanelProps = {
  history: readonly SpinResult[];
  onClear?: () => void;
  title?: string;
  emptyText?: string;
  formatTime?: (timestamp: number) => string;
  className?: string;
};

export const COPY_FEEDBACK_MS = 2000;

const defaultFormatTime = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function formatResultsText(history: readonly SpinResult[]): string {
  return history.map((result) => result.winner.label).join("\n");
}

export function ResultsPanel({
  history,
  onClear,
  title = "Results",
  emptyText = "No spins yet.",
  formatTime = defaultFormatTime,
  className,
}: ResultsPanelProps) {
  const id = useId();
  const [feedback, setFeedback] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const showFeedback = (message: string) => {
    setFeedback(message);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setFeedback(""), COPY_FEEDBACK_MS);
  };

  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(formatResultsText(history));
      showFeedback("Copied");
    } catch {
      showFeedback("Could not copy");
    }
  };

  return (
    <section aria-labelledby={`${id}-title`} className={cx("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-sm font-semibold">
          {title}{" "}
          <span className="font-normal tabular-nums text-zinc-600 dark:text-zinc-400">({history.length})</span>
        </h2>
        <div className="flex items-center gap-1.5">
          <span role="status" className="text-xs text-zinc-600 dark:text-zinc-400">
            {feedback}
          </span>
          <button type="button" className={buttonClass} disabled={history.length === 0} onClick={() => void copy()}>
            Copy
          </button>
          {onClear ? (
            <button type="button" className={buttonClass} disabled={history.length === 0} onClick={onClear}>
              Clear
            </button>
          ) : null}
        </div>
      </div>
      {history.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{emptyText}</p>
      ) : (
        <ol className="flex max-h-60 flex-col overflow-auto rounded-md border border-zinc-200 text-sm dark:border-zinc-800">
          {history.map((result, index) => (
            <li
              key={result.spinId}
              className="flex items-center gap-3 border-b border-zinc-200 px-3 py-1.5 last:border-b-0 dark:border-zinc-800"
            >
              <span className="w-8 shrink-0 tabular-nums text-zinc-500">{history.length - index}.</span>
              <span className="min-w-0 flex-1 truncate font-medium">{result.winner.label}</span>
              <time
                dateTime={new Date(result.endedAt).toISOString()}
                className="shrink-0 tabular-nums text-zinc-600 dark:text-zinc-400"
              >
                {formatTime(result.endedAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
