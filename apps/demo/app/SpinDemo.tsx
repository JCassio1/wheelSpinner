"use client";

import { useRef, useState } from "react";
import {
  Wheel,
  type EasingName,
  type RequestWinner,
  type SpinResult,
  type WheelEntryInput,
  type WheelHandle,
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

const easings: EasingName[] = ["easeOutCubic", "easeOutQuart", "easeOutBack"];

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

export function SpinDemo() {
  const wheel = useRef<WheelHandle>(null);
  const [easing, setEasing] = useState<EasingName>("easeOutCubic");
  const [mode, setMode] = useState<Mode>("client");
  const [status, setStatus] = useState("Click the wheel or press Spin.");

  const run = (spin: () => Promise<SpinResult> | undefined) => {
    spin()?.catch((error: Error) => {
      if (error.name === "AbortError") setStatus("Stopped.");
    });
  };

  return (
    <section className="grid items-start gap-8 md:grid-cols-[minmax(0,420px)_1fr]">
      <Wheel
        ref={wheel}
        entries={entries}
        settings={{ easing, spinDurationMs: 4000 }}
        requestWinner={mode === "client" ? undefined : fakeBackend[mode]}
        requestTimeoutMs={3000}
        onSpinStart={() => setStatus(mode === "client" ? "Spinning…" : "Waiting for the backend…")}
        onError={(error) => setStatus(`Error: ${error.message}`)}
        onSpinEnd={(result) => setStatus(`Winner: ${result.winner.label} (${result.source})`)}
      />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-zinc-900 px-4 py-2 text-white dark:bg-zinc-100 dark:text-zinc-900"
            onClick={() => run(() => wheel.current?.spin())}
          >
            Spin
          </button>
          <button
            type="button"
            className="rounded-md border border-zinc-300 px-4 py-2 dark:border-zinc-700"
            onClick={() => run(() => wheel.current?.spinTo("bob"))}
          >
            Spin to Bob
          </button>
          <button
            type="button"
            className="rounded-md border border-zinc-300 px-4 py-2 dark:border-zinc-700"
            onClick={() => wheel.current?.stop()}
          >
            Stop
          </button>
        </div>
        <label className="flex items-center gap-2 text-sm">
          Winner
          <select
            className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
            value={mode}
            onChange={(event) => setMode(event.target.value as Mode)}
          >
            {modes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          Easing
          <select
            className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700"
            value={easing}
            onChange={(event) => setEasing(event.target.value as EasingName)}
          >
            {easings.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-lg font-medium" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  );
}
