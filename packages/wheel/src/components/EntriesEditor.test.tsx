import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeEntries, serializeEntries } from "../core/entries";
import type { WheelEntry } from "../core/types";
import { DEFAULT_COMMIT_DELAY_MS, EntriesEditor, type EntriesEditorProps } from "./EntriesEditor";

const START = normalizeEntries([
  { id: "c", label: "Carol" },
  { id: "a", label: "Alice", color: "#ff0000" },
  { id: "b", label: "Bob", weight: 2 },
]);

function Harness(props: Partial<EntriesEditorProps> & { initial?: WheelEntry[]; onCommit?: (e: WheelEntry[]) => void }) {
  const { initial = START, onCommit, ...rest } = props;
  const [entries, setEntries] = useState<WheelEntry[]>(initial);
  const [past, setPast] = useState<WheelEntry[][]>([]);
  return (
    <>
      <EntriesEditor
        entries={entries}
        onChange={(next) => {
          onCommit?.(next);
          setPast((p) => [...p, entries]);
          setEntries(next);
        }}
        onUndo={() => {
          const previous = past.at(-1);
          if (!previous) return;
          setPast((p) => p.slice(0, -1));
          setEntries(previous);
        }}
        canUndo={past.length > 0}
        {...rest}
      />
      <output data-testid="labels">{entries.map((e) => e.label).join(",")}</output>
      <button type="button" onClick={() => setEntries(normalizeEntries(["Zed", "Yan"]))}>
        external
      </button>
    </>
  );
}

const textbox = () => screen.getByRole("textbox", { name: "Entries" });
const button = (name: string) => screen.getByRole("button", { name });

describe("EntriesEditor", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = (props: Parameters<typeof Harness>[0] = {}) => {
    const user = userEvent.setup();
    render(<Harness {...props} />);
    return user;
  };

  it("shows one entry per line with weights and a count", () => {
    setup();
    expect(textbox()).toHaveValue("Carol\nAlice\nBob*2");
    expect(screen.getByTestId("entries-count")).toHaveTextContent("3");
    expect(screen.getByTestId("entries-count")).toHaveAccessibleName("3 entries on the wheel");
    expect(textbox()).toHaveAccessibleDescription(/Alice\*3/);
  });

  it("commits typing after a pause, as one change, keeping entry details", async () => {
    const onCommit = vi.fn();
    const user = setup({ onCommit });
    await user.click(textbox());
    await user.keyboard("{Control>}{End}{/Control}{Enter}Dave*3");
    expect(onCommit).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
    await act(async () => {
      await new Promise((r) => setTimeout(r, DEFAULT_COMMIT_DELAY_MS));
    });
    expect(onCommit).toHaveBeenCalledTimes(1);
    const next = onCommit.mock.calls[0]?.[0] as WheelEntry[];
    expect(next.map((e) => [e.label, e.weight])).toEqual([
      ["Carol", undefined],
      ["Alice", undefined],
      ["Bob", 2],
      ["Dave", 3],
    ]);
    expect(next[1]).toMatchObject({ id: "a", color: "#ff0000" });
    expect(screen.getByTestId("entries-count")).toHaveTextContent("4");
  });

  it("keeps the user's blank lines while typing", async () => {
    const user = setup();
    await user.click(textbox());
    await user.keyboard("{Control>}{End}{/Control}{Enter}{Enter}Dan");
    await act(async () => {
      await new Promise((r) => setTimeout(r, DEFAULT_COMMIT_DELAY_MS + 50));
    });
    expect(screen.getByTestId("labels")).toHaveTextContent("Carol,Alice,Bob,Dan");
    expect(textbox()).toHaveValue("Carol\nAlice\nBob*2\n\nDan");
  });

  it("waits for a pause in typing before committing", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const onCommit = vi.fn();
    setup({ onCommit });
    fireEvent.change(textbox(), { target: { value: "A" } });
    act(() => {
      vi.advanceTimersByTime(DEFAULT_COMMIT_DELAY_MS - 50);
    });
    fireEvent.change(textbox(), { target: { value: "AB" } });
    act(() => {
      vi.advanceTimersByTime(DEFAULT_COMMIT_DELAY_MS - 50);
    });
    expect(onCommit).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("labels")).toHaveTextContent("AB");
  });

  it("commits straight away on blur", () => {
    const onCommit = vi.fn();
    setup({ onCommit });
    fireEvent.change(textbox(), { target: { value: "Solo" } });
    fireEvent.blur(textbox());
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("labels")).toHaveTextContent("Solo");
  });

  it("shows entries changed from outside", async () => {
    const user = setup();
    await user.click(button("external"));
    expect(textbox()).toHaveValue("Zed\nYan");
  });

  it("sorts, shuffles, clears and undoes from the toolbar", async () => {
    const user = setup();
    await user.click(button("Sort A→Z"));
    expect(screen.getByTestId("labels")).toHaveTextContent("Alice,Bob,Carol");
    expect(textbox()).toHaveValue("Alice\nBob*2\nCarol");
    await user.click(button("Sort Z→A"));
    expect(screen.getByTestId("labels")).toHaveTextContent("Carol,Bob,Alice");
    await user.click(button("Shuffle"));
    expect(screen.getByTestId("labels").textContent?.split(",").sort()).toEqual(["Alice", "Bob", "Carol"]);
    await user.click(button("Clear"));
    expect(textbox()).toHaveValue("");
    expect(screen.getByTestId("entries-count")).toHaveTextContent("0");
    expect(button("Clear")).toBeDisabled();
    await user.click(button("Undo"));
    expect(screen.getByTestId("entries-count")).toHaveTextContent("3");
  });

  it("removes duplicates only when there are some", async () => {
    const user = setup({ initial: normalizeEntries(["Ann", "ann", "Ben"]) });
    await user.click(button("Remove duplicates"));
    expect(screen.getByTestId("labels")).toHaveTextContent("Ann,Ben");
    expect(button("Remove duplicates")).toBeDisabled();
  });

  it("commits pending typing before a toolbar action", async () => {
    const onCommit = vi.fn();
    const user = setup({ onCommit });
    fireEvent.change(textbox(), { target: { value: "Zoe\nAmy" } });
    await user.click(button("Sort A→Z"));
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("labels")).toHaveTextContent("Amy,Zoe");
  });

  it("undo discards uncommitted typing without touching saved changes", async () => {
    const onCommit = vi.fn();
    const user = setup({ onCommit });
    expect(button("Undo")).toBeDisabled();
    fireEvent.change(textbox(), { target: { value: "Changed" } });
    expect(button("Undo")).toBeEnabled();
    await user.click(button("Undo"));
    expect(textbox()).toHaveValue("Carol\nAlice\nBob*2");
    expect(onCommit).not.toHaveBeenCalled();
    expect(button("Undo")).toBeDisabled();
  });

  it("locks editing and the toolbar when disabled", () => {
    setup({ disabled: true });
    expect(textbox()).toHaveAttribute("readonly");
    expect(textbox()).toHaveAttribute("aria-disabled", "true");
    for (const name of ["Shuffle", "Sort A→Z", "Sort Z→A", "Remove duplicates", "Clear", "Undo"]) {
      expect(button(name)).toBeDisabled();
    }
  });

  it("hides undo without a handler and counts disabled entries separately", () => {
    render(
      <EntriesEditor
        entries={normalizeEntries([{ label: "On" }, { label: "Off", disabled: true }])}
        onChange={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.getByTestId("entries-count")).toHaveTextContent("1 (+1 off)");
  });

  it("handles thousands of entries", () => {
    const many = normalizeEntries(Array.from({ length: 3000 }, (_, i) => `Person ${i}`));
    const onCommit = vi.fn();
    setup({ initial: many, onCommit });
    expect(screen.getByTestId("entries-count")).toHaveTextContent("3000");
    const started = performance.now();
    fireEvent.change(textbox(), { target: { value: `${serializeEntries(many)}\nOne more` } });
    fireEvent.blur(textbox());
    expect(onCommit.mock.calls[0]?.[0]).toHaveLength(3001);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
