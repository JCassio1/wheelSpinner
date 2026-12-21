import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SpinResult } from "../core/types";
import { WinnerModal, type WinnerModalProps } from "./WinnerModal";

const result = (label: string, extra: Partial<SpinResult["winner"]> = {}): SpinResult => ({
  winner: { id: label.toLowerCase(), label, ...extra },
  index: 0,
  spinId: `spin-${label}`,
  startedAt: 0,
  endedAt: 1,
  source: "client-random",
});

function Harness(props: Partial<WinnerModalProps>) {
  const [shown, setShown] = useState<SpinResult | null>(null);
  return (
    <>
      <button type="button" onClick={() => setShown(result("Alice", { color: "#ff0000" }))}>
        open
      </button>
      <WinnerModal result={shown} onClose={() => setShown(null)} {...props} />
    </>
  );
}

describe("WinnerModal", () => {
  it("renders nothing without a result", () => {
    render(<WinnerModal result={null} onClose={() => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("announces the winner in a labelled modal dialog and focuses Close", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "open" }));
    const dialog = screen.getByRole("dialog", { name: "We have a winner!" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Alice");
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("makes the rest of the page inert and locks scrolling while open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    await user.click(screen.getByRole("button", { name: "open" }));
    expect(container).toHaveAttribute("inert");
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(container).not.toHaveAttribute("inert");
    expect(document.body.style.overflow).toBe("");
  });

  it("keeps Tab inside the dialog", async () => {
    const user = userEvent.setup();
    render(<Harness onRemove={() => {}} />);
    await user.click(screen.getByRole("button", { name: "open" }));
    const close = screen.getByRole("button", { name: "Close" });
    const remove = screen.getByRole("button", { name: "Remove" });
    expect(close).toHaveFocus();
    await user.tab();
    expect(remove).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(remove).toHaveFocus();
  });

  it("closes with Escape and returns focus to where it was", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "open" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("closes when the backdrop is clicked but not the card", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "open" }));
    await user.click(screen.getByRole("dialog"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByTestId("winner-overlay"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Remove hands back the winner and closes", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    render(<Harness onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: "open" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ id: "alice" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hides Remove without a handler and uses a custom title", async () => {
    const user = userEvent.setup();
    render(<Harness title="And the winner is" />);
    await user.click(screen.getByRole("button", { name: "open" }));
    expect(screen.getByRole("dialog", { name: "And the winner is" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });

  it("fades in on the next frame", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "open" }));
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(screen.getByTestId("winner-overlay")).toHaveClass("opacity-100");
  });
});
