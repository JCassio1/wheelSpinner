import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CELEBRATION_MS, Celebration, STREAM_INTERVAL_MS, type ConfettiFn } from "./celebration";

const fakeConfetti = () => {
  const fire = vi.fn(async (_options?: unknown) => null);
  const reset = vi.fn();
  return { fn: Object.assign(fire, { reset, create: vi.fn() }) as unknown as ConfettiFn, fire, reset };
};

const flush = async () => {
  await vi.advanceTimersByTimeAsync(0);
};

describe("Celebration", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("fires a burst, streams for a few seconds, then stops by itself", async () => {
    const { fn, fire, reset } = fakeConfetti();
    const celebration = new Celebration(async () => fn);
    celebration.start(["#123456"]);
    await flush();
    expect(fire).toHaveBeenCalledTimes(1);
    expect(fire.mock.calls[0]?.[0]).toMatchObject({ particleCount: 160, colors: ["#123456"] });

    await vi.advanceTimersByTimeAsync(STREAM_INTERVAL_MS * 10);
    expect(fire.mock.calls.length).toBeGreaterThan(10);
    expect(celebration.isRunning).toBe(true);

    await vi.advanceTimersByTimeAsync(CELEBRATION_MS);
    const finished = fire.mock.calls.length;
    expect(celebration.isRunning).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fire).toHaveBeenCalledTimes(finished);
    expect(reset).not.toHaveBeenCalled();
  });

  it("stop() ends the stream early and clears the confetti", async () => {
    const { fn, fire, reset } = fakeConfetti();
    const celebration = new Celebration(async () => fn);
    celebration.start();
    await flush();
    await vi.advanceTimersByTimeAsync(500);
    celebration.stop();
    const stoppedAt = fire.mock.calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fire).toHaveBeenCalledTimes(stoppedAt);
    expect(reset).toHaveBeenCalled();
    expect(celebration.isRunning).toBe(false);
  });

  it("uses a custom duration", async () => {
    const { fn } = fakeConfetti();
    const celebration = new Celebration(async () => fn);
    celebration.start(undefined, 500);
    await flush();
    await vi.advanceTimersByTimeAsync(700);
    expect(celebration.isRunning).toBe(false);
  });

  it("does not start if stopped before confetti has loaded", async () => {
    const { fn, fire } = fakeConfetti();
    let release: (value: ConfettiFn) => void = () => {};
    const celebration = new Celebration(() => new Promise((resolve) => (release = resolve)));
    celebration.start();
    celebration.stop();
    release(fn);
    await flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fire).not.toHaveBeenCalled();
    expect(celebration.isRunning).toBe(false);
  });

  it("restarting replaces the previous stream", async () => {
    const { fn } = fakeConfetti();
    const celebration = new Celebration(async () => fn);
    celebration.start();
    await flush();
    celebration.start();
    await flush();
    expect(celebration.isRunning).toBe(true);
    celebration.stop();
    expect(celebration.isRunning).toBe(false);
  });

  it("stays still when reduced motion is preferred", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) => ({ matches: query.includes("reduce"), media: query }) as MediaQueryList,
    );
    const { fn, fire } = fakeConfetti();
    const celebration = new Celebration(async () => fn);
    celebration.start();
    await flush();
    expect(fire).not.toHaveBeenCalled();
  });
});
