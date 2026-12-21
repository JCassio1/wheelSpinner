import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { SpinResult, WheelEntry } from "../core/types";
import { buttonClass, cx, focusRing } from "./styles";

export type WinnerModalProps = {
  result: SpinResult | null;
  onClose: () => void;
  onRemove?: (entry: WheelEntry) => void;
  title?: string;
  className?: string;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useBackgroundLock(overlay: HTMLElement | null) {
  useEffect(() => {
    if (!overlay) return;
    const body = overlay.ownerDocument.body;
    const locked: Element[] = [];
    for (const child of Array.from(body.children)) {
      if (child === overlay || child.hasAttribute("inert")) continue;
      child.setAttribute("inert", "");
      locked.push(child);
    }
    const overflow = body.style.overflow;
    body.style.overflow = "hidden";
    return () => {
      for (const child of locked) child.removeAttribute("inert");
      body.style.overflow = overflow;
    };
  }, [overlay]);
}

function ModalContent({ result, onClose, onRemove, title, className }: WinnerModalProps & { result: SpinResult }) {
  const id = useId();
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useBackgroundLock(overlay);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => {
      cancelAnimationFrame(frame);
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  const { winner } = result;

  return (
    <div
      ref={setOverlay}
      className={cx(
        "fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 transition-opacity duration-200 motion-reduce:transition-none",
        visible ? "opacity-100" : "opacity-0",
      )}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
      onKeyDown={onKeyDown}
      data-testid="winner-overlay"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-winner`}
        className={cx(
          "w-full max-w-sm rounded-2xl bg-white p-6 text-center text-zinc-900 shadow-2xl transition-transform duration-200",
          "motion-reduce:transition-none dark:bg-zinc-900 dark:text-zinc-100 dark:ring-1 dark:ring-zinc-700",
          visible ? "scale-100" : "scale-95",
          className,
        )}
      >
        <h2 id={`${id}-title`} className="text-sm font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
          {title}
        </h2>
        {winner.imageUrl ? (
          <img src={winner.imageUrl} alt="" className="mx-auto mt-4 size-20 rounded-full object-cover" />
        ) : null}
        <p id={`${id}-winner`} className="mt-3 text-3xl font-bold break-words">
          {winner.color ? (
            <span
              aria-hidden="true"
              className="mr-2 inline-block size-4 rounded-full align-middle"
              style={{ backgroundColor: winner.color }}
            />
          ) : null}
          {winner.label}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          {onRemove ? (
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                onRemove(winner);
                onCloseRef.current();
              }}
            >
              Remove
            </button>
          ) : null}
          <button
            ref={closeRef}
            type="button"
            className={cx(
              "rounded-md bg-zinc-900 px-4 py-1 text-sm font-medium text-white hover:bg-zinc-700",
              "dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300",
              focusRing,
            )}
            onClick={() => onCloseRef.current()}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function WinnerModal({ result, title = "We have a winner!", ...rest }: WinnerModalProps) {
  if (!result || typeof document === "undefined") return null;
  return createPortal(<ModalContent key={result.spinId} result={result} title={title} {...rest} />, document.body);
}
