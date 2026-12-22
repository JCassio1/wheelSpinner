import { afterEach, describe, expect, it, vi } from "vitest";
import { requestServerWinner } from "../../requestServerWinner";
import { POST } from "./route";
import { MAX_ENTRIES, spinResponseSchema } from "./schema";

const send = (body: unknown) =>
  POST(
    new Request("http://localhost/api/spin", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const pick = async (entries: unknown[]) => spinResponseSchema.parse(await (await send({ entries })).json());

describe("POST /api/spin", () => {
  it("returns one of the entries and a new spin id each time", async () => {
    const entries = [
      { id: "a", label: "Alice" },
      { id: "b", label: "Bob", weight: 3 },
    ];
    const first = await pick(entries);
    const second = await pick(entries);
    expect(["a", "b"]).toContain(first.winnerId);
    expect(first.spinId).not.toBe(second.spinId);
  });

  it("follows the weights", async () => {
    const entries = [
      { id: "a", label: "Alice", weight: 1 },
      { id: "b", label: "Bob", weight: 4 },
    ];
    const rounds = 600;
    let bob = 0;
    for (let i = 0; i < rounds; i++) if ((await pick(entries)).winnerId === "b") bob++;
    expect(bob / rounds).toBeGreaterThan(0.7);
    expect(bob / rounds).toBeLessThan(0.9);
  });

  it("never picks a disabled entry", async () => {
    const entries = [
      { id: "off", label: "Off", weight: 1000, disabled: true },
      { id: "on", label: "On" },
    ];
    for (let i = 0; i < 50; i++) expect((await pick(entries)).winnerId).toBe("on");
  });

  it.each([
    ["broken JSON", "{nope"],
    ["no entries field", {}],
    ["an empty list", { entries: [] }],
    ["only disabled entries", { entries: [{ id: "a", label: "A", disabled: true }] }],
    ["a missing id", { entries: [{ label: "A" }] }],
    ["repeated ids", { entries: [{ id: "a", label: "A" }, { id: "a", label: "B" }] }],
    ["a zero weight", { entries: [{ id: "a", label: "A", weight: 0 }] }],
    ["a text weight", { entries: [{ id: "a", label: "A", weight: "5" }] }],
    ["too many entries", { entries: Array.from({ length: MAX_ENTRIES + 1 }, (_, i) => ({ id: `${i}`, label: "x" })) }],
  ])("rejects %s with a 400", async (_, body) => {
    const response = await send(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toHaveProperty("error");
  });
});

describe("requestServerWinner", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const context = {
    spinId: "s",
    entries: [{ id: "a", label: "Alice", weight: 2, meta: { email: "private@example.test" } }],
  };

  it("sends only what the server needs and returns the winner's id", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => send(String(init.body)));
    vi.stubGlobal("fetch", fetchMock);
    await expect(requestServerWinner(context)).resolves.toBe("a");
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1].body))).toEqual({
      entries: [{ id: "a", label: "Alice", weight: 2 }],
    });
  });

  it("fails on an error status or an unexpected answer", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ error: "down" }, { status: 500 }));
    await expect(requestServerWinner(context)).rejects.toThrow("500");
    vi.stubGlobal("fetch", async () => Response.json({ hello: "there" }));
    await expect(requestServerWinner(context)).rejects.toThrow();
  });
});
