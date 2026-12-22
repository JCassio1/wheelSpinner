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
  getIndexAtPointer,
  normalizeAngle,
  pickWeightedEntry,
  TAU,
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
import { Celebration } from "./celebration";
import { ClickPrompt } from "./ClickPrompt";
import { getKickStrength, PointerSpring } from "./pointerSpring";
import { drawCachedWheel, drawWheel, drawWheelFace, getBlurAngles } from "./drawWheel";
import { now, runFrameLoop, type FrameLoopHandle } from "./frameLoop";
import { SoundPlayer } from "./soundPlayer";
import { SpinMotion } from "./spinMotion";
import { useDevicePixelRatio } from "./useDevicePixelRatio";
import { useElementSize } from "./useElementSize";
import { useImages } from "./useImages";

export { REDUCED_MOTION_FADE_MS } from "./spinMotion";

export const DEFAULT_REQUEST_TIMEOUT_MS = 8000;
export const DEFAULT_CLICK_PROMPT = "Click to spin";
export const IDLE_TURN_MS = 24000;
export const IDLE_RAMP_MS = 800;
const MAX_IDLE_FRAME_MS = 100;

export type RequestWinner = (context: SpinContext) => Promise<string>;

export type WheelHandle = {
  spin(): Promise<SpinResult>;
  spinTo(entryId: string): Promise<SpinResult>;
  stop(): void;
  returnToIdle(): void;
  readonly isSpinning: boolean;
};

export type WheelProps = {
  entries: readonly WheelEntryInput[];
  settings?: WheelSettingsInput;
  controlled?: boolean;
  requestWinner?: RequestWinner;
  requestTimeoutMs?: number;
  spinOnClick?: boolean;
  idleSpin?: boolean;
  clickPrompt?: string | null;
  size?: number;
  className?: string;
  style?: CSSProperties;
  beforeSpin?: () => readonly WheelEntryInput[] | void;
  onSpinStart?: (context: SpinContext) => void;
  onSpinEnd?: (result: SpinResult) => void;
  onError?: (error: Error) => void;
  onSpinningChange?: (spinning: boolean) => void;
};

type ActiveSpin = {
  promise: Promise<SpinResult>;
  abort: () => void;
};

type Choice = { entry: WheelEntry; index: number };

type FaceCache = {
  canvas: HTMLCanvasElement;
  slices: readonly Slice[];
  settings: WheelSettings;
  images: ReadonlyMap<string, CanvasImageSource>;
  size: number;
  pixelRatio: number;
};

export class SpinAbortedError extends Error {
  constructor() {
    super("Spin stopped");
    this.name = "AbortError";
  }
}

export class RequestWinnerTimeoutError extends Error {
  constructor(ms: number) {
    super(`requestWinner did not answer within ${ms} ms`);
    this.name = "TimeoutError";
  }
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function findChoice(entries: readonly WheelEntry[], entryId: string): Choice | Error {
  const index = entries.findIndex((entry) => entry.id === entryId);
  const entry = entries[index];
  return entry ? { entry, index } : new Error(`No active entry with id "${entryId}"`);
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
    requestWinner,
    requestTimeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    spinOnClick = true,
    idleSpin = true,
    clickPrompt = DEFAULT_CLICK_PROMPT,
    size: fixedSize,
    className,
    style,
    beforeSpin,
    onSpinStart,
    onSpinEnd,
    onError,
    onSpinningChange,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);
  const spinRef = useRef<ActiveSpin | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isWaiting, setIsWaiting] = useState(true);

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

  const faceRef = useRef<FaceCache | null>(null);
  const pointerRef = useRef(new PointerSpring());
  const settleRef = useRef<FrameLoopHandle | null>(null);
  const idleRef = useRef<FrameLoopHandle | null>(null);
  const lastPaintedRef = useRef<number | null>(null);

  const getFace = useCallback(
    (slicesToDraw: readonly Slice[]): HTMLCanvasElement | null => {
      const cached = faceRef.current;
      if (
        cached &&
        cached.slices === slicesToDraw &&
        cached.settings === merged &&
        cached.images === images &&
        cached.size === size &&
        cached.pixelRatio === pixelRatio
      ) {
        return cached.canvas;
      }
      if (typeof document === "undefined") return null;
      const canvas = cached?.canvas ?? document.createElement("canvas");
      const pixels = Math.round(size * pixelRatio);
      canvas.width = pixels;
      canvas.height = pixels;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, size, size);
      drawWheelFace(ctx, { slices: slicesToDraw, size, settings: merged, images });
      faceRef.current = { canvas, slices: slicesToDraw, settings: merged, images, size, pixelRatio };
      return canvas;
    },
    [merged, images, size, pixelRatio],
  );

  const paint = useCallback(
    (slicesToDraw: readonly Slice[], rotation: number, blur = false) => {
      const canvas = canvasRef.current;
      if (!canvas || size <= 0) return;
      const pixels = Math.round(size * pixelRatio);
      if (canvas.width !== pixels) canvas.width = pixels;
      if (canvas.height !== pixels) canvas.height = pixels;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const previous = lastPaintedRef.current;
      lastPaintedRef.current = rotation;
      const face = getFace(slicesToDraw);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      const pointerDeflection = pointerRef.current.angle;
      if (!face) {
        drawWheel(ctx, { slices: slicesToDraw, rotation, size, settings: merged, images, pointerDeflection });
        return;
      }
      const angles = blur && previous !== null ? getBlurAngles(previous, rotation) : [rotation];
      drawCachedWheel(ctx, { face, size, angles, settings: merged, images, pointerDeflection });
    },
    [size, pixelRatio, merged, images, getFace],
  );

  const paintRef = useLatest(paint);
  const slicesRef = useLatest(slices);
  const activeRef = useLatest(active);
  const settingsRef = useLatest<WheelSettings>(merged);
  const controlledRef = useLatest(controlled);
  const requestRef = useLatest({ requestWinner, requestTimeoutMs });
  const callbacksRef = useLatest({ beforeSpin, onSpinStart, onSpinEnd, onError });
  const soundRef = useRef<SoundPlayer | null>(null);
  const celebrationRef = useRef<Celebration | null>(null);

  useEffect(
    () => () => {
      celebrationRef.current?.stop();
      celebrationRef.current = null;
      settleRef.current?.cancel();
      settleRef.current = null;
    },
    [],
  );

  const settlePointer = useCallback(() => {
    settleRef.current?.cancel();
    settleRef.current = null;
    const pointer = pointerRef.current;
    if (pointer.isAtRest) {
      pointer.reset();
      return;
    }
    let last: number | null = null;
    settleRef.current = runFrameLoop((time) => {
      pointer.step(last === null ? 0 : time - last);
      last = time;
      const done = pointer.isAtRest;
      if (done) {
        pointer.reset();
        settleRef.current = null;
      }
      paintRef.current(slicesRef.current, rotationRef.current);
      return !done;
    });
  }, [paintRef, slicesRef]);
  const settlePointerRef = useLatest(settlePointer);

  const isIdling = idleSpin && isWaiting && !isSpinning && active.length > 0;
  useEffect(() => {
    if (!isIdling || prefersReducedMotion()) return;
    const start = now();
    let last = start;
    const loop = runFrameLoop((time) => {
      const step = Math.min(MAX_IDLE_FRAME_MS, time - last);
      last = time;
      const speed = (TAU / IDLE_TURN_MS) * Math.min(1, (time - start) / IDLE_RAMP_MS);
      rotationRef.current = normalizeAngle(rotationRef.current + speed * step);
      paintRef.current(slicesRef.current, rotationRef.current);
      return true;
    });
    idleRef.current = loop;
    return () => {
      loop.cancel();
      idleRef.current = null;
    };
  }, [isIdling, paintRef, slicesRef]);

  const spinningChangeRef = useLatest(onSpinningChange);
  const reportedSpinningRef = useRef(false);

  useEffect(() => {
    if (reportedSpinningRef.current === isSpinning) return;
    reportedSpinningRef.current = isSpinning;
    spinningChangeRef.current?.(isSpinning);
  }, [isSpinning, spinningChangeRef]);

  useEffect(() => {
    if (soundRef.current) soundRef.current.update(merged.sound);
    else soundRef.current = new SoundPlayer(merged.sound);
  }, [merged.sound]);

  useEffect(
    () => () => {
      soundRef.current?.dispose();
      soundRef.current = null;
    },
    [],
  );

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

  const runSpin = useCallback(
    (source: SpinSource, pickNow: ((list: WheelEntry[]) => Choice | Error) | null) => {
      if (spinRef.current) return spinRef.current.promise;

      const spinSettings = settingsRef.current;
      const prepared = callbacksRef.current.beforeSpin?.();
      const spinEntries = prepared ? getActiveEntries(normalizeEntries(prepared)) : activeRef.current;
      const spinSlices = prepared
        ? computeSlices(spinEntries, { equalSlices: spinSettings.equalSlices })
        : slicesRef.current;
      const { requestWinner: request, requestTimeoutMs: timeoutMs } = requestRef.current;
      if (spinEntries.length === 0) return fail(new Error("There are no entries to spin"));

      let immediate: Choice | null = null;
      if (pickNow) {
        const choice = pickNow(spinEntries);
        if (choice instanceof Error) return fail(choice);
        immediate = choice;
      } else if (!request) {
        return fail(new Error("No winner was chosen and no requestWinner was provided"));
      }

      const spinId = createSpinId();
      const startedAt = Date.now();
      rotationRef.current = normalizeAngle(rotationRef.current);

      let resolve: (result: SpinResult) => void = () => {};
      let reject: (error: Error) => void = () => {};
      const promise = new Promise<SpinResult>((res, rej) => {
        resolve = res;
        reject = rej;
      });

      celebrationRef.current?.stop();
      idleRef.current?.cancel();
      settleRef.current?.cancel();
      settleRef.current = null;
      const pointer = pointerRef.current;
      const animatePointer = !prefersReducedMotion();
      let lastFrame: { time: number; rotation: number } | null = null;
      const canvas = canvasRef.current;
      const sound = soundRef.current;
      sound?.unlock();
      let indexAtPointer = getIndexAtPointer(spinSlices, rotationRef.current, spinSettings.pointerPosition);
      const motion = new SpinMotion({
        from: rotationRef.current,
        slices: spinSlices,
        settings: spinSettings,
        reducedMotion: prefersReducedMotion(),
        onRotate: (rotation) => {
          const time = now();
          const dt = lastFrame ? time - lastFrame.time : 0;
          const speed = lastFrame && dt > 0 ? (Math.abs(rotation - lastFrame.rotation) * 1000) / dt : 0;
          lastFrame = { time, rotation };
          rotationRef.current = rotation;
          const index = getIndexAtPointer(spinSlices, rotation, spinSettings.pointerPosition);
          if (animatePointer) pointer.step(dt);
          if (index !== indexAtPointer) {
            indexAtPointer = index;
            sound?.tick(time);
            if (animatePointer && spinSlices.length > 1) pointer.kick(getKickStrength(speed));
          }
          paintRef.current(spinSlices, rotation, true);
        },
        onFade: (opacity) => {
          if (canvas) canvas.style.opacity = opacity >= 1 ? "" : String(opacity);
        },
      });

      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const cleanUp = () => {
        if (timer !== undefined) clearTimeout(timer);
        spinRef.current = null;
        setIsSpinning(false);
        if (canvas) canvas.style.opacity = "";
        settlePointerRef.current();
      };

      const failSpin = (error: Error) => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        void motion.coastToStop().then(() => {
          cleanUp();
          callbacksRef.current.onError?.(error);
          reject(error);
        });
      };

      const landOn = (choice: Choice) => {
        void motion.land(choice.index).then((finalRotation) => {
          if (settled) return;
          settled = true;
          cleanUp();
          const landed = getIndexAtPointer(spinSlices, finalRotation, spinSettings.pointerPosition);
          if (landed !== choice.index) {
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
          sound?.win();
          if (spinSettings.confetti) {
            celebrationRef.current ??= new Celebration();
            celebrationRef.current.start(spinSettings.palette);
          }
          callbacksRef.current.onSpinEnd?.(result);
          resolve(result);
        });
      };

      spinRef.current = {
        promise,
        abort: () => {
          if (settled) return;
          settled = true;
          motion.cancel();
          cleanUp();
          paintRef.current(slicesRef.current, rotationRef.current);
          reject(new SpinAbortedError());
        },
      };
      setIsSpinning(true);
      setIsWaiting(false);

      const context: SpinContext = { spinId, entries: spinEntries };
      callbacksRef.current.onSpinStart?.(context);
      if (settled) return promise;

      if (immediate) {
        landOn(immediate);
        return promise;
      }

      motion.startCruise();
      timer = setTimeout(() => failSpin(new RequestWinnerTimeoutError(timeoutMs)), timeoutMs);

      let answer: Promise<string>;
      try {
        answer = Promise.resolve(request?.(context) ?? Promise.reject(new Error("No requestWinner")));
      } catch (error) {
        answer = Promise.reject(toError(error));
      }
      answer.then(
        (entryId) => {
          if (settled) return;
          if (timer !== undefined) clearTimeout(timer);
          const choice = findChoice(spinEntries, String(entryId));
          if (choice instanceof Error) failSpin(choice);
          else landOn(choice);
        },
        (error: unknown) => failSpin(toError(error)),
      );

      return promise;
    },
    [activeRef, slicesRef, settingsRef, requestRef, paintRef, callbacksRef, fail, settlePointerRef],
  );

  const spin = useCallback(() => {
    if (spinRef.current) return spinRef.current.promise;
    if (requestRef.current.requestWinner) return runSpin("controlled", null);
    if (controlledRef.current) {
      return fail(new Error("This wheel is controlled: use spinTo(entryId) or requestWinner"));
    }
    return runSpin("client-random", (list) => pickWeightedEntry(list));
  }, [requestRef, controlledRef, fail, runSpin]);

  const spinTo = useCallback(
    (entryId: string) => runSpin("controlled", (list) => findChoice(list, entryId)),
    [runSpin],
  );

  const stop = useCallback(() => {
    spinRef.current?.abort();
  }, []);

  const returnToIdle = useCallback(() => {
    spinRef.current?.abort();
    setIsWaiting(true);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      spin,
      spinTo,
      stop,
      returnToIdle,
      get isSpinning() {
        return spinRef.current !== null;
      },
    }),
    [spin, spinTo, stop, returnToIdle],
  );

  const canClickSpin = spinOnClick && (!controlled || Boolean(requestWinner));

  const handleClick = useCallback(() => {
    if (!canClickSpin) return;
    spin().catch(() => {});
  }, [canClickSpin, spin]);

  const label =
    active.length === 0
      ? "Empty wheel"
      : `Wheel with ${active.length} ${active.length === 1 ? "entry" : "entries"}`;
  const clickable = canClickSpin && active.length > 0;
  const showPrompt = clickable && isWaiting && !isSpinning;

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
      {showPrompt && clickPrompt ? <ClickPrompt text={clickPrompt} wheelSize={size} /> : null}
    </div>
  );
});
