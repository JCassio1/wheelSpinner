import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeEntries } from "../core/entries";
import type { SpinResult, WheelEntryInput, WheelSettingsInput } from "../core/types";
import { Celebration } from "./celebration";
import * as drawing from "./drawWheel";
import { SoundPlayer } from "./soundPlayer";
import { IDLE_TURN_MS, REDUCED_MOTION_FADE_MS, Wheel, type WheelHandle, type WheelProps } from "./Wheel";

const ENTRIES: WheelEntryInput[] = [
  { id: "a", label: "Alice" },
  { id: "b", label: "Bob", weight: 3 },
  { id: "c", label: "Carol" },
  { id: "off", label: "Off", disabled: true },
];
const SETTINGS: WheelSettingsInput = { spinDurationMs: 1000 };

const setup = (props: Partial<WheelProps> = {}) => {
  const ref = createRef<WheelHandle>();
  const onSpinStart = vi.fn();
  const onSpinEnd = vi.fn();
  const onError = vi.fn();
  render(
    <Wheel
      ref={ref}
      entries={ENTRIES}
      settings={SETTINGS}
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

const finishAnimation = async (ms = 1500) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

const settle = async <T,>(promise: Promise<T>) => {
  const outcome = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: Error) => ({ ok: false as const, error }),
  );
  await finishAnimation();
  return outcome;
};

const mockReducedMotion = (reduce: boolean) => {
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
    matches: reduce && query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
};

describe("Wheel spinning", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout"],
    });
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("spin() calls onSpinEnd once with the winner it resolves", async () => {
    const { handle, onSpinStart, onSpinEnd } = setup();
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spin();
    });
    expect(handle().isSpinning).toBe(true);
    const outcome = await settle(promise);
    if (!outcome.ok) throw outcome.error;
    const result = outcome.value;

    expect(onSpinStart).toHaveBeenCalledTimes(1);
    expect(onSpinStart.mock.calls[0]?.[0]).toMatchObject({ spinId: result.spinId });
    expect(onSpinStart.mock.calls[0]?.[0].entries.map((e: { id: string }) => e.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    expect(onSpinEnd).toHaveBeenCalledWith(result);
    expect(["a", "b", "c"]).toContain(result.winner.id);
    expect(result.source).toBe("client-random");
    expect(result.endedAt).toBeGreaterThanOrEqual(result.startedAt + 1000);
    expect(handle().isSpinning).toBe(false);
  });

  it("spin() picks with crypto, not Math.random", async () => {
    const mathRandom = vi.spyOn(Math, "random");
    const { handle } = setup();
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spin();
    });
    await settle(promise);
    expect(mathRandom).not.toHaveBeenCalled();
  });

  it.each(["a", "b", "c"])("spinTo(%s) lands exactly on the requested entry", async (id) => {
    for (const pointerPosition of ["right", "top"] as const) {
      const { handle, onSpinEnd } = setup({ settings: { ...SETTINGS, pointerPosition } });
      let promise!: Promise<SpinResult>;
      act(() => {
        promise = handle().spinTo(id);
      });
      const outcome = await settle(promise);
      if (!outcome.ok) throw outcome.error;
      expect(outcome.value.winner.id).toBe(id);
      expect(outcome.value.source).toBe("controlled");
      expect(onSpinEnd).toHaveBeenCalledTimes(1);
    }
  });

  it("ignores a second spin while one is running", async () => {
    const { handle, onSpinStart, onSpinEnd } = setup();
    let first!: Promise<SpinResult>;
    let second!: Promise<SpinResult>;
    act(() => {
      first = handle().spin();
      second = handle().spinTo("a");
    });
    expect(second).toBe(first);
    await settle(first);
    expect(onSpinStart).toHaveBeenCalledTimes(1);
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
  });

  it("stop() cancels the spin without reporting a winner", async () => {
    const { handle, onSpinEnd, onError } = setup();
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spin();
    });
    const outcome = promise.catch((error: Error) => error);
    await act(async () => {
      vi.advanceTimersByTime(200);
      handle().stop();
    });
    const error = await outcome;
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).name).toBe("AbortError");
    expect(handle().isSpinning).toBe(false);
    await finishAnimation();
    expect(onSpinEnd).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("can spin again after a spin finishes", async () => {
    const { handle, onSpinEnd } = setup();
    for (const id of ["c", "a"]) {
      let promise!: Promise<SpinResult>;
      act(() => {
        promise = handle().spinTo(id);
      });
      const outcome = await settle(promise);
      if (!outcome.ok) throw outcome.error;
      expect(outcome.value.winner.id).toBe(id);
    }
    expect(onSpinEnd).toHaveBeenCalledTimes(2);
  });

  it("rejects and calls onError when there are no entries", async () => {
    const { handle, onError, onSpinStart } = setup({ entries: [] });
    await expect(handle().spin()).rejects.toThrow("no entries");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onSpinStart).not.toHaveBeenCalled();
  });

  it("rejects spinTo for an unknown or disabled id", async () => {
    const { handle, onError } = setup();
    await expect(handle().spinTo("nope")).rejects.toThrow('"nope"');
    await expect(handle().spinTo("off")).rejects.toThrow('"off"');
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("always lands a single entry", async () => {
    const { handle } = setup({ entries: ["Solo"] });
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spin();
    });
    const outcome = await settle(promise);
    if (!outcome.ok) throw outcome.error;
    expect(outcome.value.winner).toEqual(normalizeEntries(["Solo"])[0]);
  });

  it("refuses spin() in controlled mode but allows spinTo()", async () => {
    const { handle, onError } = setup({ controlled: true });
    await expect(handle().spin()).rejects.toThrow("controlled");
    expect(onError).toHaveBeenCalledTimes(1);
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("b");
    });
    const outcome = await settle(promise);
    expect(outcome.ok && outcome.value.winner.id).toBe("b");
  });

  it("spins when the wheel is clicked, and ignores double clicks", async () => {
    const { onSpinStart, onSpinEnd } = setup();
    const canvas = screen.getByRole("img");
    fireEvent.click(canvas);
    fireEvent.click(canvas);
    expect(onSpinStart).toHaveBeenCalledTimes(1);
    await finishAnimation();
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
  });

  it("does not spin on click when spinOnClick is false", () => {
    const { onSpinStart } = setup({ spinOnClick: false });
    fireEvent.click(screen.getByRole("img"));
    expect(onSpinStart).not.toHaveBeenCalled();
  });

  it("marks itself busy while spinning", async () => {
    const { handle } = setup();
    const container = screen.getByRole("img").parentElement;
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spin();
    });
    expect(container).toHaveAttribute("aria-busy", "true");
    await settle(promise);
    expect(container).toHaveAttribute("aria-busy", "false");
  });

  it("uses a short fade with the same result when reduced motion is preferred", async () => {
    mockReducedMotion(true);
    const { handle, onSpinEnd } = setup({ settings: { spinDurationMs: 20000 } });
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("c");
    });
    const outcome = promise.then((r) => r);
    await act(async () => {
      vi.advanceTimersByTime(REDUCED_MOTION_FADE_MS + 50);
    });
    expect((await outcome).winner.id).toBe("c");
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img").style.opacity).toBe("");
  });
});

describe("Wheel sounds", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout"],
    });
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks as slices pass the pointer and plays the win sound once", async () => {
    const tick = vi.spyOn(SoundPlayer.prototype, "tick");
    const win = vi.spyOn(SoundPlayer.prototype, "win");
    const { handle } = setup({ settings: { spinDurationMs: 3000, minFullRotations: 3 } });
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("a");
    });
    const outcome = promise.then(() => true);
    await finishAnimation(4000);
    expect(await outcome).toBe(true);
    expect(tick.mock.calls.length).toBeGreaterThanOrEqual(3 * 3);
    expect(win).toHaveBeenCalledTimes(1);
  });
});

describe("Wheel confetti", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout"],
    });
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("celebrates a win and clears any confetti when the next spin starts", async () => {
    const start = vi.spyOn(Celebration.prototype, "start");
    const stop = vi.spyOn(Celebration.prototype, "stop");
    const { handle } = setup();
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("a");
    });
    await settle(promise);
    expect(start).toHaveBeenCalledTimes(1);
    const stopsAfterWin = stop.mock.calls.length;

    await finishAnimation(30_000);
    expect(stop).toHaveBeenCalledTimes(stopsAfterWin);

    act(() => {
      promise = handle().spinTo("b");
    });
    expect(stop.mock.calls.length).toBeGreaterThan(stopsAfterWin);
    await settle(promise);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("does not celebrate when confetti is off", async () => {
    const start = vi.spyOn(Celebration.prototype, "start");
    const { handle } = setup({ settings: { ...SETTINGS, confetti: false } });
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("a");
    });
    await settle(promise);
    expect(start).not.toHaveBeenCalled();
  });
});

describe("Wheel waiting for the first spin", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout"],
    });
    mockReducedMotion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const watchRotation = () => {
    const draw = vi.spyOn(drawing, "drawCachedWheel");
    return () => draw.mock.calls.at(-1)?.[1].angles.at(-1) ?? 0;
  };
  const prompt = () => screen.queryByText("Click to spin");

  it("turns slowly and asks for a click", async () => {
    const rotation = watchRotation();
    setup();
    expect(prompt()).toBeInTheDocument();
    await finishAnimation(1000);
    const from = rotation();
    await finishAnimation(IDLE_TURN_MS / 4);
    expect(rotation() - from).toBeCloseTo(Math.PI / 2, 1);
  });

  it("drops the prompt on click and stays on the winner afterwards", async () => {
    const rotation = watchRotation();
    const { handle, onSpinEnd } = setup();
    await finishAnimation(3000);
    act(() => {
      fireEvent.click(screen.getByRole("img"));
    });
    expect(prompt()).toBeNull();
    expect(handle().isSpinning).toBe(true);
    await finishAnimation(5000);
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    const landed = rotation();
    await finishAnimation(5000);
    expect(rotation()).toBe(landed);
    expect(prompt()).toBeNull();
  });

  it("waits again after returnToIdle", async () => {
    const rotation = watchRotation();
    const { handle } = setup();
    let promise!: Promise<SpinResult>;
    act(() => {
      promise = handle().spinTo("a");
    });
    await settle(promise);
    await finishAnimation(5000);
    const landed = rotation();
    act(() => handle().returnToIdle());
    expect(prompt()).toBeInTheDocument();
    await finishAnimation(2000);
    expect(rotation()).not.toBe(landed);
  });

  it("keeps still but still prompts with reduced motion", async () => {
    mockReducedMotion(true);
    const rotation = watchRotation();
    setup();
    await finishAnimation(3000);
    expect(rotation()).toBe(0);
    expect(prompt()).toBeInTheDocument();
  });

  it("can turn off the slow spin and change or hide the prompt", async () => {
    const rotation = watchRotation();
    setup({ idleSpin: false, clickPrompt: "Tap me" });
    await finishAnimation(3000);
    expect(rotation()).toBe(0);
    expect(screen.getByText("Tap me")).toBeInTheDocument();
  });

  it("does not prompt when clicking cannot spin the wheel", () => {
    setup({ spinOnClick: false });
    expect(prompt()).toBeNull();
    setup({ controlled: true });
    expect(prompt()).toBeNull();
    setup({ entries: [] });
    expect(prompt()).toBeNull();
    setup({ clickPrompt: null });
    expect(prompt()).toBeNull();
  });
});
