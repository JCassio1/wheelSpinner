// Global test setup: jest-dom matchers, React Testing Library cleanup and
// small stand-ins for browser APIs that jsdom does not implement.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => {
  cleanup();
});

/**
 * jsdom has no canvas implementation: getContext() returns null and logs a
 * "not implemented" error. Tests never inspect pixels, so a fake 2D context
 * whose methods are no-op spies is enough for rendering code to run.
 */
function createFakeContext2D(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const state: Record<PropertyKey, unknown> = {
    canvas,
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    globalAlpha: 1,
  };
  const methods = new Map<PropertyKey, ReturnType<typeof vi.fn>>();

  return new Proxy(state, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === "measureText") {
        // Rough width estimate so truncation logic has something to work with.
        return (text: string) => ({ width: text.length * 6 }) as TextMetrics;
      }
      let fn = methods.get(prop);
      if (!fn) {
        fn = vi.fn();
        methods.set(prop, fn);
      }
      return fn;
    },
    set(target, prop, value: unknown) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
  configurable: true,
  value: function getContext(this: HTMLCanvasElement, type: string) {
    if (type !== "2d") return null;
    let ctx = contexts.get(this);
    if (!ctx) {
      ctx = createFakeContext2D(this);
      contexts.set(this, ctx);
    }
    return ctx;
  },
});

class FakeResizeObserver implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = FakeResizeObserver;
}

if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}
