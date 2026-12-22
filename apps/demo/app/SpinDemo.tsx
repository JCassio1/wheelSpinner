"use client";

import { useRef, useState } from "react";
import {
  WheelContainer,
  type RequestWinner,
  type WheelController,
  type WheelEntryInput,
  type WheelSettingsInput,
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

const settings: WheelSettingsInput = {
  spinDurationMs: 7000,
  minFullRotations: 9,
  sound: { tickUrl: "/sounds/tick.wav" },
};

const buttonClass = "rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700";
const selectClass = "min-w-0 rounded-md border border-zinc-300 bg-transparent px-2 py-1 dark:border-zinc-700";

export function SpinDemo() {
  const [mode, setMode] = useState<Mode>("client");
  const [readOnly, setReadOnly] = useState(false);
  const wheelRef = useRef<WheelController>(null);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex max-w-full items-center gap-2">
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
          <input type="checkbox" checked={readOnly} onChange={(e) => setReadOnly(e.target.checked)} />
          Wheel only
        </label>
        <button
          type="button"
          className={buttonClass}
          onClick={() => wheelRef.current?.spinTo("bob").catch(() => {})}
        >
          Spin to Bob
        </button>
        <button type="button" className={buttonClass} onClick={() => wheelRef.current?.stop()}>
          Stop
        </button>
        <button type="button" className={buttonClass} onClick={() => wheelRef.current?.reset()}>
          Reset
        </button>
      </div>
      <WheelContainer
        ref={wheelRef}
        className={readOnly ? "mx-auto max-w-xl" : undefined}
        entries={entries}
        settings={settings}
        storageKey="wheel-spinner-demo"
        readOnly={readOnly}
        requestWinner={mode === "client" ? undefined : fakeBackend[mode]}
        requestTimeoutMs={3000}
      />
    </section>
  );
}
