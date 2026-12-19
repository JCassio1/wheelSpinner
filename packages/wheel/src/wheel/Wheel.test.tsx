import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Wheel } from "./Wheel";

describe("Wheel", () => {
  const originalRatio = window.devicePixelRatio;
  afterEach(() => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: originalRatio });
  });

  it("describes itself to assistive technology", () => {
    render(<Wheel entries={["Alice", "Bob", { label: "Off", disabled: true }]} size={300} />);
    expect(screen.getByRole("img", { name: "Wheel with 2 entries" })).toBeInTheDocument();
  });

  it("labels an empty wheel", () => {
    render(<Wheel entries={[]} size={300} />);
    expect(screen.getByRole("img", { name: "Empty wheel" })).toBeInTheDocument();
  });

  it("scales the canvas backing store by devicePixelRatio", () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 2 });
    render(<Wheel entries={["Alice"]} size={250} />);
    const canvas = screen.getByRole("img") as HTMLCanvasElement;
    expect(canvas.width).toBe(500);
    expect(canvas.height).toBe(500);
  });

  it("renders on the server without touching the DOM", async () => {
    const { renderToString } = await import("react-dom/server");
    expect(renderToString(<Wheel entries={["Alice"]} />)).toContain("<canvas");
  });
});
