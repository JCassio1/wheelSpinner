// Smoke test: proves the test toolchain (jsdom, React, RTL, jest-dom and the
// browser stubs from setup.ts) is wired up. Real tests arrive with the code.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("test environment", () => {
  it("renders React components into jsdom", () => {
    render(<button type="button">Spin</button>);
    expect(screen.getByRole("button", { name: "Spin" })).toBeInTheDocument();
  });

  it("provides a 2D canvas context", () => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    expect(ctx).not.toBeNull();
    ctx?.fillRect(0, 0, 10, 10);
    expect(ctx?.measureText("abc").width).toBeGreaterThan(0);
  });

  it("provides ResizeObserver and matchMedia", () => {
    expect(typeof ResizeObserver).toBe("function");
    expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(false);
  });

  it("provides crypto.getRandomValues", () => {
    const values = crypto.getRandomValues(new Uint32Array(4));
    expect(values).toHaveLength(4);
  });
});
