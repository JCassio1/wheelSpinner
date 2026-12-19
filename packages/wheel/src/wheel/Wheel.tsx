import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { getActiveEntries, normalizeEntries } from "../core/entries";
import { mergeSettings } from "../core/settings";
import { computeSlices } from "../core/spinMath";
import type { WheelEntryInput, WheelSettingsInput } from "../core/types";
import { drawWheel } from "./drawWheel";
import { useDevicePixelRatio } from "./useDevicePixelRatio";
import { useElementSize } from "./useElementSize";
import { useImages } from "./useImages";

export type WheelProps = {
  entries: readonly WheelEntryInput[];
  settings?: WheelSettingsInput;
  size?: number;
  className?: string;
  style?: CSSProperties;
};

export function Wheel({ entries, settings, size: fixedSize, className, style }: WheelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(0);

  const merged = useMemo(() => mergeSettings(settings), [settings]);
  const active = useMemo(() => getActiveEntries(normalizeEntries(entries)), [entries]);
  const slices = useMemo(
    () => computeSlices(active, { equalSlices: merged.equalSlices }),
    [active, merged.equalSlices],
  );

  const measuredSize = useElementSize(containerRef, fixedSize === undefined);
  const size = fixedSize ?? measuredSize;
  const pixelRatio = useDevicePixelRatio();

  const imageUrls = useMemo(
    () => [merged.centerImageUrl, ...active.map((entry) => entry.imageUrl)],
    [merged.centerImageUrl, active],
  );
  const images = useImages(imageUrls);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size <= 0) return;
    const pixels = Math.round(size * pixelRatio);
    if (canvas.width !== pixels) canvas.width = pixels;
    if (canvas.height !== pixels) canvas.height = pixels;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    drawWheel(ctx, { slices, rotation: rotationRef.current, size, settings: merged, images });
  }, [slices, merged, size, pixelRatio, images]);

  const label =
    active.length === 0
      ? "Empty wheel"
      : `Wheel with ${active.length} ${active.length === 1 ? "entry" : "entries"}`;

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: "relative",
        width: fixedSize ?? "100%",
        aspectRatio: "1 / 1",
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        style={{ display: "block", width: "100%", height: "100%", touchAction: "manipulation" }}
      />
    </div>
  );
}
