"use client";

import { useState } from "react";
import {
  Wheel,
  useWheel,
  type EasingName,
  type RequestWinner,
  type SpinResult,
  type WheelEntryInput,
} from "wheel-spinner";

const entries: WheelEntryInput[] = [
  { id: "alice", label: "Alice" },
  { id: "bob", label: "Bob" },
  { id: "carol", label: "Carol" },
  { id: "dave", label: "Dave", weight: 2 },
  { id: "eve", label: "Eve" },
  { id: "frank", label: "Frank" },
  { id: "grace", label: "Grace" },
  { id: "heidi", label: "Heidi", disabled: true },
];

const easings: EasingName[] = ["natural", "easeOutCubic", "easeOutQuart", "easeOutBack"];

type Mode = "client" | "backend" | "backend-error" | "backend-timeout";

const modes: { value: Mode; label: string }[] = [
  { value: "client", label: "Client picks" },
  { value: "backend", label: "Fake backend picks (1.5 s)" },
  { value: "backend-error", label: "Fake backend fails" },
  { value: "backend-timeout", label: "Fake backend never answers (3 s timeout)" },
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const fakeBackend: Record<Exclude<Mode, "client">, RequestWinner> = {
  backend: async ({ entries: list }) => {
    await wait(1500);
    const pick = list[Math.floor(Math.random() * list.length)];
    if (!pick) throw new Error("No entries");
    return pick.id;
  },
  "backend-error": async () => {
    await wait(1200);
    throw new Error("Fake backend failed");
  },
  "backend-timeout": () => new Promise<string>(() => {}),
};

const buttonClass =
  "rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-40 dark:border-zinc-700";
const selectClass = "rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700";

export function SpinDemo() {
  const [mode, setMode] = useState<Mode>("client");
  const [status, setStatus] = useState("Click the wheel or press Spin.");

  const wheel = useWheel({
    entries,
    settings: { spinDurationMs: 4000, sound: { tickUrl: "/sounds/tick.wav" } },
    storageKey: "wheel-spinner-demo",
    requestWinner: mode === "client" ? undefined : fakeBackend[mode],
    requestTimeoutMs: 3000,
    onSpinStart: () => setStatus(mode === "client" ? "Spinning…" : "Waiting for the backend…"),
    onSpinEnd: (result) => setStatus(`Winner: ${result.winner.label} (${result.source})`),
    onError: (error) => setStatus(`Error: ${error.message}`),
  });

  const run = (spin: () => Promise<SpinResult>) => {
    spin().catch((error: Error) => {
      if (error.name === "AbortError") setStatus("Stopped.");
    });
  };

  return (
    <section className="grid items-start gap-8 md:grid-cols-[minmax(0,420px)_1fr]">
      <Wheel {...wheel.wheelProps} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
            disabled={wheel.isSpinning || wheel.activeEntries.length === 0}
            onClick={() => run(wheel.spin)}
          >
            Spin
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={wheel.isSpinning || !wheel.activeEntries.some((e) => e.id === "bob")}
            onClick={() => run(() => wheel.spinTo("bob"))}
          >
            Spin to Bob
          </button>
          <button type="button" className={buttonClass} disabled={!wheel.isSpinning} onClick={wheel.stop}>
            Stop
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} disabled={wheel.isSpinning} onClick={wheel.shuffle}>
            Shuffle
          </button>
          <button type="button" className={buttonClass} disabled={wheel.isSpinning} onClick={() => wheel.sort("asc")}>
            Sort A→Z
          </button>
          <button type="button" className={buttonClass} disabled={wheel.isSpinning} onClick={() => wheel.sort("desc")}>
            Sort Z→A
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={wheel.isSpinning || !wheel.canUndo}
            onClick={wheel.undo}
          >
            Undo
          </button>
          <button type="button" className={buttonClass} disabled={wheel.isSpinning} onClick={wheel.reset}>
            Reset
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            Winner
            <select className={selectClass} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              {modes.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            Easing
            <select
              className={selectClass}
              value={wheel.settings.easing}
              onChange={(e) => wheel.updateSettings({ easing: e.target.value as EasingName })}
            >
              {easings.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={wheel.settings.sound.enabled}
              onChange={(e) => wheel.updateSettings({ sound: { enabled: e.target.checked } })}
            />
            Sound
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={wheel.settings.autoRemoveWinner}
              onChange={(e) => wheel.updateSettings({ autoRemoveWinner: e.target.checked })}
            />
            Remove winner after spin
          </label>
        </div>

        <p className="text-lg font-medium" aria-live="polite">
          {status}
        </p>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">History ({wheel.history.length})</h3>
            <button
              type="button"
              className={buttonClass}
              disabled={wheel.history.length === 0}
              onClick={wheel.clearHistory}
            >
              Clear
            </button>
          </div>
          <ol className="flex max-h-40 flex-col gap-1 overflow-auto text-sm text-zinc-600 dark:text-zinc-400">
            {wheel.history.map((result) => (
              <li key={result.spinId}>
                {new Date(result.endedAt).toLocaleTimeString()} · {result.winner.label} · {result.source}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
