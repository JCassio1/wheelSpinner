"use client";

import { useRef, useState } from "react";
import { Wheel, type EasingName, type SpinResult, type WheelEntryInput, type WheelHandle } from "wheel-spinner";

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

export function SpinDemo() {
  const wheel = useRef<WheelHandle>(null);
  const [easing, setEasing] = useState<EasingName>("easeOutCubic");
  const [status, setStatus] = useState("Click the wheel or press Spin.");

  const run = (spin: () => Promise<SpinResult> | undefined) => {
    spin()?.catch((error: Error) => setStatus(error.name === "AbortError" ? "Stopped." : error.message));
  };

  return (
    <section className="grid items-start gap-8 md:grid-cols-[minmax(0,420px)_1fr]">
      <Wheel
        ref={wheel}
        entries={entries}
        settings={{ easing, spinDurationMs: 4000 }}
        onSpinStart={() => setStatus("Spinning…")}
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
