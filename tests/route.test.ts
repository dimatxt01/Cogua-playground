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

let sent: { url: string; model: string }[];
function reply(...responses: Response[]) {
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    sent.push({ url: String(url), model: JSON.parse(String(init.body)).model });
    return responses.shift()!;
  });
}
async function post(body: object): Promise<{ type: string; [field: string]: unknown }> {
  const request = new Request("http://test/api/read", {
    method: "POST",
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
      { url: "https://api.anthropic.com/v1/messages", model: "claude-sonnet-5-6" },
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
