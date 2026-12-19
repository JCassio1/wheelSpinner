export type AnimationHandle = {
  cancel(): void;
};

export type RunAnimationOptions = {
  durationMs: number;
  onFrame: (progress: number) => void;
  onComplete: () => void;
};

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

export function runAnimation({ durationMs, onFrame, onComplete }: RunAnimationOptions): AnimationHandle {
  let frame = 0;
  let cancelled = false;
  const start = now();

  const step = () => {
    if (cancelled) return;
    const progress = durationMs > 0 ? Math.min(1, (now() - start) / durationMs) : 1;
    onFrame(progress);
    if (progress >= 1) {
      onComplete();
      return;
    }
    frame = requestAnimationFrame(step);
  };

  frame = requestAnimationFrame(step);

  return {
    cancel() {
      if (cancelled) return;
      cancelled = true;
      cancelAnimationFrame(frame);
    },
  };
}
