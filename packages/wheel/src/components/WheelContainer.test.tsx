import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WheelController } from "../wheel/useWheel";
import { WheelContainer, type WheelContainerProps } from "./WheelContainer";

const ENTRIES = [
  { id: "a", label: "Alice" },
  { id: "b", label: "Bob" },
  { id: "c", label: "Carol" },
];

const setup = (props: WheelContainerProps = {}) => {
  const ref = createRef<WheelController>();
  const view = render(
    <WheelContainer
      ref={ref}
      entries={ENTRIES}
      persist={false}
      {...props}
      settings={{ spinDurationMs: 1000, confetti: false, sound: { enabled: false }, ...props.settings }}
    />,
  );
  const handle = () => {
    if (!ref.current) throw new Error("no handle");
    return ref.current;
  };
  return { ...view, handle };
};

const advance = (ms = 2000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const spinButton = () => screen.getByRole("button", { name: "Spin the wheel" });
const editor = () => screen.getByRole("textbox", { name: "Entries" });
const status = () => screen.getAllByRole("status", { hidden: true }).find((node) => node.tagName === "P");
const press = (target: Element, init: object = { ctrlKey: true }) =>
  fireEvent.keyDown(target, { key: "Enter", ...init });

describe("WheelContainer", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "Date", "setTimeout", "clearTimeout"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the wheel with its editor, results and settings", () => {
    setup();
    expect(screen.getByRole("img", { name: "Wheel with 3 entries" })).toBeInTheDocument();
    expect(editor()).toHaveValue("Alice\nBob\nCarol");
    expect(screen.getByRole("heading", { name: /Results/ })).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });

  it("spins from the button, announces the winner and adds it to the results", async () => {
    const onSpinStart = vi.fn();
    const onSpinEnd = vi.fn();
    setup({ onSpinStart, onSpinEnd, settings: { showWinnerModal: false } });
    const button = spinButton();
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(status()).toHaveTextContent("Spinning…");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveFocus();
    await advance();
    expect(onSpinStart).toHaveBeenCalledTimes(1);
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
    const winner = onSpinEnd.mock.calls[0]?.[0].winner.label as string;
    expect(status()).toHaveTextContent(`Winner: ${winner}`);
    expect(within(screen.getByRole("region", { name: /Results/ })).getByRole("listitem")).toHaveTextContent(winner);
  });

  it("opens the pop-up and removes the winner on request", async () => {
    const onWinnerRemoved = vi.fn();
    const { handle } = setup({ onWinnerRemoved });
    act(() => void handle().spinTo("b"));
    await advance();
    expect(screen.getByRole("dialog")).toHaveTextContent("Bob");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onWinnerRemoved).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(editor()).toHaveValue("Alice\nCarol");
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])("spins with the keyboard shortcut (%o)", (init) => {
    const { handle } = setup();
    press(document.body, { key: "Enter" });
    expect(handle().isSpinning).toBe(false);
    press(document.body, init);
    expect(handle().isSpinning).toBe(true);
  });

  it("includes a name typed just before the shortcut", () => {
    const onSpinStart = vi.fn();
    setup({ onSpinStart });
    act(() => editor().focus());
    fireEvent.change(editor(), { target: { value: "Alice\nBob\nCarol\nDave" } });
    press(editor());
    const labels = onSpinStart.mock.calls[0]?.[0].entries.map((entry: { label: string }) => entry.label);
    expect(labels).toEqual(["Alice", "Bob", "Carol", "Dave"]);
  });

  it("ignores the shortcut from elsewhere on the page, and with several wheels needs focus", () => {
    const outside = document.createElement("input");
    document.body.append(outside);
    const first = setup();
    press(outside);
    expect(first.handle().isSpinning).toBe(false);
    outside.remove();

    const second = setup();
    press(document.body);
    expect(first.handle().isSpinning).toBe(false);
    expect(second.handle().isSpinning).toBe(false);
    press(second.container.querySelector("textarea") as Element);
    expect(first.handle().isSpinning).toBe(false);
    expect(second.handle().isSpinning).toBe(true);
  });

  it("can turn the shortcut off", () => {
    const { handle } = setup({ spinShortcut: false });
    press(document.body);
    expect(handle().isSpinning).toBe(false);
    expect(spinButton()).not.toHaveAttribute("aria-keyshortcuts");
  });

  it("explains an empty wheel and disables the button", () => {
    setup({ entries: [] });
    expect(spinButton()).toBeDisabled();
    expect(status()).toHaveTextContent("Add at least one entry to spin.");
  });

  it("reports a stopped spin and clears it on reset", async () => {
    const { handle } = setup();
    act(() => void handle().spin().catch(() => {}));
    await advance(200);
    act(() => handle().stop());
    expect(status()).toHaveTextContent("Spin stopped.");
    act(() => handle().reset());
    expect(status()).toBeEmptyDOMElement();
  });

  it("asks to try again when the backend fails", async () => {
    const onError = vi.fn();
    setup({ onError, requestWinner: () => Promise.reject(new Error("down")) });
    fireEvent.click(spinButton());
    await advance(5000);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "down" }));
    expect(status()).toHaveTextContent("Please try again");
  });

  it("hides every editing control when read-only", async () => {
    const { handle } = setup({ readOnly: true });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("Settings")).toBeNull();
    expect(screen.queryByRole("heading", { name: /Results/ })).toBeNull();
    expect(spinButton()).toHaveClass("sr-only");
    act(() => void handle().spinTo("a"));
    await advance();
    expect(screen.getByRole("dialog")).toHaveTextContent("Alice");
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("leaves spinning to the app when controlled without a backend", async () => {
    const onSpinEnd = vi.fn();
    const { handle } = setup({ controlled: true, onSpinEnd });
    expect(screen.queryByRole("button", { name: "Spin the wheel" })).toBeNull();
    press(document.body);
    expect(handle().isSpinning).toBe(false);
    act(() => void handle().spinTo("c"));
    await advance();
    expect(onSpinEnd).toHaveBeenCalledWith(expect.objectContaining({ winner: expect.objectContaining({ id: "c" }) }));
  });

  it("exposes list controls through the ref", () => {
    const { handle } = setup();
    act(() => handle().setEntries(["Zed", "Amy"]));
    expect(editor()).toHaveValue("Zed\nAmy");
    act(() => handle().sort("asc"));
    expect(editor()).toHaveValue("Amy\nZed");
    act(() => handle().reset());
    expect(editor()).toHaveValue("Alice\nBob\nCarol");
  });

  it("renders on the server", async () => {
    const { renderToString } = await import("react-dom/server");
    expect(renderToString(<WheelContainer entries={ENTRIES} />)).toContain("<canvas");
  });
});
