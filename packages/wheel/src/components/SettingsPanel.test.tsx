import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PALETTE, DEFAULT_SETTINGS, mergeSettings } from "../core/settings";
import type { WheelSettings, WheelSettingsInput } from "../core/types";
import { SettingsPanel, type SettingsPanelProps } from "./SettingsPanel";

type HarnessProps = Partial<Omit<SettingsPanelProps, "settings">> & {
  initial?: WheelSettingsInput;
  onPatch?: (p: WheelSettingsInput) => void;
};

function Harness({ onPatch, initial, ...props }: HarnessProps) {
  const [settings, setSettings] = useState<WheelSettings>(() => mergeSettings(initial));
  return (
    <>
      <SettingsPanel
        {...props}
        settings={settings}
        onChange={(patch) => {
          onPatch?.(patch);
          setSettings((s) => mergeSettings(patch, s));
        }}
      />
      <output data-testid="settings">{JSON.stringify(settings)}</output>
    </>
  );
}

const current = (): WheelSettings => JSON.parse(screen.getByTestId("settings").textContent ?? "{}") as WheelSettings;

describe("SettingsPanel", () => {
  it("groups settings into labelled sections", () => {
    render(<Harness />);
    for (const name of ["Spin", "Behaviour", "Sound", "Appearance"]) {
      expect(screen.getByRole("group", { name })).toBeInTheDocument();
    }
  });

  it("shows only the chosen sections", () => {
    render(<Harness sections={["sound"]} />);
    expect(screen.getByRole("group", { name: "Sound" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Spin" })).toBeNull();
  });

  it("changes the spin duration with the slider and shows seconds", () => {
    render(<Harness />);
    const slider = screen.getByRole("slider", { name: "Duration" });
    expect(slider).toHaveValue(String(DEFAULT_SETTINGS.spinDurationMs / 1000));
    fireEvent.change(slider, { target: { value: "7.5" } });
    expect(current().spinDurationMs).toBe(7500);
    expect(screen.getByText("7.5 s")).toBeInTheDocument();
  });

  it("commits number fields on Enter or blur, clamps them and reverts on Escape", async () => {
    const user = userEvent.setup();
    const onPatch = vi.fn();
    render(<Harness onPatch={onPatch} />);
    const turns = screen.getByRole("spinbutton", { name: "Minimum full turns" });
    await user.clear(turns);
    await user.type(turns, "8");
    expect(onPatch).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(current().minFullRotations).toBe(8);

    await user.clear(turns);
    await user.type(turns, "99");
    await user.tab();
    expect(current().minFullRotations).toBe(20);
    expect(turns).toHaveValue(20);

    await user.clear(turns);
    await user.type(turns, "3{Escape}");
    expect(turns).toHaveValue(20);

    await user.clear(turns);
    await user.tab();
    expect(turns).toHaveValue(20);
    expect(current().minFullRotations).toBe(20);
  });

  it("picks motion and pointer position", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Motion" }), "Overshoot");
    await user.selectOptions(screen.getByRole("combobox", { name: "Pointer" }), "Top");
    expect(current().easing).toBe("easeOutBack");
    expect(current().pointerPosition).toBe("top");
  });

  it("toggles behaviour switches", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("checkbox", { name: "Remove winner on next spin" }));
    await user.click(screen.getByRole("checkbox", { name: "Confetti" }));
    await user.click(screen.getByRole("checkbox", { name: "Allow duplicate names" }));
    expect(current()).toMatchObject({ autoRemoveWinner: true, confetti: false, allowDuplicates: false });
    expect(screen.getByRole("checkbox", { name: "Remove winner on next spin" })).toHaveAccessibleDescription(
      /until you spin again/,
    );
  });

  it("sets volume as a percentage and disables it when sound is off", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const volume = screen.getByRole("slider", { name: "Volume" });
    fireEvent.change(volume, { target: { value: "25" } });
    expect(current().sound.volume).toBeCloseTo(0.25);
    expect(screen.getByText("25%")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Sound effects" }));
    expect(current().sound.enabled).toBe(false);
    expect(volume).toBeDisabled();
  });

  it("edits, adds, removes and resets palette colours", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ palette: ["#ff0000", "rgb(0, 128, 0)"] }} />);
    const list = screen.getByRole("list", { name: "Colours" });
    expect(within(list).getByLabelText("Colour 2")).toHaveValue("#008000");

    fireEvent.input(within(list).getByLabelText("Colour 1"), { target: { value: "#123456" } });
    expect(current().palette).toEqual(["#123456", "rgb(0, 128, 0)"]);

    await user.click(screen.getByRole("button", { name: "Add colour" }));
    expect(current().palette).toEqual(["#123456", "rgb(0, 128, 0)", DEFAULT_PALETTE[0]]);

    await user.click(screen.getByRole("button", { name: "Remove colour 1" }));
    await user.click(screen.getByRole("button", { name: "Remove colour 1" }));
    expect(current().palette).toEqual([DEFAULT_PALETTE[0]]);
    expect(screen.getByRole("button", { name: "Remove colour 1" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Reset colours" }));
    expect(current().palette).toEqual([...DEFAULT_PALETTE]);
  });

  it("switches text colour between automatic and custom", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByLabelText("Custom text colour")).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "Text colour" }), "Custom");
    expect(current().textColor).toBe("#ffffff");
    fireEvent.input(screen.getByLabelText("Custom text colour"), { target: { value: "#111111" } });
    expect(current().textColor).toBe("#111111");
    await user.selectOptions(screen.getByRole("combobox", { name: "Text colour" }), "Automatic");
    expect(current().textColor).toBe("auto");
  });

  it("sets and clears the centre image on blur", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const field = screen.getByRole("textbox", { name: "Centre image URL" });
    await user.type(field, " https://example.test/logo.png ");
    expect(current().centerImageUrl).toBeUndefined();
    await user.tab();
    expect(current().centerImageUrl).toBe("https://example.test/logo.png");
    await user.clear(field);
    await user.keyboard("{Enter}");
    expect(current().centerImageUrl).toBe("");
  });

  it("disables every control when disabled", () => {
    render(<Harness disabled />);
    const controls = [
      ...screen.getAllByRole("slider"),
      ...screen.getAllByRole("spinbutton"),
      ...screen.getAllByRole("combobox"),
      ...screen.getAllByRole("checkbox"),
      ...screen.getAllByRole("button"),
      screen.getByRole("textbox"),
    ];
    for (const control of controls) expect(control).toBeDisabled();
  });
});
