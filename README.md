# Wheel Spinner

[![npm version](https://img.shields.io/npm/v/wheel-spinner)](https://www.npmjs.com/package/wheel-spinner)

A spinning name picker for React and Next.js. The browser or your server can choose the winner.

![The wheel next to its list of names](https://raw.githubusercontent.com/JCassio1/wheelSpinner/main/docs/wheel.png)

![The winner pop-up with confetti](https://raw.githubusercontent.com/JCassio1/wheelSpinner/main/docs/winner.png)

- `packages/wheel`: the `wheel-spinner` package
- `apps/demo`: a Next.js demo that uses it

## Install

Requires React 18 or later.

```bash
npm install wheel-spinner
```

The panels and buttons use Tailwind CSS 4. Add the package to your main CSS file, with the path relative to that file:

```css
@import "tailwindcss";
@source "../node_modules/wheel-spinner/dist";
```

## Use

```tsx
"use client";

import { WheelContainer } from "wheel-spinner";

const entries = ["Alice", "Bob", { id: "carol", label: "Carol", weight: 3 }];

export function Raffle() {
  return (
    <WheelContainer
      entries={entries}
      storageKey="raffle"
      settings={{ spinDurationMs: 7000, minFullRotations: 9 }}
      onSpinEnd={(result) => console.log(result.winner.label)}
    />
  );
}
```

People can spin by clicking the wheel, pressing the button, or using Ctrl+Enter (Cmd+Enter on Mac).

### Props

| Prop | Purpose |
| --- | --- |
| `entries` | Names, or objects with `label` and optional `id`, `weight`, `color`, `imageUrl`, `disabled`, `meta` |
| `settings` | Any of the settings below |
| `onSpinEnd` | Receives the result, including `winner` |
| `onSpinStart`, `onError` | Called when a spin starts or fails |
| `onEntriesChange`, `onSettingsChange`, `onWinnerRemoved` | Called when the user changes something |
| `requestWinner` | Async function that returns the winner's id |
| `requestTimeoutMs` | How long to wait for `requestWinner`. Default 8000 |
| `controlled` | The wheel never picks. Use `requestWinner` or `spinTo` |
| `readOnly` | Show only the wheel |
| `storageKey` | Where data is saved in the browser. Use a different key for each wheel |
| `persist` | Set to `false` to save nothing in the browser |

### Settings

| Setting | Default |
| --- | --- |
| `spinDurationMs` | `5000` |
| `minFullRotations` | `5` |
| `easing` | `"easeInOut"` (also `"natural"`, `"easeOutCubic"`, `"easeOutQuart"`, `"easeOutBack"`) |
| `autoRemoveWinner` | `false`. When on, the winner is removed at the start of the next spin |
| `showWinnerModal`, `confetti`, `allowDuplicates` | `true` |
| `shuffleOnLoad`, `equalSlices` | `false` |
| `pointerPosition` | `"right"` (also `"top"`) |
| `palette`, `textColor`, `centerImageUrl` | Slice colours, label colour, centre logo |
| `maxVisibleLabels` | `200` |
| `sound` | `{ enabled: true, cheer: true, volume: 0.6 }`. Use `tickUrl` and `winUrl` for your own sounds |

### Control it from code

Pass a ref of type `WheelController`:

```tsx
const wheel = useRef<WheelController>(null);

<WheelContainer ref={wheel} entries={entries} />
<button onClick={() => wheel.current?.spinTo("carol")}>Pick Carol</button>
```

It also has `spin`, `stop`, `setEntries`, `shuffle`, `sort`, `reset` and `isSpinning`.

## Let your server pick the winner

```tsx
<WheelContainer
  entries={entries}
  requestWinner={async () => {
    const response = await fetch("/api/spin", { method: "POST" });
    if (!response.ok) throw new Error("Spin failed");
    return (await response.json()).winnerId;
  }}
/>
```

```ts
import { pickWeightedEntry } from "wheel-spinner/core";

export async function POST() {
  const entries = await loadEntries();
  const { entry } = pickWeightedEntry(entries);
  await saveWinner(entry.id);
  return Response.json({ winnerId: entry.id });
}
```

`loadEntries` and `saveWinner` are your own database functions. The ids must match the ones on the wheel.

The demo route in [`apps/demo/app/api/spin`](https://github.com/JCassio1/wheelSpinner/tree/main/apps/demo/app/api/spin) trusts the entries sent by the browser. For real prizes, load them on the server as shown here.

## Run the demo

Requires Node 20 or later.

```bash
git clone https://github.com/JCassio1/wheelSpinner.git
cd wheelSpinner
npm install
npm run dev
```

Open http://localhost:3000.

## Extend it

- **Your own layout:** use `useWheel` with `Wheel`, `EntriesEditor`, `ResultsPanel`, `SettingsPanel` and `WinnerModal`. `WheelContainer.tsx` shows how they fit together.
- **New setting:** add it to `core/types.ts` and `core/settings.ts`, read it back in `wheel/storage.ts`, then add a control in `SettingsPanel.tsx`.
- **New spin motion:** add it to `EasingName` in `core/types.ts`, `EASINGS` in `core/spinMath.ts`, and `EASING_LABELS` in `SettingsPanel.tsx`.

These files are in `packages/wheel/src`. While working on the package, run `npm run dev:lib` next to the demo to rebuild on save.

Before you commit:

```bash
npm test
npm run typecheck
npm run lint
```

To try a local build in another app, run `npm pack -w wheel-spinner` and install the `.tgz` file it creates.

## License

MIT
