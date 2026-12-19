import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpinContext, SpinResult, WheelEntryInput } from "../core/types";
import { DEFAULT_REQUEST_TIMEOUT_MS, Wheel, type WheelHandle, type WheelProps } from "./Wheel";

const ENTRIES: WheelEntryInput[] = [
  { id: "a", label: "Alice" },
  { id: "b", label: "Bob" },
  { id: "c", label: "Carol" },
];

const deferred = <T,>() => {
  let resolve: (value: T) => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const setup = (props: Partial<WheelProps> = {}) => {
  const ref = createRef<WheelHandle>();
  const onSpinStart = vi.fn();
  const onSpinEnd = vi.fn();
  const onError = vi.fn();
  render(
    <Wheel
      ref={ref}
      entries={ENTRIES}
      settings={{ spinDurationMs: 2000 }}
      size={300}
      onSpinStart={onSpinStart}
      onSpinEnd={onSpinEnd}
      onError={onError}
      {...props}
    />,
  );
  const handle = () => {
    if (!ref.current) throw new Error("no handle");
    return ref.current;
  };
  return { handle, onSpinStart, onSpinEnd, onError };
};

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

const startSpin = (handle: () => WheelHandle) => {
  let promise!: Promise<SpinResult>;
  act(() => {
    promise = handle().spin();
  });
  return promise.then(
    (value) => ({ ok: true as const, value }),
    (error: Error) => ({ ok: false as const, error }),
  );
};

describe("Wheel with requestWinner", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout", "clearTimeout"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks the backend with the spin context and lands on the id it returns", async () => {
    const answer = deferred<string>();
    const requestWinner = vi.fn((_context: SpinContext) => answer.promise);
    const { handle, onSpinStart, onSpinEnd } = setup({ requestWinner });

    const outcome = startSpin(handle);
    expect(requestWinner).toHaveBeenCalledTimes(1);
    const context = requestWinner.mock.calls[0]?.[0];
    expect(context?.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(onSpinStart).toHaveBeenCalledWith(context);
    expect(handle().isSpinning).toBe(true);

    await advance(1500);
    expect(onSpinEnd).not.toHaveBeenCalled();
    answer.resolve("c");
    await advance(10000);

    const result = await outcome;
    if (!result.ok) throw result.error;
    expect(result.value.winner.id).toBe("c");
    expect(result.value.source).toBe("controlled");
    expect(result.value.spinId).toBe(context?.spinId);
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    expect(handle().isSpinning).toBe(false);
  });

  it("works in controlled mode and from a click on the wheel", async () => {
    const requestWinner = vi.fn(() => Promise.resolve("b"));
    const { onSpinEnd } = setup({ requestWinner, controlled: true });
    fireEvent.click(screen.getByRole("img"));
    fireEvent.click(screen.getByRole("img"));
    await advance(10000);
    expect(requestWinner).toHaveBeenCalledTimes(1);
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    expect(onSpinEnd.mock.calls[0]?.[0].winner.id).toBe("b");
  });

  it("stops and calls onError when the backend rejects", async () => {
    const answer = deferred<string>();
    const { handle, onError, onSpinEnd } = setup({ requestWinner: () => answer.promise });
    const outcome = startSpin(handle);
    await advance(800);
    answer.reject(new Error("backend down"));
    await advance(2000);
    const result = await outcome;
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.message).toBe("backend down");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]?.[0].message).toBe("backend down");
    expect(onSpinEnd).not.toHaveBeenCalled();
    expect(handle().isSpinning).toBe(false);
  });

  it("wraps non-Error rejections and synchronous throws", async () => {
    const { handle, onError } = setup({
      requestWinner: () => {
        throw "nope";
      },
    });
    const result = await (async () => {
      const outcome = startSpin(handle);
      await advance(2000);
      return outcome;
    })();
    expect(!result.ok && result.error).toBeInstanceOf(Error);
    expect(onError.mock.calls[0]?.[0].message).toBe("nope");
  });

  it("times out after 8 seconds by default", async () => {
    const { handle, onError } = setup({ requestWinner: () => new Promise<string>(() => {}) });
    const outcome = startSpin(handle);
    await advance(DEFAULT_REQUEST_TIMEOUT_MS - 100);
    expect(onError).not.toHaveBeenCalled();
    expect(handle().isSpinning).toBe(true);
    await advance(2000);
    const result = await outcome;
    expect(!result.ok && result.error.name).toBe("TimeoutError");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(handle().isSpinning).toBe(false);
  });

  it("uses a custom timeout", async () => {
    const { handle, onError } = setup({
      requestWinner: () => new Promise<string>(() => {}),
      requestTimeoutMs: 1000,
    });
    const outcome = startSpin(handle);
    await advance(2500);
    expect((await outcome).ok).toBe(false);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("ignores a late answer after a timeout", async () => {
    const answer = deferred<string>();
    const { handle, onSpinEnd, onError } = setup({
      requestWinner: () => answer.promise,
      requestTimeoutMs: 500,
    });
    const outcome = startSpin(handle);
    await advance(2000);
    answer.resolve("a");
    await advance(10000);
    expect((await outcome).ok).toBe(false);
    expect(onSpinEnd).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("fails when the backend returns an id that is not on the wheel", async () => {
    const { handle, onError } = setup({ requestWinner: () => Promise.resolve("zzz") });
    const outcome = startSpin(handle);
    await advance(3000);
    const result = await outcome;
    expect(!result.ok && result.error.message).toContain('"zzz"');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("stop() while waiting cancels quietly and ignores the answer", async () => {
    const answer = deferred<string>();
    const { handle, onSpinEnd, onError } = setup({ requestWinner: () => answer.promise });
    const outcome = startSpin(handle);
    await advance(500);
    act(() => handle().stop());
    const result = await outcome;
    expect(!result.ok && result.error.name).toBe("AbortError");
    answer.resolve("a");
    await advance(10000);
    expect(onSpinEnd).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("still lets spinTo choose the winner directly", async () => {
    const requestWinner = vi.fn(() => Promise.resolve("a"));
    const { handle } = setup({ requestWinner });
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("b");
    });
    await advance(3000);
    expect((await promise).winner.id).toBe("b");
    expect(requestWinner).not.toHaveBeenCalled();
  });
});
