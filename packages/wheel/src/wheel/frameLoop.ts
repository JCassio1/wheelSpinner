export type FrameLoopHandle = {
  cancel(): void;
};

export const now = (): number =>
  typeof performance === "undefined" ? Date.now() : performance.now();

export function runFrameLoop(onFrame: (time: number) => boolean): FrameLoopHandle {
  let frame = 0;
  let cancelled = false;

  const step = () => {
    if (cancelled) return;
    if (onFrame(now())) frame = requestAnimationFrame(step);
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
