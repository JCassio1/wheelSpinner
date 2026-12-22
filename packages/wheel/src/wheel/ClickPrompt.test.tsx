import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ClickPrompt, getPromptLayout, getTopArc } from "./ClickPrompt";

describe("ClickPrompt", () => {
  it("runs the text along a curve and hides it from assistive technology", () => {
    const { container } = render(<ClickPrompt text="Click to spin" wheelSize={400} />);
    const text = screen.getByText("Click to spin");
    expect(text.tagName).toBe("textPath");
    const path = container.querySelector("defs path");
    expect(text.getAttribute("href")).toBe(`#${path?.id}`);
    expect(path?.getAttribute("d")).toContain(" A ");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps the arc centred at the top of the wheel", () => {
    expect(getTopArc(20, Math.PI)).toBe("M 30.000 50.000 A 20.000 20.000 0 0 1 70.000 50.000");
    expect(getTopArc(20, 4)).toContain(" 0 1 1 ");
  });

  it("keeps text readable on small wheels and stops it growing on large ones", () => {
    expect((getPromptLayout(7, 200).fontSize * 200) / 100).toBeCloseTo(14);
    expect((getPromptLayout(7, 1000).fontSize * 1000) / 100).toBeCloseTo(24);
  });

  it("widens, then shrinks, to fit long text without closing the circle", () => {
    const short = getPromptLayout(7, 400);
    const long = getPromptLayout(80, 400);
    expect(long.radius).toBeGreaterThan(short.radius);
    expect(long.fontSize).toBeLessThan(short.fontSize);
    expect(long.sweep).toBeLessThanOrEqual(5 + 1e-9);
  });
});
