import { Wheel } from "wheel-spinner";

const names = ["Alice", "Bob", "Carol", "Dave", "Eve", "Frank", "Grace", "Heidi", "Ivan"];

const weighted = [
  { label: "Common", weight: 5 },
  { label: "Uncommon", weight: 3 },
  { label: "Rare", weight: 1.5, color: "#0f172a" },
  { label: "A very long label that needs truncating", weight: 2 },
  { label: "Legendary", weight: 0.5, color: "#facc15" },
];

const many = Array.from({ length: 60 }, (_, i) => `Entry ${i + 1}`);

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Wheel Spinner</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Static rendering preview. Spinning arrives in the next step.
        </p>
      </header>
      <section className="grid gap-8 md:grid-cols-3">
        <figure className="flex flex-col gap-2">
          <Wheel entries={names} />
          <figcaption className="text-sm text-zinc-500">Equal entries, pointer right</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <Wheel entries={weighted} settings={{ pointerPosition: "top" }} />
          <figcaption className="text-sm text-zinc-500">Weighted, custom colours, pointer top</figcaption>
        </figure>
        <figure className="flex flex-col gap-2">
          <Wheel entries={many} settings={{ equalSlices: true }} />
          <figcaption className="text-sm text-zinc-500">60 entries</figcaption>
        </figure>
      </section>
    </main>
  );
}
