import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SpinResult } from "../core/types";
import { COPY_FEEDBACK_MS, ResultsPanel, formatResultsText } from "./ResultsPanel";

const results: SpinResult[] = ["Carol", "Bob", "Alice"].map((label, i) => ({
  winner: { id: label.toLowerCase(), label },
  index: i,
  spinId: `s${i}`,
  startedAt: 0,
  endedAt: Date.UTC(2026, 0, 1, 12, 0, 3 - i),
  source: "client-random",
}));

describe("ResultsPanel", () => {
  it("lists results newest first, numbered, with times", () => {
    render(<ResultsPanel history={results} formatTime={(t) => `t${new Date(t).getUTCSeconds()}`} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["3.Carolt3", "2.Bobt2", "1.Alicet1"]);
    expect(screen.getByRole("region", { name: "Results (3)" })).toBeInTheDocument();
  });

  it("shows an empty message and disables actions", () => {
    render(<ResultsPanel history={[]} onClear={() => {}} />);
    expect(screen.getByText("No spins yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
  });

  it("copies winner names, one per line, and says so", async () => {
    const user = userEvent.setup();
    render(<ResultsPanel history={results} />);
    await user.click(screen.getByRole("button", { name: "Copy" }));
    await expect(navigator.clipboard.readText()).resolves.toBe("Carol\nBob\nAlice");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
    await act(async () => {
      await new Promise((r) => setTimeout(r, COPY_FEEDBACK_MS + 50));
    });
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("reports when copying fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    render(<ResultsPanel history={results} />);
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(screen.getByRole("status")).toHaveTextContent("Could not copy");
  });

  it("clears through onClear and hides Clear without it", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const { rerender } = render(<ResultsPanel history={results} onClear={onClear} />);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalledTimes(1);
    rerender(<ResultsPanel history={results} />);
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  it("formats copied text", () => {
    expect(formatResultsText(results)).toBe("Carol\nBob\nAlice");
    expect(formatResultsText([])).toBe("");
  });
});
