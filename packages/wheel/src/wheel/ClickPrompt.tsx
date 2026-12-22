import { useEffect, useId, useRef, useState } from "react";

const CENTER = 50;
const MIN_RADIUS = 22;
const MAX_RADIUS = 36;
const PREFERRED_SWEEP = 2;
const MAX_SWEEP = 5;
const AVERAGE_CHARACTER_WIDTH = 0.55;
const BASELINE_SHIFT = 0.35;
const BAND_THICKNESS = 2;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function getPromptLayout(textWidth: number, wheelSize: number) {
  const pixels = clamp(wheelSize * 0.05, 14, 24);
  const wanted = wheelSize > 0 ? Math.min(12, (pixels / wheelSize) * 100) : 5;
  const radius = clamp((textWidth * wanted) / PREFERRED_SWEEP, MIN_RADIUS, MAX_RADIUS);
  const fontSize = textWidth > 0 ? Math.min(wanted, (MAX_SWEEP * radius) / textWidth) : wanted;
  return { radius, fontSize, sweep: (textWidth * fontSize) / radius };
}

export function getTopArc(radius: number, sweep: number): string {
  const x = radius * Math.sin(sweep / 2);
  const y = radius * Math.cos(sweep / 2);
  const point = (value: number) => value.toFixed(3);
  const large = sweep > Math.PI ? 1 : 0;
  return `M ${point(CENTER - x)} ${point(CENTER - y)} A ${point(radius)} ${point(radius)} 0 ${large} 1 ${point(CENTER + x)} ${point(CENTER - y)}`;
}

export function ClickPrompt({ text, wheelSize }: { text: string; wheelSize: number }) {
  const id = useId();
  const textRef = useRef<SVGTextElement>(null);
  const [measured, setMeasured] = useState<{ text: string; width: number } | null>(null);
  const textWidth = measured?.text === text ? measured.width : text.length * AVERAGE_CHARACTER_WIDTH;
  const { radius, fontSize, sweep } = getPromptLayout(textWidth, wheelSize);

  useEffect(() => {
    const element = textRef.current;
    if (!element || typeof element.getComputedTextLength !== "function") return;
    const width = element.getComputedTextLength() / parseFloat(getComputedStyle(element).fontSize);
    if (Number.isFinite(width) && width > 0) setMeasured({ text, width });
  }, [text]);

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        userSelect: "none",
      }}
    >
      <defs>
        <path id={id} d={getTopArc(radius - fontSize * BASELINE_SHIFT, 6)} />
      </defs>
      <path
        d={getTopArc(radius, sweep)}
        fill="none"
        stroke="rgba(24, 24, 27, 0.9)"
        strokeWidth={fontSize * BAND_THICKNESS}
        strokeLinecap="round"
      />
      <text ref={textRef} fill="#ffffff" fontWeight={600} style={{ fontSize }} textAnchor="middle">
        <textPath href={`#${id}`} startOffset="50%">
          {text}
        </textPath>
      </text>
    </svg>
  );
}
