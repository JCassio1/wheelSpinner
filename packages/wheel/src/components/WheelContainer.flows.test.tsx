import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WheelController } from "../wheel/useWheel";
import { WheelContainer, type WheelContainerProps } from "./WheelContainer";

const KEY = "container-flows";

const mount = (props: WheelContainerProps = {}) => {
  const ref = createRef<WheelController>();
  const view = render(
    <WheelContainer
      ref={ref}
      entries={["Alice", "Bob", "Carol"]}
      storageKey={KEY}
      {...props}
      settings={{ spinDurationMs: 1000, confetti: false, sound: { enabled: false }, ...props.settings }}
    />,
  );
  return { ...view, ref };
};

const advance = (ms = 2000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const button = (name: string) => screen.getByRole("button", { name });
const editor = () => screen.getByRole("textbox", { name: "Entries" }) as HTMLTextAreaElement;
const names = () => editor().value.split("\n").filter(Boolean);
const results = () =>
  within(screen.getByRole("region", { name: /Results/ }))
    .queryAllByRole("listitem")
    .map((item) => item.querySelector(".truncate")?.textContent);
const openSettings = () => fireEvent.click(screen.getByText("Settings"));
const spin = async () => {
  fireEvent.click(button("Spin the wheel"));
  await advance();
};
const dialogWinner = () => screen.getByRole("dialog").querySelector("p")?.textContent;

describe("WheelContainer from start to finish", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout", "clearTimeout"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs a raffle to the end, removing each winner on the next spin", async () => {
    const onWinnerRemoved = vi.fn();
    const onError = vi.fn();
    mount({ onWinnerRemoved, onError });
    openSettings();
    fireEvent.click(screen.getByRole("checkbox", { name: "Remove winner on next spin" }));

    const drawn: string[] = [];
    for (let round = 0; round < 3; round++) {
      await spin();
      const winner = dialogWinner() ?? "";
      expect(names()).toContain(winner);
      drawn.push(winner);
      fireEvent.click(button("Close"));
      expect(names()).toHaveLength(3 - round);
    }
    expect([...drawn].sort()).toEqual(["Alice", "Bob", "Carol"]);
    expect(results()).toEqual([...drawn].reverse());
    expect(onWinnerRemoved.mock.calls.map(([entry]) => entry.label)).toEqual(drawn.slice(0, 2));

    fireEvent.click(button("Spin the wheel"));
    expect(names()).toEqual([]);
    expect(button("Spin the wheel")).toBeDisabled();
    expect(screen.getByText("Add at least one entry to spin.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Empty wheel" })).toBeInTheDocument();
  });

  it("remembers entries, settings and results after leaving the page", async () => {
    const first = mount();
    fireEvent.change(editor(), { target: { value: "Xena\nYuri*2" } });
    fireEvent.blur(editor());
    openSettings();
    fireEvent.change(screen.getByRole("combobox", { name: "Pointer" }), { target: { value: "top" } });
    await spin();
    const winner = dialogWinner();
    fireEvent.click(button("Close"));
    first.unmount();

    mount();
    openSettings();
    expect(names()).toEqual(["Xena", "Yuri*2"]);
    expect(screen.getByRole("combobox", { name: "Pointer" })).toHaveValue("top");
    expect(results()).toEqual([winner]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps wheels with different storage keys apart", () => {
    const first = mount({ storageKey: "one" });
    act(() => first.ref.current?.setEntries(["Only here"]));
    first.unmount();
    mount({ storageKey: "two" });
    expect(names()).toEqual(["Alice", "Bob", "Carol"]);
  });

  it("locks editing and settings during a spin and unlocks them afterwards", async () => {
    mount({ settings: { showWinnerModal: false } });
    openSettings();
    fireEvent.click(button("Spin the wheel"));
    expect(editor()).toHaveAttribute("readonly");
    expect(button("Shuffle")).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Motion" })).toBeDisabled();
    await advance();
    expect(editor()).not.toHaveAttribute("readonly");
    expect(button("Shuffle")).toBeEnabled();
    expect(screen.getByRole("combobox", { name: "Motion" })).toBeEnabled();
  });

  it("returns keyboard focus to Spin after the pop-up closes, ready for another go", async () => {
    mount();
    button("Spin the wheel").focus();
    await spin();
    expect(button("Close")).toHaveFocus();
    fireEvent.keyDown(document.activeElement as Element, { key: "Enter", ctrlKey: true });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button("Spin the wheel")).toHaveFocus();
    await spin();
    expect(results()).toHaveLength(2);
  });

  it("brings a removed winner back with Undo", async () => {
    mount();
    await spin();
    fireEvent.click(button("Remove"));
    expect(names()).toHaveLength(2);
    fireEvent.click(button("Undo"));
    expect(names()).toEqual(["Alice", "Bob", "Carol"]);
  });

  it("tells the app about every change", async () => {
    const onEntriesChange = vi.fn();
    const onSettingsChange = vi.fn();
    mount({ onEntriesChange, onSettingsChange });
    expect(onEntriesChange).not.toHaveBeenCalled();
    expect(onSettingsChange).not.toHaveBeenCalled();
    fireEvent.click(button("Sort Z→A"));
    expect(onEntriesChange.mock.lastCall?.[0].map((entry: { label: string }) => entry.label)).toEqual([
      "Carol",
      "Bob",
      "Alice",
    ]);
    openSettings();
    fireEvent.click(screen.getByRole("checkbox", { name: "Confetti" }));
    expect(onSettingsChange).toHaveBeenLastCalledWith(expect.objectContaining({ confetti: true }));
  });

  it("lands on the backend's pick and records where it came from", async () => {
    const onSpinEnd = vi.fn();
    const requestWinner = vi.fn(async ({ entries }: { entries: { id: string; label: string }[] }) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return entries.find((entry) => entry.label === "Carol")?.id ?? "";
    });
    mount({ controlled: true, requestWinner, onSpinEnd });
    fireEvent.click(button("Spin the wheel"));
    await advance(6000);
    expect(dialogWinner()).toBe("Carol");
    expect(requestWinner).toHaveBeenCalledTimes(1);
    expect(onSpinEnd).toHaveBeenCalledWith(expect.objectContaining({ source: "controlled" }));
  });

  it("recovers after a backend failure", async () => {
    const requestWinner = vi
      .fn<(context: { entries: { id: string }[] }) => Promise<string>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockImplementation(async ({ entries }) => entries[0]?.id ?? "");
    mount({ requestWinner });
    fireEvent.click(button("Spin the wheel"));
    await advance(4000);
    expect(screen.getByText(/Please try again/)).toBeInTheDocument();
    expect(results()).toEqual([]);
    fireEvent.click(button("Spin the wheel"));
    await advance(6000);
    expect(dialogWinner()).toBe("Alice");
  });
});
