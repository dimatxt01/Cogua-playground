import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/read/route";
import { SAMPLES } from "@/samples/recipes";

/** Runs the real route and the real Anthropic client. Only the network is replaced. */

const answer = {
  isRecipe: true,
  title: "Toast",
  servings: null,
  makes: null,
  leftOut: [],
  ingredients: [
    {
      name: "bread",
      amount: 2,
      unit: "slice",
      note: null,
      alternative: null,
      quote: "2 slices bread",
    },
  ],
};
const message = (over: object = {}) =>
  Response.json({
    id: "msg",
    type: "message",
    role: "assistant",
    model: "claude",
    content: [{ type: "text", text: JSON.stringify(answer) }],
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 1000 },
    ...over,
  });
const badKey = () =>
  Response.json({ type: "error", error: { type: "authentication_error" } }, { status: 401 });

const serverError = (status: number, headers = {}) =>
  Response.json({ type: "error", error: { type: "api_error" } }, { status, headers });

let sent: { url: string; model: string; key: string | null }[];
function reply(...responses: Response[]) {
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    const key = new Headers(init.headers).get("authorization");
    sent.push({ url: String(url), model: JSON.parse(String(init.body)).model, key });
    return responses.shift()!;
  });
}
async function post(
  body: object,
  headers: Record<string, string> = {},
): Promise<{ type: string; [field: string]: unknown }> {
  const request = new Request("http://test/api/read", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const lines = (await (await POST(request)).text()).trim().split("\n");
  return JSON.parse(lines.at(-1)!);
}

let logged: string[];
beforeEach(() => {
  sent = [];
  logged = [];
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("RECIPE_MODEL", "claude-sonnet-5-6");
  vi.spyOn(console, "log").mockImplementation((line) => void logged.push(line));
  vi.spyOn(console, "error").mockImplementation((line) => void logged.push(line));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/read", () => {
  it("reads with the model in RECIPE_MODEL and logs the run", async () => {
    reply(message());
    const event = await post({ text: "2 slices bread" });
    expect(event).toMatchObject({ type: "result", result: { title: "Toast" } });
    expect(sent).toEqual([
      {
        url: "https://api.anthropic.com/v1/messages",
        model: "claude-sonnet-5-6",
        key: "Bearer test-key",
      },
    ]);
    expect(JSON.parse(logged[0]!)).toMatchObject({
      event: "recipe_read",
      model: "claude-sonnet-5-6",
      costUsd: 0.012,
    });
  });

  it("logs the model and what was spent when a read fails", async () => {
    reply(message({ stop_reason: "max_tokens" }), badKey());
    expect(await post({ text: "2 slices bread" })).toEqual({ type: "error", code: "bad_key" });
    expect(JSON.parse(logged[0]!)).toMatchObject({
      event: "recipe_read_failed",
      code: "bad_key",
      model: "claude-sonnet-5-6",
      costUsd: 0.012,
    });
  });

  it("uses the planted answer only for the demo recipe", async () => {
    reply(message(), message(), message(), message());
    const pasta = SAMPLES.find((sample) => sample.id === "3-pasta")!.text;
    const demo = await post({ text: pasta, planted: true });
    expect(demo).toMatchObject({ result: { run: { attempts: [{ planted: true }, {}, {}] } } });
    const other = await post({ text: "2 slices bread", planted: true });
    expect(JSON.stringify(other)).not.toContain('"planted"');
  });

  it("asks for a key when there is none, without calling the AI", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
    reply();
    expect(await post({ text: "2 slices bread" })).toEqual({ type: "error", code: "no_key" });
    expect(sent).toEqual([]);
  });
});

describe("when Anthropic does not answer", () => {
  const text = "2 slices bread";

  it("sends the first call again once", async () => {
    reply(serverError(500), message());
    expect(await post({ text })).toMatchObject({ type: "result" });
    expect(sent).toHaveLength(2);
  });

  it("does not send later calls again, so the read ends in time", async () => {
    reply(message({ stop_reason: "max_tokens" }), serverError(500), message());
    expect(await post({ text })).toEqual({ type: "error", code: "down" });
    expect(sent).toHaveLength(2);
  });

  it("says it is busy right away, however long Anthropic asks to wait", async () => {
    reply(serverError(429, { "retry-after": "50" }), message());
    expect(await post({ text })).toEqual({ type: "error", code: "busy" });
    expect(sent).toHaveLength(1);
  });
});

describe("who pays and how much", () => {
  const from = (visitor: string) => ({ "x-forwarded-for": visitor });

  it("refuses text over 6,000 characters without calling the AI", async () => {
    reply();
    expect(await post({ text: "a".repeat(6001) })).toEqual({ type: "error", code: "too_long" });
    expect(sent).toEqual([]);
  });

  it("allows 10 reads a minute per visitor, and no limit on their own key", async () => {
    reply(...Array.from({ length: 12 }, () => message()));
    const read = (headers: Record<string, string>) => post({ text: "2 slices bread" }, headers);
    for (let i = 0; i < 10; i++) expect((await read(from("1.1.1.1"))).type).toBe("result");
    expect(await read(from("1.1.1.1"))).toEqual({ type: "error", code: "busy" });
    expect((await read(from("2.2.2.2"))).type).toBe("result");
    expect((await read({ ...from("1.1.1.1"), "x-anthropic-key": "their-key" })).type).toBe(
      "result",
    );
    expect(sent.map((call) => call.key)).toEqual([
      ...Array(11).fill("Bearer test-key"),
      "Bearer their-key",
    ]);
  });
});
