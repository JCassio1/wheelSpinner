import {
  computeTargetRotation,
  createLandingEasing,
  createSpinUpProfile,
  easeOutCubic,
  getCruiseOffset,
  getCruiseSpeed,
  getEasing,
  getHandoffDuration,
  getInitialSlope,
  getMaxOvershootAngle,
  getRampDuration,
  getSpinUpDuration,
  type EasingFn,
  type Slice,
} from "../core/spinMath";
import type { WheelSettings } from "../core/types";
import { now, runFrameLoop, type FrameLoopHandle } from "./frameLoop";

export const REDUCED_MOTION_FADE_MS = 400;
export const COAST_MS = 900;

export type SpinMotionOptions = {
  from: number;
  slices: readonly Slice[];
  settings: Pick<WheelSettings, "spinDurationMs" | "minFullRotations" | "easing" | "pointerPosition">;
  reducedMotion: boolean;
  onRotate: (rotation: number) => void;
  onFade: (opacity: number) => void;
};

type Glide = {
  start: number;
  from: number;
  distance: number;
  duration: number;
  easing: EasingFn;
  done: () => void;
};

type Fade = {
  start: number;
  target: number;
  swapped: boolean;
  done: () => void;
};

type Mode =
  | { kind: "idle" }
  | { kind: "cruise"; start: number; from: number; speed: number; ramp: number }
  | { kind: "glide"; glide: Glide }
  | { kind: "fade"; fade: Fade };

export class SpinMotion {
  private rotation: number;
  private mode: Mode = { kind: "idle" };
  private loop: FrameLoopHandle | null = null;
  private pendingLanding: { index: number; done: (rotation: number) => void } | null = null;
  private cancelled = false;

  constructor(private readonly options: SpinMotionOptions) {
    this.rotation = options.from;
  }

  get currentRotation(): number {
    return this.rotation;
  }

  startCruise(): void {
    if (this.cancelled || this.options.reducedMotion) return;
    const easing = getEasing(this.options.settings.easing);
    this.mode = {
      kind: "cruise",
      start: now(),
      from: this.rotation,
      speed: getCruiseSpeed(this.options.settings, easing),
      ramp: getRampDuration(this.options.settings.spinDurationMs),
    };
    this.ensureLoop();
  }

  land(index: number): Promise<number> {
    return new Promise((resolve) => {
      if (this.cancelled) return;
      const slice = this.options.slices[index];
      if (!slice) return;
      this.pendingLanding = { index, done: resolve };
      if (this.mode.kind !== "cruise") this.beginLanding(now());
      this.ensureLoop();
    });
  }

  coastToStop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.cancelled) return;
      this.pendingLanding = null;
      const speed = this.currentSpeed(now());
      if (this.options.reducedMotion || speed <= 0) {
        this.mode = { kind: "idle" };
        this.stopLoop();
        this.options.onFade(1);
        resolve();
        return;
      }
      this.mode = {
        kind: "glide",
        glide: {
          start: now(),
          from: this.rotation,
          distance: (speed * COAST_MS) / getInitialSlope(easeOutCubic),
          duration: COAST_MS,
          easing: easeOutCubic,
          done: resolve,
        },
      };
      this.ensureLoop();
    });
  }

  cancel(): void {
    this.cancelled = true;
    this.pendingLanding = null;
    this.mode = { kind: "idle" };
    this.stopLoop();
    this.options.onFade(1);
  }

  private currentSpeed(time: number): number {
    if (this.mode.kind !== "cruise") return 0;
    const { start, speed, ramp } = this.mode;
    const elapsed = time - start;
    return ramp > 0 && elapsed < ramp ? (speed * elapsed) / ramp : speed;
  }

  private beginLanding(time: number): void {
    const pending = this.pendingLanding;
    const slice = pending ? this.options.slices[pending.index] : undefined;
    if (!pending || !slice) return;
    this.pendingLanding = null;
    const { settings } = this.options;

    const target = computeTargetRotation({
      currentRotation: this.rotation,
      slice,
      pointerPosition: settings.pointerPosition,
      minFullRotations: settings.minFullRotations,
    });
    const done = () => pending.done(target.rotation);

    if (this.options.reducedMotion) {
      this.mode = { kind: "fade", fade: { start: time, target: target.rotation, swapped: false, done } };
      return;
    }

    const landing = createLandingEasing(settings.easing, target.distance, getMaxOvershootAngle(slice));
    const speed = this.currentSpeed(time);
    const duration =
      speed > 0 ? getHandoffDuration(target.distance, speed, landing) : settings.spinDurationMs;
    const easing =
      speed > 0
        ? landing
        : createSpinUpProfile(landing, getSpinUpDuration(duration) / Math.max(1, duration));

    this.mode = {
      kind: "glide",
      glide: { start: time, from: this.rotation, distance: target.distance, duration, easing, done },
    };
  }

  private ensureLoop(): void {
    if (this.loop || this.cancelled) return;
    this.loop = runFrameLoop((time) => this.frame(time));
  }

  private stopLoop(): void {
    this.loop?.cancel();
    this.loop = null;
  }

  private frame(time: number): boolean {
    const mode = this.mode;

    if (mode.kind === "cruise") {
      const elapsed = time - mode.start;
      this.rotate(mode.from + getCruiseOffset(elapsed, mode.speed, mode.ramp));
      if (this.pendingLanding && elapsed >= mode.ramp) this.beginLanding(time);
      return true;
    }

    if (mode.kind === "glide") {
      const { glide } = mode;
      const progress = glide.duration > 0 ? Math.min(1, (time - glide.start) / glide.duration) : 1;
      this.rotate(glide.from + glide.distance * glide.easing(progress));
      if (progress < 1) return true;
      return this.finish(glide.done);
    }

    if (mode.kind === "fade") {
      const { fade } = mode;
      const progress = Math.min(1, (time - fade.start) / REDUCED_MOTION_FADE_MS);
      if (!fade.swapped && progress >= 0.5) {
        fade.swapped = true;
        this.rotate(fade.target);
      }
      this.options.onFade(Math.abs(1 - progress * 2));
      if (progress < 1) return true;
      this.options.onFade(1);
      return this.finish(fade.done);
    }

    this.loop = null;
    return false;
  }

  private finish(done: () => void): boolean {
    this.mode = { kind: "idle" };
    this.loop = null;
    done();
    return false;
  }

  private rotate(rotation: number): void {
    this.rotation = rotation;
    this.options.onRotate(rotation);
  }
}
