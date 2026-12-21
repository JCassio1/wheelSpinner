import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SOUND } from "../core/settings";
import { SoundPlayer, TICK_MIN_GAP_MS } from "./soundPlayer";

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = "suspended";
  destination = {};
  started: { buffer: unknown; volume: number }[] = [];
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
  decodeAudioData = vi.fn(async (data: ArrayBuffer) => ({ length: data.byteLength }));
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  createGain() {
    return { gain: { value: 1 }, connect: vi.fn() };
  }
  createBufferSource() {
    const source = {
      buffer: null as unknown,
      connect: vi.fn((gain: { gain: { value: number } }) => {
        source.gain = gain;
      }),
      gain: { gain: { value: 0 } },
      start: vi.fn(() => {
        this.started.push({ buffer: source.buffer, volume: source.gain.gain.value });
      }),
    };
    return source;
  }
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("SoundPlayer", () => {
  beforeEach(() => {
    FakeAudioContext.instances = [];
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("plays the tick at the configured volume after unlocking", async () => {
    const player = new SoundPlayer({ ...DEFAULT_SOUND, volume: 0.3 });
    player.unlock();
    expect(player.tick(0)).toBe(true);
    await flush();
    const context = FakeAudioContext.instances[0];
    expect(context?.resume).toHaveBeenCalled();
    expect(context?.started).toHaveLength(1);
    expect(context?.started[0]?.volume).toBe(0.3);
  });

  it("throttles ticks that come too close together", () => {
    const player = new SoundPlayer(DEFAULT_SOUND);
    expect(player.tick(1000)).toBe(true);
    expect(player.tick(1000 + TICK_MIN_GAP_MS - 1)).toBe(false);
    expect(player.tick(1000 + TICK_MIN_GAP_MS)).toBe(true);
  });

  it("stays silent when sound is disabled or there is no URL", async () => {
    const off = new SoundPlayer({ ...DEFAULT_SOUND, enabled: false });
    off.unlock();
    expect(off.tick(0)).toBe(false);
    off.win();
    const noUrl = new SoundPlayer({ enabled: true, volume: 1 });
    expect(noUrl.tick(0)).toBe(false);
    noUrl.win();
    await flush();
    expect(FakeAudioContext.instances.flatMap((c) => c.started)).toHaveLength(0);
  });

  it("plays the win sound and loads each URL once", async () => {
    const player = new SoundPlayer({ ...DEFAULT_SOUND, winUrl: "/win.wav" });
    player.unlock();
    player.win();
    player.win();
    await flush();
    expect(FakeAudioContext.instances[0]?.started).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("picks up new settings", async () => {
    const player = new SoundPlayer(DEFAULT_SOUND);
    player.update({ ...DEFAULT_SOUND, enabled: false });
    expect(player.tick(0)).toBe(false);
  });

  it("does nothing when Web Audio is unavailable", () => {
    vi.stubGlobal("AudioContext", undefined);
    const player = new SoundPlayer(DEFAULT_SOUND);
    expect(() => {
      player.unlock();
      player.tick(0);
      player.win();
      player.dispose();
    }).not.toThrow();
  });

  it("closes the audio context on dispose", () => {
    const player = new SoundPlayer(DEFAULT_SOUND);
    player.unlock();
    player.dispose();
    expect(FakeAudioContext.instances[0]?.close).toHaveBeenCalled();
  });
});
