import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { toHexColor } from "../core/color";
import { DEFAULT_PALETTE, SPIN_DURATION_MAX_MS, SPIN_DURATION_MIN_MS } from "../core/settings";
import type { EasingName, PointerPosition, WheelSettings, WheelSettingsInput } from "../core/types";
import { buttonClass, cx, fieldClass, focusRing } from "./styles";

export type SettingsPanelSection = "spin" | "behavior" | "sound" | "appearance";

export const SETTINGS_PANEL_SECTIONS: readonly SettingsPanelSection[] = ["spin", "behavior", "sound", "appearance"];

export const EASING_LABELS: Readonly<Record<EasingName, string>> = {
  natural: "Natural",
  easeOutCubic: "Smooth",
  easeOutQuart: "Long glide",
  easeOutBack: "Overshoot",
};

export const MAX_ROTATIONS = 20;
export const MAX_VISIBLE_LABELS = 1000;
export const MAX_PALETTE_COLORS = 16;

export type SettingsPanelProps = {
  settings: WheelSettings;
  onChange: (patch: WheelSettingsInput) => void;
  disabled?: boolean;
  sections?: readonly SettingsPanelSection[];
  className?: string;
};

const FALLBACK_COLOR = "#888888";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <input
        id={id}
        type="checkbox"
        className={cx("mt-0.5 size-4 accent-blue-600", focusRing)}
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
      <div className="flex flex-col">
        <label htmlFor={id} className="text-sm">
          {label}
        </label>
        {hint ? (
          <span id={`${id}-hint`} className="text-xs text-zinc-600 dark:text-zinc-400">
            {hint}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Row({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <label htmlFor={htmlFor} className="text-sm">
        {label}
      </label>
      {children}
    </div>
  );
}

function NumberField({
  id,
  value,
  min,
  max,
  disabled,
  onCommit,
}: {
  id: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const parsed = Math.round(Number(draft));
    if (draft.trim() === "" || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commit();
    if (event.key === "Escape") setDraft(String(value));
  };

  return (
    <input
      id={id}
      type="number"
      inputMode="numeric"
      className={cx(fieldClass, "w-24 tabular-nums")}
      min={min}
      max={max}
      step={1}
      value={draft}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  );
}

function TextField({
  id,
  value,
  placeholder,
  disabled,
  onCommit,
}: {
  id: string;
  value: string;
  placeholder?: string;
  disabled: boolean;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    const next = draft.trim();
    if (next !== value) onCommit(next);
  };

  return (
    <input
      id={id}
      type="url"
      className={cx(fieldClass, "w-full")}
      value={draft}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
        if (event.key === "Escape") setDraft(value);
      }}
    />
  );
}

function nextPaletteColor(palette: readonly string[]): string {
  const used = new Set(palette.map((c) => toHexColor(c)));
  return DEFAULT_PALETTE.find((c) => !used.has(toHexColor(c))) ?? FALLBACK_COLOR;
}

export function SettingsPanel({
  settings,
  onChange,
  disabled = false,
  sections = SETTINGS_PANEL_SECTIONS,
  className,
}: SettingsPanelProps) {
  const id = useId();
  const show = (section: SettingsPanelSection) => sections.includes(section);
  const textColor = settings.textColor && settings.textColor !== "auto" ? settings.textColor : null;
  const seconds = settings.spinDurationMs / 1000;
  const volume = Math.round(settings.sound.volume * 100);

  const setPaletteColor = (index: number, color: string) =>
    onChange({ palette: settings.palette.map((c, i) => (i === index ? color : c)) });

  return (
    <div className={cx("grid gap-3 sm:grid-cols-2", className)}>
      {show("spin") ? (
        <Section title="Spin">
          <Row label="Duration" htmlFor={`${id}-duration`}>
            <div className="flex items-center gap-2">
              <input
                id={`${id}-duration`}
                type="range"
                className={cx("w-36 accent-blue-600", focusRing)}
                min={SPIN_DURATION_MIN_MS / 1000}
                max={SPIN_DURATION_MAX_MS / 1000}
                step={0.5}
                value={seconds}
                disabled={disabled}
                aria-valuetext={`${seconds} seconds`}
                onChange={(event) => onChange({ spinDurationMs: Number(event.target.value) * 1000 })}
              />
              <output htmlFor={`${id}-duration`} className="w-12 text-right text-sm tabular-nums">
                {seconds.toFixed(1)} s
              </output>
            </div>
          </Row>
          <Row label="Minimum full turns" htmlFor={`${id}-turns`}>
            <NumberField
              id={`${id}-turns`}
              value={settings.minFullRotations}
              min={1}
              max={MAX_ROTATIONS}
              disabled={disabled}
              onCommit={(minFullRotations) => onChange({ minFullRotations })}
            />
          </Row>
          <Row label="Motion" htmlFor={`${id}-easing`}>
            <select
              id={`${id}-easing`}
              className={fieldClass}
              value={settings.easing}
              disabled={disabled}
              onChange={(event) => onChange({ easing: event.target.value as EasingName })}
            >
              {(Object.keys(EASING_LABELS) as EasingName[]).map((name) => (
                <option key={name} value={name}>
                  {EASING_LABELS[name]}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Pointer" htmlFor={`${id}-pointer`}>
            <select
              id={`${id}-pointer`}
              className={fieldClass}
              value={settings.pointerPosition}
              disabled={disabled}
              onChange={(event) => onChange({ pointerPosition: event.target.value as PointerPosition })}
            >
              <option value="right">Right</option>
              <option value="top">Top</option>
            </select>
          </Row>
        </Section>
      ) : null}

      {show("behavior") ? (
        <Section title="Behaviour">
          <Toggle
            label="Remove winner on next spin"
            hint="The winner stays on the wheel until you spin again."
            checked={settings.autoRemoveWinner}
            disabled={disabled}
            onChange={(autoRemoveWinner) => onChange({ autoRemoveWinner })}
          />
          <Toggle
            label="Allow duplicate names"
            hint="Turning this off removes repeated names."
            checked={settings.allowDuplicates}
            disabled={disabled}
            onChange={(allowDuplicates) => onChange({ allowDuplicates })}
          />
          <Toggle
            label="Shuffle entries on load"
            checked={settings.shuffleOnLoad}
            disabled={disabled}
            onChange={(shuffleOnLoad) => onChange({ shuffleOnLoad })}
          />
          <Toggle
            label="Show winner pop-up"
            checked={settings.showWinnerModal}
            disabled={disabled}
            onChange={(showWinnerModal) => onChange({ showWinnerModal })}
          />
          <Toggle
            label="Confetti"
            checked={settings.confetti}
            disabled={disabled}
            onChange={(confetti) => onChange({ confetti })}
          />
        </Section>
      ) : null}

      {show("sound") ? (
        <Section title="Sound">
          <Toggle
            label="Sound effects"
            checked={settings.sound.enabled}
            disabled={disabled}
            onChange={(enabled) => onChange({ sound: { enabled } })}
          />
          <Row label="Volume" htmlFor={`${id}-volume`}>
            <div className="flex items-center gap-2">
              <input
                id={`${id}-volume`}
                type="range"
                className={cx("w-36 accent-blue-600", focusRing)}
                min={0}
                max={100}
                step={5}
                value={volume}
                disabled={disabled || !settings.sound.enabled}
                aria-valuetext={`${volume} percent`}
                onChange={(event) => onChange({ sound: { volume: Number(event.target.value) / 100 } })}
              />
              <output htmlFor={`${id}-volume`} className="w-12 text-right text-sm tabular-nums">
                {volume}%
              </output>
            </div>
          </Row>
        </Section>
      ) : null}

      {show("appearance") ? (
        <Section title="Appearance">
          <div className="flex flex-col gap-2">
            <span id={`${id}-palette`} className="text-sm">
              Colours
            </span>
            <ul aria-labelledby={`${id}-palette`} className="flex flex-wrap gap-2">
              {settings.palette.map((color, index) => (
                <li
                  key={index}
                  className="flex items-center rounded-md border border-zinc-300 dark:border-zinc-700"
                >
                  <input
                    type="color"
                    aria-label={`Colour ${index + 1}`}
                    className={cx("h-7 w-8 cursor-pointer rounded-l-md bg-transparent disabled:cursor-not-allowed", focusRing)}
                    value={toHexColor(color) ?? FALLBACK_COLOR}
                    disabled={disabled}
                    onChange={(event) => setPaletteColor(index, event.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={`Remove colour ${index + 1}`}
                    className={cx(
                      "px-1.5 text-sm text-zinc-600 hover:text-zinc-900 disabled:opacity-30 dark:text-zinc-400 dark:hover:text-zinc-100",
                      focusRing,
                    )}
                    disabled={disabled || settings.palette.length <= 1}
                    onClick={() => onChange({ palette: settings.palette.filter((_, i) => i !== index) })}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={buttonClass}
                disabled={disabled || settings.palette.length >= MAX_PALETTE_COLORS}
                onClick={() => onChange({ palette: [...settings.palette, nextPaletteColor(settings.palette)] })}
              >
                Add colour
              </button>
              <button
                type="button"
                className={buttonClass}
                disabled={disabled}
                onClick={() => onChange({ palette: [...DEFAULT_PALETTE] })}
              >
                Reset colours
              </button>
            </div>
          </div>
          <Row label="Text colour" htmlFor={`${id}-text`}>
            <div className="flex items-center gap-2">
              <select
                id={`${id}-text`}
                className={fieldClass}
                value={textColor ? "custom" : "auto"}
                disabled={disabled}
                onChange={(event) =>
                  onChange({ textColor: event.target.value === "auto" ? "auto" : "#ffffff" })
                }
              >
                <option value="auto">Automatic</option>
                <option value="custom">Custom</option>
              </select>
              {textColor ? (
                <input
                  type="color"
                  aria-label="Custom text colour"
                  className={cx("h-7 w-8 cursor-pointer rounded-md", focusRing)}
                  value={toHexColor(textColor) ?? "#ffffff"}
                  disabled={disabled}
                  onChange={(event) => onChange({ textColor: event.target.value })}
                />
              ) : null}
            </div>
          </Row>
          <Toggle
            label="Equal slices"
            hint="Ignore weights when drawing. Odds still follow weights."
            checked={settings.equalSlices}
            disabled={disabled}
            onChange={(equalSlices) => onChange({ equalSlices })}
          />
          <Row label="Hide labels above" htmlFor={`${id}-labels`}>
            <NumberField
              id={`${id}-labels`}
              value={settings.maxVisibleLabels}
              min={0}
              max={MAX_VISIBLE_LABELS}
              disabled={disabled}
              onCommit={(maxVisibleLabels) => onChange({ maxVisibleLabels })}
            />
          </Row>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-center`} className="text-sm">
              Centre image URL
            </label>
            <TextField
              id={`${id}-center`}
              value={settings.centerImageUrl ?? ""}
              placeholder="https://…"
              disabled={disabled}
              onCommit={(centerImageUrl) => onChange({ centerImageUrl })}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}
