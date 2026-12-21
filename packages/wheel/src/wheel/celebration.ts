import type confettiModule from "canvas-confetti";
import { runFrameLoop, type FrameLoopHandle } from "./frameLoop";

export type ConfettiFn = typeof confettiModule;

export const STREAM_INTERVAL_MS = 120;
export const CELEBRATION_MS = 3000;

export const loadConfetti = async (): Promise<ConfettiFn> => (await import("canvas-confetti")).default;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export class Celebration {
  private loop: FrameLoopHandle | null = null;
  private confetti: ConfettiFn | null = null;
  private generation = 0;

  constructor(private readonly load: () => Promise<ConfettiFn> = loadConfetti) {}

  get isRunning(): boolean {
    return this.loop !== null;
  }

  start(colors?: readonly string[], durationMs: number = CELEBRATION_MS): void {
    this.stop();
    if (prefersReducedMotion()) return;
    const generation = this.generation;
    const palette = colors && colors.length > 0 ? [...colors] : undefined;

    void this.load()
      .then((confetti) => {
        if (generation !== this.generation) return;
        this.confetti = confetti;
        void confetti({
          particleCount: 160,
          spread: 100,
          startVelocity: 48,
          origin: { y: 0.6 },
          colors: palette,
          disableForReducedMotion: true,
        });
        let last = Number.NEGATIVE_INFINITY;
        let startedAt: number | null = null;
        this.loop = runFrameLoop((time) => {
          startedAt ??= time;
          if (time - startedAt >= durationMs) {
            this.loop = null;
            return false;
          }
          if (time - last >= STREAM_INTERVAL_MS) {
            last = time;
            void confetti({
              particleCount: 3,
              angle: 60,
              spread: 55,
              startVelocity: 55,
              origin: { x: 0, y: 0.7 },
              colors: palette,
              disableForReducedMotion: true,
            });
            void confetti({
              particleCount: 3,
              angle: 120,
              spread: 55,
              startVelocity: 55,
              origin: { x: 1, y: 0.7 },
              colors: palette,
              disableForReducedMotion: true,
            });
          }
          return true;
        });
      })
      .catch(() => {});
  }

  stop(): void {
    this.generation++;
    this.loop?.cancel();
    this.loop = null;
    this.confetti?.reset();
  }
}
