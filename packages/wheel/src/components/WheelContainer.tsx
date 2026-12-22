import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { SpinResult } from "../core/types";
import { useWheel, type UseWheelOptions, type WheelController } from "../wheel/useWheel";
import { Wheel } from "../wheel/Wheel";
import { EntriesEditor } from "./EntriesEditor";
import { ResultsPanel } from "./ResultsPanel";
import { SettingsPanel, type SettingsPanelSection } from "./SettingsPanel";
import { cx, focusRing } from "./styles";
import { WinnerModal } from "./WinnerModal";

export type WheelContainerProps = UseWheelOptions & {
  readOnly?: boolean;
  spinOnClick?: boolean;
  idleSpin?: boolean;
  clickPrompt?: string | null;
  spinShortcut?: boolean;
  settingsSections?: readonly SettingsPanelSection[];
  className?: string;
};

type Status = { kind: "ready" | "spinning" | "stopped" | "failed" } | { kind: "won"; result: SpinResult };

const READY: Status = { kind: "ready" };

const mountedContainers = new Set<HTMLElement>();

function getStatusText(status: Status, isEmpty: boolean): string {
  if (status.kind === "spinning") return "Spinning…";
  if (status.kind === "won") return `Winner: ${status.result.winner.label}`;
  if (isEmpty) return "Add at least one entry to spin.";
  if (status.kind === "failed") return "The spin didn't work. Please try again.";
  return status.kind === "stopped" ? "Spin stopped." : "";
}

function useSpinShortcut(root: HTMLElement | null, enabled: boolean, onSpin: () => void) {
  const onSpinRef = useRef(onSpin);
  useEffect(() => {
    onSpinRef.current = onSpin;
  }, [onSpin]);

  useEffect(() => {
    if (!root || !enabled) return;
    mountedContainers.add(root);
    const page = root.ownerDocument;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
      if (event.repeat || event.defaultPrevented) return;
      const inside = event.target instanceof Node && root.contains(event.target);
      const nothingFocused = event.target === page.body && mountedContainers.size === 1;
      if (!inside && !nothingFocused) return;
      event.preventDefault();
      onSpinRef.current();
    };
    page.addEventListener("keydown", onKeyDown);
    return () => {
      mountedContainers.delete(root);
      page.removeEventListener("keydown", onKeyDown);
    };
  }, [root, enabled]);
}

export const WheelContainer = forwardRef<WheelController, WheelContainerProps>(function WheelContainer(
  {
    readOnly = false,
    spinOnClick = true,
    idleSpin,
    clickPrompt,
    spinShortcut = true,
    settingsSections,
    className,
    ...options
  },
  ref,
) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<Status>(READY);

  const wheel = useWheel({
    ...options,
    onSpinStart: (context) => {
      setStatus({ kind: "spinning" });
      options.onSpinStart?.(context);
    },
    onSpinEnd: (result) => {
      setStatus({ kind: "won", result });
      options.onSpinEnd?.(result);
    },
    onError: (error) => {
      setStatus({ kind: "failed" });
      options.onError?.(error);
    },
  });

  const { controller, wheelProps, isSpinning } = wheel;
  const reportSpinning = wheelProps.onSpinningChange;
  const handleSpinningChange = useCallback(
    (spinning: boolean) => {
      reportSpinning(spinning);
      if (!spinning) setStatus((current) => (current.kind === "spinning" ? { kind: "stopped" } : current));
    },
    [reportSpinning],
  );

  const handle = useMemo<WheelController>(
    () => ({
      spin: controller.spin,
      spinTo: controller.spinTo,
      stop: controller.stop,
      setEntries: controller.setEntries,
      shuffle: controller.shuffle,
      sort: controller.sort,
      reset: () => {
        setStatus(READY);
        controller.reset();
      },
      get isSpinning() {
        return controller.isSpinning;
      },
    }),
    [controller],
  );
  useImperativeHandle(ref, () => handle, [handle]);

  const isEmpty = wheel.activeEntries.length === 0;
  const canStartSpin = !options.controlled || Boolean(options.requestWinner);

  const startSpin = () => {
    if (controller.isSpinning) return;
    controller.spin().catch(() => {});
  };
  useSpinShortcut(root, spinShortcut && canStartSpin, startSpin);

  const statusText = getStatusText(status, isEmpty);

  return (
    <div ref={setRoot} className={cx("@container w-full", className)}>
      <div
        className={cx(
          "grid items-start gap-6",
          !readOnly && "@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @3xl:gap-8",
        )}
      >
        <div className="flex min-w-0 flex-col items-center gap-3">
          <Wheel
            {...wheelProps}
            spinOnClick={spinOnClick}
            idleSpin={idleSpin}
            clickPrompt={clickPrompt}
            onSpinningChange={handleSpinningChange}
          />
          {canStartSpin ? (
            <button
              type="button"
              aria-label={isSpinning ? "Spinning" : "Spin the wheel"}
              aria-keyshortcuts={spinShortcut ? "Control+Enter Meta+Enter" : undefined}
              aria-disabled={isSpinning || undefined}
              disabled={isEmpty && !isSpinning}
              onClick={startSpin}
              className={cx(
                "rounded-lg bg-zinc-900 px-8 py-2.5 text-base font-semibold text-white transition-colors hover:bg-zinc-700",
                "disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:cursor-progress aria-disabled:opacity-60",
                "dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300",
                readOnly && "sr-only focus-visible:not-sr-only focus-visible:px-8 focus-visible:py-2.5",
                focusRing,
              )}
            >
              {isSpinning ? "Spinning…" : "Spin"}
            </button>
          ) : null}
          <p
            role="status"
            className={cx(
              "min-h-7 max-w-full text-center text-lg font-medium break-words",
              readOnly && status.kind !== "failed" && "sr-only",
            )}
          >
            {statusText}
          </p>
        </div>
        {readOnly ? null : (
          <div className="flex min-w-0 flex-col gap-6">
            <EntriesEditor
              entries={wheel.entries}
              onChange={wheel.setEntries}
              onUndo={wheel.undo}
              canUndo={wheel.canUndo}
              disabled={isSpinning}
            />
            <ResultsPanel history={wheel.history} onClear={wheel.clearHistory} />
            <details>
              <summary className={cx("w-fit cursor-pointer rounded-sm text-sm font-semibold", focusRing)}>
                Settings
              </summary>
              <SettingsPanel
                className="mt-3"
                settings={wheel.settings}
                onChange={wheel.updateSettings}
                disabled={isSpinning}
                sections={settingsSections}
              />
            </details>
          </div>
        )}
      </div>
      <WinnerModal
        result={wheel.winner}
        onClose={wheel.dismissWinner}
        onRemove={readOnly ? undefined : (entry) => wheel.removeWinner(entry.id)}
      />
    </div>
  );
});
