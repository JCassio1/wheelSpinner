import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAnimation } from "./runAnimation";

describe("runAnimation", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reports rising progress each frame and completes once at 1", () => {
    const progress: number[] = [];
    const onComplete = vi.fn();
    runAnimation({ durationMs: 100, onFrame: (p) => progress.push(p), onComplete });
    vi.advanceTimersByTime(200);
    expect(progress.length).toBeGreaterThan(3);
    expect(progress.at(-1)).toBe(1);
    expect(progress.every((p, i) => i === 0 || p >= (progress[i - 1] ?? 0))).toBe(true);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("stops calling back after cancel", () => {
    const onFrame = vi.fn();
    const onComplete = vi.fn();
    const handle = runAnimation({ durationMs: 100, onFrame, onComplete });
    vi.advanceTimersByTime(40);
    const framesBefore = onFrame.mock.calls.length;
    handle.cancel();
    vi.advanceTimersByTime(200);
    expect(onFrame).toHaveBeenCalledTimes(framesBefore);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("completes on the first frame when the duration is zero", () => {
    const onComplete = vi.fn();
    runAnimation({ durationMs: 0, onFrame: () => {}, onComplete });
    vi.advanceTimersByTime(20);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("does not use setInterval", () => {
    const spy = vi.spyOn(globalThis, "setInterval");
    runAnimation({ durationMs: 50, onFrame: () => {}, onComplete: () => {} });
    vi.advanceTimersByTime(100);
    expect(spy).not.toHaveBeenCalled();
  });
});
