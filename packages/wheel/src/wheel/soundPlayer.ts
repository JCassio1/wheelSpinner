import type { SoundSettings } from "../core/types";

export const TICK_MIN_GAP_MS = 35;

type AudioContextConstructor = new () => AudioContext;

function getAudioContextClass(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const scope = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext ?? scope.webkitAudioContext;
}

export class SoundPlayer {
  private context: AudioContext | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private lastTick = Number.NEGATIVE_INFINITY;

  constructor(private settings: SoundSettings) {}

  update(settings: SoundSettings): void {
    this.settings = settings;
  }

  unlock(): void {
    if (!this.settings.enabled) return;
    const context = this.getContext();
    if (context?.state === "suspended") void context.resume().catch(() => {});
    if (this.settings.tickUrl) void this.load(this.settings.tickUrl);
    if (this.settings.winUrl) void this.load(this.settings.winUrl);
  }

  tick(time: number): boolean {
    if (!this.settings.enabled || !this.settings.tickUrl) return false;
    if (time - this.lastTick < TICK_MIN_GAP_MS) return false;
    this.lastTick = time;
    void this.play(this.settings.tickUrl);
    return true;
  }

  win(): void {
    if (!this.settings.enabled || !this.settings.winUrl) return;
    void this.play(this.settings.winUrl);
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    this.buffers.clear();
    if (context && context.state !== "closed") void context.close().catch(() => {});
  }

  private getContext(): AudioContext | null {
    if (this.context) return this.context;
    const AudioContextClass = getAudioContextClass();
    if (!AudioContextClass) return null;
    try {
      this.context = new AudioContextClass();
    } catch {
      this.context = null;
    }
    return this.context;
  }

  private load(url: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(url);
    if (cached) return cached;
    const context = this.getContext();
    if (!context || typeof fetch !== "function") return Promise.resolve(null);
    const pending = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load sound ${url}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .catch(() => null);
    this.buffers.set(url, pending);
    return pending;
  }

  private async play(url: string): Promise<void> {
    const context = this.getContext();
    if (!context) return;
    const buffer = await this.load(url);
    if (!buffer || this.context !== context) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = this.settings.volume;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
  }
}
