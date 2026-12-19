import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runFrameLoop } from "./frameLoop";

describe("runFrameLoop", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls back every frame with rising timestamps until told to stop", () => {
    const times: number[] = [];
    runFrameLoop((time) => {
      times.push(time);
      return times.length < 5;
    });
    vi.advanceTimersByTime(500);
    expect(times).toHaveLength(5);
    expect(times.every((t, i) => i === 0 || t > (times[i - 1] ?? 0))).toBe(true);
  });

  it("stops after cancel", () => {
    const onFrame = vi.fn(() => true);
    const loop = runFrameLoop(onFrame);
    vi.advanceTimersByTime(50);
    const before = onFrame.mock.calls.length;
    loop.cancel();
    vi.advanceTimersByTime(500);
    expect(onFrame).toHaveBeenCalledTimes(before);
  });

  it("does not use setInterval", () => {
    const spy = vi.spyOn(globalThis, "setInterval");
    const loop = runFrameLoop(() => true);
    vi.advanceTimersByTime(100);
    loop.cancel();
    expect(spy).not.toHaveBeenCalled();
  });
});
