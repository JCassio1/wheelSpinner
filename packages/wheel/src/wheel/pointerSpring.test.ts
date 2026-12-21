import { describe, expect, it } from "vitest";
import { getKickStrength, POINTER_MAX_DEFLECTION, PointerSpring } from "./pointerSpring";

const run = (spring: PointerSpring, ms: number) => {
  const samples: number[] = [];
  for (let t = 0; t < ms; t += 16) {
    spring.step(16);
    samples.push(spring.angle);
  }
  return samples;
};

describe("PointerSpring", () => {
  it("rests at zero until kicked", () => {
    const spring = new PointerSpring();
    expect(spring.isAtRest).toBe(true);
    run(spring, 200);
    expect(spring.angle).toBe(0);
  });

  it("flicks out, swings back past centre and settles", () => {
    const spring = new PointerSpring();
    spring.kick(0.5);
    expect(spring.isAtRest).toBe(false);
    const samples = run(spring, 1500);
    expect(Math.max(...samples)).toBeGreaterThan(0.1);
    expect(Math.min(...samples)).toBeLessThan(0);
    expect(spring.isAtRest).toBe(true);
  });

  it("never deflects past the limit, even when kicked rapidly", () => {
    const spring = new PointerSpring();
    for (let i = 0; i < 60; i++) {
      spring.kick(1);
      spring.step(16);
      expect(spring.angle).toBeLessThanOrEqual(POINTER_MAX_DEFLECTION);
    }
    expect(spring.angle).toBeGreaterThan(POINTER_MAX_DEFLECTION * 0.8);
  });

  it("ignores zero kicks and resets", () => {
    const spring = new PointerSpring();
    spring.kick(0);
    expect(spring.isAtRest).toBe(true);
    spring.kick(1);
    spring.step(16);
    spring.reset();
    expect(spring.isAtRest).toBe(true);
  });

  it("kicks harder the faster the wheel turns", () => {
    expect(getKickStrength(0)).toBe(0);
    expect(getKickStrength(1)).toBeLessThan(getKickStrength(10));
    expect(getKickStrength(100)).toBe(1);
  });
});
