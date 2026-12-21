import { getContrastTextColor } from "../core/color";
import { getPointerAngle, TAU, type Slice } from "../core/spinMath";
import type { WheelEntry, WheelSettings } from "../core/types";

export const FONT_FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const MIN_FONT_SIZE = 7;
const EMPTY_FILL = "#e5e7eb";
const POINTER_FILL = "#1f2937";
const SEPARATOR_LIMIT = 150;

export type WheelImages = ReadonlyMap<string, CanvasImageSource>;

export type WheelLayout = {
  size: number;
  cx: number;
  cy: number;
  radius: number;
  hubRadius: number;
  pointerLength: number;
};

export function getWheelLayout(size: number): WheelLayout {
  const pointerLength = size * 0.08;
  const radius = Math.max(0, size / 2 - pointerLength / 2 - 2);
  return {
    size,
    cx: size / 2,
    cy: size / 2,
    radius,
    hubRadius: radius * 0.12,
    pointerLength,
  };
}

export function getSliceColor(
  slice: Pick<Slice, "index"> & { entry: Pick<WheelEntry, "color"> },
  count: number,
  palette: readonly string[],
): string {
  if (slice.entry.color) return slice.entry.color;
  const size = palette.length;
  if (size === 0) return EMPTY_FILL;
  const isLast = slice.index === count - 1;
  const wrapsOntoFirst = count > 1 && isLast && slice.index % size === 0;
  const paletteIndex = wrapsOntoFirst && size > 2 ? (slice.index + 1) % size : slice.index % size;
  return palette[paletteIndex] ?? EMPTY_FILL;
}

export function truncateText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string {
  if (maxWidth <= 0) return "";
  if (measure(text) <= maxWidth) return text;
  const ellipsis = "…";
  if (measure(ellipsis) > maxWidth) return "";
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(text.slice(0, mid).trimEnd() + ellipsis) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return low === 0 ? ellipsis : text.slice(0, low).trimEnd() + ellipsis;
}

export function getChordLength(distance: number, sweep: number): number {
  return sweep >= Math.PI ? distance * 2 : 2 * distance * Math.sin(sweep / 2);
}

export function getLabelFontSize(radius: number, sweep: number): number {
  return Math.min(radius * 0.1, getChordLength(radius * 0.85, sweep) * 0.6);
}

function resolveColor(ctx: CanvasRenderingContext2D, color: string): string {
  ctx.fillStyle = "#000000";
  ctx.fillStyle = color;
  return String(ctx.fillStyle);
}

function getImageSize(image: CanvasImageSource): { width: number; height: number } {
  if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement) {
    return { width: image.naturalWidth || 1, height: image.naturalHeight || 1 };
  }
  if ("width" in image && typeof image.width === "number" && typeof image.height === "number") {
    return { width: image.width || 1, height: image.height || 1 };
  }
  return { width: 1, height: 1 };
}

function drawImageContained(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  x: number,
  y: number,
  box: number,
): void {
  const { width, height } = getImageSize(image);
  const scale = Math.min(box / width, box / height);
  const w = width * scale;
  const h = height * scale;
  ctx.drawImage(image, x + (box - w) / 2, y + (box - h) / 2, w, h);
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  cx: number,
  cy: number,
  radius: number,
): void {
  const { width, height } = getImageSize(image);
  const box = radius * 2;
  const scale = Math.max(box / width, box / height);
  const w = width * scale;
  const h = height * scale;
  ctx.drawImage(image, cx - w / 2, cy - h / 2, w, h);
}

function drawSliceContent(
  ctx: CanvasRenderingContext2D,
  slice: Slice,
  layout: WheelLayout,
  rotation: number,
  textColor: string,
  images: WheelImages | undefined,
): void {
  const { cx, cy, radius, hubRadius } = layout;
  let outer = radius * 0.93;
  const inner = hubRadius * 1.3;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(slice.centerAngle + rotation);

  const image = slice.entry.imageUrl ? images?.get(slice.entry.imageUrl) : undefined;
  if (image) {
    const box = Math.min(getChordLength(radius * 0.8, slice.sweep) * 0.7, radius * 0.22);
    if (box >= 12) {
      ctx.save();
      ctx.translate(outer - box / 2, 0);
      ctx.rotate(Math.PI / 2);
      drawImageContained(ctx, image, -box / 2, -box / 2, box);
      ctx.restore();
      outer -= box + radius * 0.03;
    }
  }

  const fontSize = getLabelFontSize(radius, slice.sweep);
  if (fontSize >= MIN_FONT_SIZE && outer > inner) {
    ctx.font = `600 ${fontSize.toFixed(1)}px ${FONT_FAMILY}`;
    ctx.fillStyle = textColor;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const label = truncateText(slice.entry.label, outer - inner, (t) => ctx.measureText(t).width);
    if (label) ctx.fillText(label, outer, 0);
  }

  ctx.restore();
}

function drawHub(
  ctx: CanvasRenderingContext2D,
  layout: WheelLayout,
  centerImage: CanvasImageSource | undefined,
): void {
  const { cx, cy, hubRadius } = layout;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, hubRadius, 0, TAU);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
  ctx.shadowBlur = hubRadius * 0.4;
  ctx.fill();
  ctx.restore();

  if (centerImage) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, hubRadius * 0.92, 0, TAU);
    ctx.clip();
    drawImageCover(ctx, centerImage, cx, cy, hubRadius * 0.92);
    ctx.restore();
  }
}

function drawPointer(
  ctx: CanvasRenderingContext2D,
  layout: WheelLayout,
  angle: number,
  deflection = 0,
): void {
  const { cx, cy, radius, pointerLength } = layout;
  const half = pointerLength * 0.45;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  if (deflection !== 0) {
    ctx.translate(radius + pointerLength * 0.5, 0);
    ctx.rotate(-deflection);
    ctx.translate(-(radius + pointerLength * 0.5), 0);
  }
  ctx.beginPath();
  ctx.moveTo(radius - pointerLength * 0.5, 0);
  ctx.lineTo(radius + pointerLength * 0.5, -half);
  ctx.lineTo(radius + pointerLength * 0.5, half);
  ctx.closePath();
  ctx.fillStyle = POINTER_FILL;
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = pointerLength * 0.15;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = Math.max(1.5, pointerLength * 0.05);
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.restore();
}

export type WheelDrawSettings = Pick<
  WheelSettings,
  "palette" | "textColor" | "pointerPosition" | "maxVisibleLabels" | "centerImageUrl"
>;

export type DrawWheelFaceOptions = {
  slices: readonly Slice[];
  size: number;
  settings: WheelDrawSettings;
  images?: WheelImages;
  rotation?: number;
};

export function drawWheelFace(ctx: CanvasRenderingContext2D, options: DrawWheelFaceOptions): void {
  const { slices, size, settings, images, rotation = 0 } = options;
  const layout = getWheelLayout(size);
  const { cx, cy, radius } = layout;
  const count = slices.length;
  if (radius <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fillStyle = EMPTY_FILL;
  ctx.fill();
  ctx.restore();

  const fills = slices.map((slice) => resolveColor(ctx, getSliceColor(slice, count, settings.palette)));

  slices.forEach((slice, i) => {
    ctx.beginPath();
    if (count > 1) ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, slice.startAngle + rotation, slice.endAngle + rotation);
    ctx.closePath();
    ctx.fillStyle = fills[i] ?? EMPTY_FILL;
    ctx.fill();
    if (count > 1 && count <= SEPARATOR_LIMIT) {
      ctx.lineWidth = Math.max(1, radius * 0.006);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.stroke();
    }
  });

  if (count > 0 && count <= settings.maxVisibleLabels) {
    const fixedText =
      settings.textColor && settings.textColor !== "auto" ? settings.textColor : undefined;
    slices.forEach((slice, i) => {
      const textColor = fixedText ?? getContrastTextColor(fills[i] ?? EMPTY_FILL);
      drawSliceContent(ctx, slice, layout, rotation, textColor, images);
    });
  }
}

function drawWheelBase(ctx: CanvasRenderingContext2D, layout: WheelLayout): void {
  const { cx, cy, radius } = layout;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fillStyle = EMPTY_FILL;
  ctx.shadowColor = "rgba(0, 0, 0, 0.2)";
  ctx.shadowBlur = radius * 0.04;
  ctx.fill();
  ctx.restore();
}

export function drawWheelOverlay(
  ctx: CanvasRenderingContext2D,
  options: { size: number; settings: WheelDrawSettings; images?: WheelImages; pointerDeflection?: number },
): void {
  const layout = getWheelLayout(options.size);
  const { cx, cy, radius } = layout;
  if (radius <= 0) return;

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.lineWidth = Math.max(2, radius * 0.02);
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();

  const { centerImageUrl, pointerPosition } = options.settings;
  const centerImage = centerImageUrl ? options.images?.get(centerImageUrl) : undefined;
  drawHub(ctx, layout, centerImage);
  drawPointer(ctx, layout, getPointerAngle(pointerPosition), options.pointerDeflection ?? 0);
}

export type DrawWheelOptions = {
  slices: readonly Slice[];
  rotation: number;
  size: number;
  settings: WheelDrawSettings;
  images?: WheelImages;
  pointerDeflection?: number;
};

export function drawWheel(ctx: CanvasRenderingContext2D, options: DrawWheelOptions): void {
  const { size } = options;
  ctx.clearRect(0, 0, size, size);
  const layout = getWheelLayout(size);
  if (layout.radius <= 0) return;
  drawWheelBase(ctx, layout);
  drawWheelFace(ctx, options);
  drawWheelOverlay(ctx, options);
}

export const BLUR_STEP_RADIANS = 0.02;
export const MAX_BLUR_SAMPLES = 16;

export function getBlurAngles(previous: number, current: number): number[] {
  const delta = current - previous;
  const samples = Math.min(MAX_BLUR_SAMPLES, Math.max(1, Math.ceil(Math.abs(delta) / BLUR_STEP_RADIANS)));
  if (samples === 1) return [current];
  return Array.from({ length: samples }, (_, i) => previous + (delta * (i + 1)) / samples);
}

export type DrawCachedWheelOptions = {
  face: CanvasImageSource;
  size: number;
  angles: readonly number[];
  settings: WheelDrawSettings;
  images?: WheelImages;
  pointerDeflection?: number;
};

export function drawCachedWheel(ctx: CanvasRenderingContext2D, options: DrawCachedWheelOptions): void {
  const { face, size, angles } = options;
  ctx.clearRect(0, 0, size, size);
  const layout = getWheelLayout(size);
  if (layout.radius <= 0) return;
  drawWheelBase(ctx, layout);

  ctx.save();
  angles.forEach((angle, i) => {
    ctx.globalAlpha = 1 / (i + 1);
    ctx.save();
    ctx.translate(layout.cx, layout.cy);
    ctx.rotate(angle);
    ctx.translate(-layout.cx, -layout.cy);
    ctx.drawImage(face, 0, 0, size, size);
    ctx.restore();
  });
  ctx.restore();
  ctx.globalAlpha = 1;

  drawWheelOverlay(ctx, options);
}
