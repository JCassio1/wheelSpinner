import { act, render, renderHook, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpinResult, WheelEntryInput, WheelSettingsInput } from "../core/types";
import { loadWheelState, saveWheelState } from "./storage";
import { useWheel, type UseWheelOptions, type UseWheelResult } from "./useWheel";
import { Wheel } from "./Wheel";

const KEY = "use-wheel-test";
const labels = (result: { current: UseWheelResult }) => result.current.entries.map((e) => e.label);

const hook = (options: UseWheelOptions = {}) =>
  renderHook((props: UseWheelOptions) => useWheel(props), {
    initialProps: { storageKey: KEY, entries: ["Alice", "Bob", "Carol"], ...options },
  });

describe("useWheel", () => {
  beforeEach(() => localStorage.clear());

  it("starts from the entries and settings it is given", () => {
    const { result } = hook({ settings: { easing: "easeOutQuart" } });
    expect(labels(result)).toEqual(["Alice", "Bob", "Carol"]);
    expect(result.current.settings.easing).toBe("easeOutQuart");
    expect(result.current.history).toEqual([]);
    expect(result.current.canUndo).toBe(false);
  });

  it("edits the list and undoes each step", () => {
    const onEntriesChange = vi.fn();
    const { result } = hook({ onEntriesChange });
    act(() => result.current.sort("desc"));
    expect(labels(result)).toEqual(["Carol", "Bob", "Alice"]);
    act(() => result.current.setEntries(["X", "Y"]));
    expect(labels(result)).toEqual(["X", "Y"]);
    act(() => result.current.clearEntries());
    expect(labels(result)).toEqual([]);
    expect(onEntriesChange).toHaveBeenCalledTimes(3);
    act(() => result.current.undo());
    expect(labels(result)).toEqual(["X", "Y"]);
    act(() => result.current.undo());
    expect(labels(result)).toEqual(["Carol", "Bob", "Alice"]);
    act(() => result.current.undo());
    expect(labels(result)).toEqual(["Alice", "Bob", "Carol"]);
    expect(result.current.canUndo).toBe(false);
  });

  it("shuffles without losing entries", () => {
    const { result } = hook({ entries: Array.from({ length: 30 }, (_, i) => `E${i}`) });
    const before = [...labels(result)].sort();
    act(() => result.current.shuffle());
    expect([...labels(result)].sort()).toEqual(before);
    expect(result.current.canUndo).toBe(true);
  });

  it("removes duplicates on demand and when duplicates are not allowed", () => {
    const { result } = hook({ entries: ["A", "a", "B"] });
    act(() => result.current.removeDuplicates());
    expect(labels(result)).toEqual(["A", "B"]);
    act(() => result.current.updateSettings({ allowDuplicates: false }));
    act(() => result.current.setEntries(["C", "c", "D"]));
    expect(labels(result)).toEqual(["C", "D"]);
  });

  it("reports settings changes", () => {
    const onSettingsChange = vi.fn();
    const { result } = hook({ onSettingsChange });
    act(() => result.current.updateSettings({ pointerPosition: "top" }));
    expect(result.current.settings.pointerPosition).toBe("top");
    expect(onSettingsChange).toHaveBeenCalledWith(result.current.settings);
  });

  it("follows new entries passed in after mount", () => {
    const { result, rerender } = hook();
    rerender({ storageKey: KEY, entries: ["New"] });
    expect(labels(result)).toEqual(["New"]);
    act(() => result.current.undo());
    expect(labels(result)).toEqual(["Alice", "Bob", "Carol"]);
  });

  it("persists to localStorage and restores on the next mount", () => {
    const first = hook();
    act(() => first.result.current.setEntries(["Saved"]));
    act(() => first.result.current.updateSettings({ easing: "easeOutBack" }));
    first.unmount();
    expect(loadWheelState(KEY)?.entries?.map((e) => e.label)).toEqual(["Saved"]);

    const second = hook();
    expect(labels(second.result)).toEqual(["Saved"]);
    expect(second.result.current.settings.easing).toBe("easeOutBack");
  });

  it("restores saved entries and settings under React StrictMode", () => {
    saveWheelState(KEY, { entries: [{ id: "s", label: "Stored" }] });
    const { result } = renderHook(() => useWheel({ storageKey: KEY, entries: ["Alice"], settings: { easing: "easeOutQuart" } }), {
      wrapper: StrictMode,
    });
    expect(labels(result)).toEqual(["Stored"]);
    expect(loadWheelState(KEY)?.entries?.map((e) => e.label)).toEqual(["Stored"]);
  });

  it("leaves localStorage alone when persistence is off", () => {
    saveWheelState(KEY, { entries: [{ id: "s", label: "Stored" }] });
    const { result } = hook({ persist: false });
    expect(labels(result)).toEqual(["Alice", "Bob", "Carol"]);
    act(() => result.current.setEntries(["Changed"]));
    expect(loadWheelState(KEY)?.entries?.map((e) => e.label)).toEqual(["Stored"]);
  });

  it("shuffles once on load when shuffleOnLoad is set", () => {
    const entries = Array.from({ length: 40 }, (_, i) => `E${i}`);
    const { result } = hook({ entries, settings: { shuffleOnLoad: true } });
    expect(labels(result)).not.toEqual(entries);
    expect([...labels(result)].sort()).toEqual([...entries].sort());
  });

  it("lets the app's spin timing win over an older saved one", () => {
    const options = (settings?: WheelSettingsInput) => ({ storageKey: "timing", entries: ["Alice"], settings });
    const first = renderHook(() => useWheel(options({ spinDurationMs: 4000, easing: "natural" })));
    act(() => first.result.current.updateSettings({ easing: "easeOutBack" }));
    first.unmount();
    const updated = renderHook(() => useWheel(options({ spinDurationMs: 7000, minFullRotations: 9 })));
    expect(updated.result.current.settings).toMatchObject({
      spinDurationMs: 7000,
      minFullRotations: 9,
      easing: "easeOutBack",
    });
    updated.unmount();
    const unspecified = renderHook(() => useWheel(options()));
    expect(unspecified.result.current.settings.spinDurationMs).toBe(7000);
  });

  it("reset() restores the initial list and settings and clears history", () => {
    const { result } = hook({ settings: { easing: "easeOutQuart" } });
    act(() => result.current.setEntries(["Z"]));
    act(() => result.current.updateSettings({ easing: "easeOutBack" }));
    act(() => result.current.reset());
    expect(labels(result)).toEqual(["Alice", "Bob", "Carol"]);
    expect(result.current.settings.easing).toBe("easeOutQuart");
    expect(result.current.canUndo).toBe(false);
  });

  it("removeWinner reports the removed entry", () => {
    const onWinnerRemoved = vi.fn();
    const { result } = hook({ onWinnerRemoved });
    const bob = result.current.entries[1];
    act(() => {
      result.current.removeWinner(bob?.id ?? "");
    });
    expect(labels(result)).toEqual(["Alice", "Carol"]);
    expect(onWinnerRemoved).toHaveBeenCalledWith(bob);
  });

  it("rejects spin() when no wheel is mounted", async () => {
    const { result } = hook();
    await expect(result.current.spin()).rejects.toThrow("not mounted");
  });
});

describe("useWheel with a Wheel", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout", "clearTimeout"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const ENTRIES: WheelEntryInput[] = [
    { id: "a", label: "Alice" },
    { id: "b", label: "Bob" },
    { id: "c", label: "Carol" },
  ];

  let latest: UseWheelResult | null = null;
  function Harness(props: UseWheelOptions) {
    const wheel = useWheel({ storageKey: KEY, entries: ENTRIES, ...props });
    latest = wheel;
    return (
      <>
        <Wheel {...wheel.wheelProps} size={300} />
        <output data-testid="labels">{wheel.entries.map((e) => e.label).join(",")}</output>
        <output data-testid="spinning">{String(wheel.isSpinning)}</output>
      </>
    );
  }
  const current = () => {
    if (!latest) throw new Error("not rendered");
    return latest;
  };

  it("shows the winner after a spin until dismissed or the next spin starts", async () => {
    render(<Harness settings={{ spinDurationMs: 1000 }} />);
    expect(current().winner).toBeNull();
    act(() => {
      void current().spinTo("b");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(current().winner?.winner.id).toBe("b");
    act(() => current().dismissWinner());
    expect(current().winner).toBeNull();
    expect(current().lastResult?.winner.id).toBe("b");

    act(() => {
      void current().spinTo("a");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(current().winner?.winner.id).toBe("a");
    act(() => {
      current().spin().catch(() => {});
    });
    expect(current().winner).toBeNull();
  });

  it("does not show the winner when the pop-up is turned off, and reset clears it", async () => {
    render(<Harness settings={{ spinDurationMs: 1000, showWinnerModal: false }} />);
    act(() => {
      void current().spinTo("b");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(current().winner).toBeNull();
    act(() => current().updateSettings({ showWinnerModal: true }));
    act(() => {
      void current().spinTo("a");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(current().winner?.winner.id).toBe("a");
    expect(screen.queryByText("Click to spin")).toBeNull();
    act(() => current().reset());
    expect(current().winner).toBeNull();
    expect(screen.getByText("Click to spin")).toBeInTheDocument();
  });

  it("autoRemoveWinner keeps the winner on the wheel until the next spin starts", async () => {
    const onWinnerRemoved = vi.fn();
    const onSpinEnd = vi.fn();
    const onSpinStart = vi.fn();
    render(
      <Harness
        settings={{ autoRemoveWinner: true, spinDurationMs: 1000 }}
        onWinnerRemoved={onWinnerRemoved}
        onSpinEnd={onSpinEnd}
        onSpinStart={onSpinStart}
      />,
    );
    let done!: Promise<unknown>;
    act(() => {
      done = current().controller.spinTo("b");
    });
    expect(screen.getByTestId("spinning")).toHaveTextContent("true");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await done;
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    expect(onWinnerRemoved).not.toHaveBeenCalled();
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Bob,Carol");
    expect(current().history[0]?.winner.id).toBe("b");
    expect(current().lastResult?.winner.id).toBe("b");

    act(() => {
      done = current().spin();
    });
    expect(onWinnerRemoved).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Carol");
    expect(onSpinStart).toHaveBeenLastCalledWith(
      expect.objectContaining({ entries: [expect.objectContaining({ id: "a" }), expect.objectContaining({ id: "c" })] }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    const second = (await done) as SpinResult;
    expect(second.winner.id).not.toBe("b");
    expect(onWinnerRemoved).toHaveBeenCalledTimes(1);
  });

  it("does not remove the last winner if autoRemoveWinner was turned off before the next spin", async () => {
    const onWinnerRemoved = vi.fn();
    render(<Harness settings={{ autoRemoveWinner: true, spinDurationMs: 1000 }} onWinnerRemoved={onWinnerRemoved} />);
    act(() => {
      void current().controller.spinTo("b");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    act(() => current().updateSettings({ autoRemoveWinner: false }));
    act(() => {
      current().spin().catch(() => {});
    });
    expect(onWinnerRemoved).not.toHaveBeenCalled();
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Bob,Carol");
  });

  it("undo brings back a winner removed by the next spin", async () => {
    render(<Harness settings={{ autoRemoveWinner: true, spinDurationMs: 1000 }} />);
    act(() => {
      void current().controller.spinTo("b");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    act(() => {
      void current().spinTo("a");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Carol");
    act(() => current().undo());
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Bob,Carol");
  });

  it("keeps the winner when autoRemoveWinner is off", async () => {
    render(<Harness settings={{ spinDurationMs: 1000 }} />);
    act(() => {
      void current().spin();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Bob,Carol");
    expect(current().history).toHaveLength(1);
  });

  it("controller.isSpinning and stop() reach the wheel", async () => {
    render(<Harness settings={{ spinDurationMs: 1000 }} />);
    let done!: Promise<unknown>;
    act(() => {
      done = current().controller.spin().catch((e: Error) => e);
    });
    expect(current().controller.isSpinning).toBe(true);
    act(() => current().controller.stop());
    expect(((await done) as Error).name).toBe("AbortError");
    expect(current().controller.isSpinning).toBe(false);
    expect(screen.getByTestId("spinning")).toHaveTextContent("false");
  });
});
