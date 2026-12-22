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
  private cheer: Promise<AudioBuffer | null> | null = null;
  private winRequest = 0;
  private winSource: AudioBufferSourceNode | null = null;

  constructor(private settings: SoundSettings) {}

  update(settings: SoundSettings): void {
    this.settings = settings;
  }

  unlock(): void {
    if (!this.settings.enabled) return;
    const context = this.getContext();
    if (context?.state === "suspended") void context.resume().catch(() => {});
    if (this.settings.tickUrl) void this.load(this.settings.tickUrl);
    this.stopWin();
    void this.loadWin();
  }

  tick(time: number): boolean {
    if (!this.settings.enabled || !this.settings.tickUrl) return false;
    if (time - this.lastTick < TICK_MIN_GAP_MS) return false;
    this.lastTick = time;
    void this.playTick(this.settings.tickUrl);
    return true;
  }

  win(): void {
    if (!this.settings.enabled) return;
    void this.playWin();
  }

  stopWin(): void {
    this.winRequest++;
    const source = this.winSource;
    this.winSource = null;
    try {
      source?.stop();
    } catch {
      return;
    }
  }

  dispose(): void {
    this.stopWin();
    const context = this.context;
    this.context = null;
    this.cheer = null;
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

  private loadWin(): Promise<AudioBuffer | null> {
    if (this.settings.winUrl) return this.load(this.settings.winUrl);
    if (!this.settings.cheer) return Promise.resolve(null);
    this.cheer ??= import("./cheerSound")
      .then(({ DEFAULT_CHEER_URL }) => this.load(DEFAULT_CHEER_URL))
      .catch(() => null);
    return this.cheer;
  }

  private async playTick(url: string): Promise<void> {
    const context = this.getContext();
    if (!context) return;
    const buffer = await this.load(url);
    if (buffer && this.context === context) this.start(context, buffer);
  }

  private async playWin(): Promise<void> {
    const context = this.getContext();
    if (!context) return;
    this.stopWin();
    const request = this.winRequest;
    const buffer = await this.loadWin();
    if (!buffer || this.context !== context || this.winRequest !== request) return;
    const source = this.start(context, buffer);
    this.winSource = source;
    source.onended = () => {
      if (this.winSource === source) this.winSource = null;
    };
  }

  private start(context: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = this.settings.volume;
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
    return source;
  }
}
