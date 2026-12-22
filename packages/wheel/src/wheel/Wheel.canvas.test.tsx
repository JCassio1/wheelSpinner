import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EasingName, PointerPosition, SpinResult, WheelEntryInput } from "../core/types";
import * as drawing from "./drawWheel";
import { Wheel, type WheelHandle } from "./Wheel";

const canvas = () => screen.getByRole("img") as HTMLCanvasElement;

describe("Wheel result on screen", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout", "clearTimeout"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const WEIGHTED = [
    { id: "a", label: "Alice", weight: 1 },
    { id: "off", label: "Off", disabled: true },
    { id: "b", label: "Bob", weight: 4 },
    { id: "c", label: "Carol", weight: 0.5 },
    { id: "d", label: "Dave", weight: 2 },
  ];

  const nameUnderPointer = (rotation: number, pointer: PointerPosition, equalSlices: boolean) => {
    const active = WEIGHTED.filter((entry) => !entry.disabled);
    const sizes = active.map((entry) => (equalSlices ? 1 : (entry.weight ?? 1)));
    const total = sizes.reduce((sum, size) => sum + size, 0);
    const pointerTurn = pointer === "top" ? 0.75 : 0;
    const turn = pointerTurn - rotation / (Math.PI * 2);
    let remaining = (turn - Math.floor(turn)) * total;
    for (const [index, size] of sizes.entries()) {
      if (remaining < size) return active[index]?.id;
      remaining -= size;
    }
    return undefined;
  };

  const cases = (["easeInOut", "natural", "easeOutCubic", "easeOutQuart", "easeOutBack"] as EasingName[]).flatMap(
    (easing) =>
      (["right", "top"] as PointerPosition[]).flatMap((pointer) =>
        [false, true].map((equalSlices) => ({ easing, pointer, equalSlices })),
      ),
  );

  it.each(cases)("draws the reported winner under the pointer (%o)", async ({ easing, pointer, equalSlices }) => {
    const draw = vi.spyOn(drawing, "drawCachedWheel");
    const ref = createRef<WheelHandle>();
    const results: SpinResult[] = [];
    render(
      <Wheel
        ref={ref}
        size={300}
        entries={WEIGHTED}
        settings={{ spinDurationMs: 1000, easing, pointerPosition: pointer, equalSlices, confetti: false }}
        onSpinEnd={(result) => results.push(result)}
      />,
    );
    for (let spin = 1; spin <= 5; spin++) {
      await act(async () => {
        void ref.current?.spin();
        await vi.advanceTimersByTimeAsync(3000);
      });
      expect(results).toHaveLength(spin);
      const rotation = draw.mock.calls.at(-1)?.[1].angles.at(-1) ?? Number.NaN;
      expect(nameUnderPointer(rotation, pointer, equalSlices)).toBe(results.at(-1)?.winner.id);
    }
  });

  it("hands custom data back with the winner", async () => {
    const onSpinStart = vi.fn();
    const onSpinEnd = vi.fn();
    const ref = createRef<WheelHandle>();
    render(
      <Wheel
        ref={ref}
        size={300}
        entries={[{ id: "a", label: "Alice", meta: { userId: 42 } }]}
        settings={{ spinDurationMs: 1000, confetti: false }}
        onSpinStart={onSpinStart}
        onSpinEnd={onSpinEnd}
      />,
    );
    await act(async () => {
      void ref.current?.spin();
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(onSpinStart.mock.calls[0]?.[0].entries[0].meta).toEqual({ userId: 42 });
    expect(onSpinEnd.mock.calls[0]?.[0].winner.meta).toEqual({ userId: 42 });
  });

  it("stops everything quietly when removed from the page mid-spin", async () => {
    const onSpinEnd = vi.fn();
    const onError = vi.fn();
    const ref = createRef<WheelHandle>();
    const { unmount } = render(
      <Wheel ref={ref} size={300} entries={["A", "B"]} onSpinEnd={onSpinEnd} onError={onError} />,
    );
    const outcome = vi.fn();
    act(() => void ref.current?.spin().catch((error: Error) => outcome(error.name)));
    await act(async () => void (await vi.advanceTimersByTimeAsync(300)));
    unmount();
    const draw = vi.spyOn(drawing, "drawCachedWheel");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(outcome).toHaveBeenCalledWith("AbortError");
    expect(draw).not.toHaveBeenCalled();
    expect(onSpinEnd).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("Wheel images", () => {
  class FakeImage {
    static made: FakeImage[] = [];
    src = "";
    decoding = "";
    onload: (() => void) | null = null;
    constructor() {
      FakeImage.made.push(this);
    }
    static latest(url: string) {
      return FakeImage.made.filter((image) => image.src === url).at(-1);
    }
  }

  beforeEach(() => {
    FakeImage.made = [];
    vi.stubGlobal("Image", FakeImage);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const entries: WheelEntryInput[] = [
    { id: "a", label: "Alice", imageUrl: "/a.png" },
    { id: "b", label: "Bob", imageUrl: "/broken.png" },
    { id: "c", label: "Carol", imageUrl: "/a.png" },
  ];
  const drawnUrls = (draw: { mock: { calls: Parameters<typeof drawing.drawWheelFace>[] } }) => [
    ...(draw.mock.calls.at(-1)?.[1].images?.keys() ?? []),
  ];

  it("draws first without pictures, then adds each one as it loads", () => {
    const draw = vi.spyOn(drawing, "drawWheelFace");
    render(<Wheel size={300} idleSpin={false} entries={entries} settings={{ centerImageUrl: "/logo.png" }} />);
    expect(draw).toHaveBeenCalled();
    expect(drawnUrls(draw)).toEqual([]);
    expect(FakeImage.made.map((image) => image.src).sort()).toEqual(["/a.png", "/broken.png", "/logo.png"]);

    act(() => FakeImage.latest("/a.png")?.onload?.());
    expect(drawnUrls(draw)).toEqual(["/a.png"]);
    act(() => FakeImage.latest("/logo.png")?.onload?.());
    expect(drawnUrls(draw).sort()).toEqual(["/a.png", "/logo.png"]);
  });

  it("drops pictures that are no longer used and ignores ones that load too late", () => {
    const draw = vi.spyOn(drawing, "drawWheelFace");
    const { rerender } = render(<Wheel size={300} idleSpin={false} entries={entries} />);
    act(() => FakeImage.latest("/a.png")?.onload?.());
    const late = FakeImage.latest("/broken.png");
    rerender(<Wheel size={300} idleSpin={false} entries={[{ id: "d", label: "Dave" }]} />);
    expect(drawnUrls(draw)).toEqual([]);
    act(() => late?.onload?.());
    expect(drawnUrls(draw)).toEqual([]);
  });
});

describe("Wheel size", () => {
  const originalRatio = window.devicePixelRatio;
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: originalRatio });
  });

  it("follows its container as it resizes, and stops watching when removed", () => {
    let resize: (width: number) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
          resize = (width) => callback([{ contentRect: { width } }]);
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { unmount } = render(<Wheel idleSpin={false} entries={["A", "B"]} />);
    act(() => resize(420.7));
    expect(canvas().width).toBe(420);
    act(() => resize(180));
    expect(canvas().width).toBe(180);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it("redraws sharply when moved to a screen with a different pixel density", () => {
    const listeners = new Set<() => void>();
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: (_: string, listener: () => void) => listeners.add(listener),
          removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        }) as unknown as MediaQueryList,
    );
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 1 });
    render(<Wheel size={250} idleSpin={false} entries={["A", "B"]} />);
    expect(canvas().width).toBe(250);
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 3 });
    act(() => [...listeners].forEach((listener) => listener()));
    expect(canvas().width).toBe(750);
    expect(listeners.size).toBe(1);
  });
});
