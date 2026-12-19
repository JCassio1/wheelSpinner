import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createSpinId, getActiveEntries, normalizeEntries } from "../core/entries";
import { mergeSettings } from "../core/settings";
import {
  computeSlices,
  computeTargetRotation,
  createLandingEasing,
  getIndexAtPointer,
  getMaxOvershootAngle,
  normalizeAngle,
  pickWeightedEntry,
  type Slice,
} from "../core/spinMath";
import type {
  SpinContext,
  SpinResult,
  SpinSource,
  WheelEntry,
  WheelEntryInput,
  WheelSettings,
  WheelSettingsInput,
} from "../core/types";
import { drawWheel } from "./drawWheel";
import { runAnimation, type AnimationHandle } from "./runAnimation";
import { useDevicePixelRatio } from "./useDevicePixelRatio";
import { useElementSize } from "./useElementSize";
import { useImages } from "./useImages";

export const REDUCED_MOTION_FADE_MS = 400;

export type WheelHandle = {
  spin(): Promise<SpinResult>;
  spinTo(entryId: string): Promise<SpinResult>;
  stop(): void;
  readonly isSpinning: boolean;
};

export type WheelProps = {
  entries: readonly WheelEntryInput[];
  settings?: WheelSettingsInput;
  controlled?: boolean;
  spinOnClick?: boolean;
  size?: number;
  className?: string;
  style?: CSSProperties;
  onSpinStart?: (context: SpinContext) => void;
  onSpinEnd?: (result: SpinResult) => void;
  onError?: (error: Error) => void;
};

type ActiveSpin = {
  promise: Promise<SpinResult>;
  abort: () => void;
};

export class SpinAbortedError extends Error {
  constructor() {
    super("Spin stopped");
    this.name = "AbortError";
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}

export const Wheel = forwardRef<WheelHandle, WheelProps>(function Wheel(
  {
    entries,
    settings,
    controlled = false,
    spinOnClick = true,
    size: fixedSize,
    className,
    style,
    onSpinStart,
    onSpinEnd,
    onError,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);
  const spinRef = useRef<ActiveSpin | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);

  const merged = useMemo(() => mergeSettings(settings), [settings]);
  const active = useMemo(() => getActiveEntries(normalizeEntries(entries)), [entries]);
  const slices = useMemo(
    () => computeSlices(active, { equalSlices: merged.equalSlices }),
    [active, merged.equalSlices],
  );

  const measuredSize = useElementSize(containerRef, fixedSize === undefined);
  const size = fixedSize ?? measuredSize;
  const pixelRatio = useDevicePixelRatio();

  const imageUrls = useMemo(
    () => [merged.centerImageUrl, ...active.map((entry) => entry.imageUrl)],
    [merged.centerImageUrl, active],
  );
  const images = useImages(imageUrls);

  const paint = useCallback(
    (slicesToDraw: readonly Slice[], rotation: number) => {
      const canvas = canvasRef.current;
      if (!canvas || size <= 0) return;
      const pixels = Math.round(size * pixelRatio);
      if (canvas.width !== pixels) canvas.width = pixels;
      if (canvas.height !== pixels) canvas.height = pixels;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      drawWheel(ctx, { slices: slicesToDraw, rotation, size, settings: merged, images });
    },
    [size, pixelRatio, merged, images],
  );

  const paintRef = useLatest(paint);
  const slicesRef = useLatest(slices);
  const activeRef = useLatest(active);
  const settingsRef = useLatest<WheelSettings>(merged);
  const controlledRef = useLatest(controlled);
  const callbacksRef = useLatest({ onSpinStart, onSpinEnd, onError });

  useEffect(() => {
    if (!spinRef.current) paint(slices, rotationRef.current);
  }, [paint, slices]);

  useEffect(
    () => () => {
      spinRef.current?.abort();
    },
    [],
  );

  const fail = useCallback(
    (error: Error): Promise<SpinResult> => {
      callbacksRef.current.onError?.(error);
      return Promise.reject(error);
    },
    [callbacksRef],
  );

  const startSpin = useCallback(
    (choose: (entries: WheelEntry[]) => { entry: WheelEntry; index: number } | Error, source: SpinSource) => {
      if (spinRef.current) return spinRef.current.promise;

      const spinEntries = activeRef.current;
      const spinSlices = slicesRef.current;
      const spinSettings = settingsRef.current;
      if (spinEntries.length === 0) return fail(new Error("There are no entries to spin"));

      const choice = choose(spinEntries);
      if (choice instanceof Error) return fail(choice);
      const slice = spinSlices[choice.index];
      if (!slice) return fail(new Error("The chosen entry is not on the wheel"));

      const spinId = createSpinId();
      const startedAt = Date.now();
      const fromRotation = normalizeAngle(rotationRef.current);
      rotationRef.current = fromRotation;

      const target = computeTargetRotation({
        currentRotation: fromRotation,
        slice,
        pointerPosition: spinSettings.pointerPosition,
        minFullRotations: spinSettings.minFullRotations,
      });

      let resolve: (result: SpinResult) => void = () => {};
      let reject: (error: Error) => void = () => {};
      const promise = new Promise<SpinResult>((res, rej) => {
        resolve = res;
        reject = rej;
      });

      let animation: AnimationHandle | null = null;
      const canvas = canvasRef.current;

      const finish = () => {
        spinRef.current = null;
        setIsSpinning(false);
        if (canvas) canvas.style.opacity = "";
      };

      const complete = () => {
        rotationRef.current = target.rotation;
        paintRef.current(spinSlices, target.rotation);
        finish();
        const landedIndex = getIndexAtPointer(spinSlices, target.rotation, spinSettings.pointerPosition);
        if (landedIndex !== choice.index) {
          const error = new Error("The wheel stopped on a different entry than the winner");
          callbacksRef.current.onError?.(error);
          reject(error);
          return;
        }
        const result: SpinResult = {
          winner: choice.entry,
          index: choice.index,
          spinId,
          startedAt,
          endedAt: Date.now(),
          source,
        };
        callbacksRef.current.onSpinEnd?.(result);
        resolve(result);
      };

      if (prefersReducedMotion()) {
        let swapped = false;
        animation = runAnimation({
          durationMs: REDUCED_MOTION_FADE_MS,
          onFrame: (progress) => {
            if (!swapped && progress >= 0.5) {
              swapped = true;
              rotationRef.current = target.rotation;
              paintRef.current(spinSlices, target.rotation);
            }
            if (canvas) canvas.style.opacity = String(Math.abs(1 - progress * 2));
          },
          onComplete: complete,
        });
      } else {
        const easing = createLandingEasing(
          spinSettings.easing,
          target.distance,
          getMaxOvershootAngle(slice),
        );
        animation = runAnimation({
          durationMs: spinSettings.spinDurationMs,
          onFrame: (progress) => {
            const rotation = fromRotation + target.distance * easing(progress);
            rotationRef.current = rotation;
            paintRef.current(spinSlices, rotation);
          },
          onComplete: complete,
        });
      }

      spinRef.current = {
        promise,
        abort: () => {
          animation?.cancel();
          finish();
          paintRef.current(slicesRef.current, rotationRef.current);
          reject(new SpinAbortedError());
        },
      };
      setIsSpinning(true);
      callbacksRef.current.onSpinStart?.({ spinId, entries: spinEntries });
      return promise;
    },
    [activeRef, slicesRef, settingsRef, paintRef, callbacksRef, fail],
  );

  const spin = useCallback(() => {
    if (spinRef.current) return spinRef.current.promise;
    if (controlledRef.current) {
      return fail(new Error("This wheel is controlled: use spinTo(entryId) to choose the winner"));
    }
    return startSpin((list) => pickWeightedEntry(list), "client-random");
  }, [controlledRef, fail, startSpin]);

  const spinTo = useCallback(
    (entryId: string) =>
      startSpin((list) => {
        const index = list.findIndex((entry) => entry.id === entryId);
        const entry = list[index];
        return entry ? { entry, index } : new Error(`No active entry with id "${entryId}"`);
      }, "controlled"),
    [startSpin],
  );

  const stop = useCallback(() => {
    spinRef.current?.abort();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      spin,
      spinTo,
      stop,
      get isSpinning() {
        return spinRef.current !== null;
      },
    }),
    [spin, spinTo, stop],
  );

  const handleClick = useCallback(() => {
    if (!spinOnClick || controlled) return;
    spin().catch(() => {});
  }, [spinOnClick, controlled, spin]);

  const label =
    active.length === 0
      ? "Empty wheel"
      : `Wheel with ${active.length} ${active.length === 1 ? "entry" : "entries"}`;
  const clickable = spinOnClick && !controlled && active.length > 0;

  return (
    <div
      ref={containerRef}
      className={className}
      aria-busy={isSpinning}
      style={{
        position: "relative",
        width: fixedSize ?? "100%",
        aspectRatio: "1 / 1",
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        onClick={handleClick}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          touchAction: "manipulation",
          cursor: clickable ? (isSpinning ? "progress" : "pointer") : "default",
        }}
      />
    </div>
  );
});
