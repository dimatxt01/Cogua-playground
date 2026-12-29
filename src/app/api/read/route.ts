import { z } from "zod";
import { KEY_HEADER, MAX_RECIPE_LENGTH, type ReadEvent } from "@/intake/protocol";
import { ReadError, type ReadErrorCode } from "@/reader/errors";
import { askClaude, DEFAULT_MODEL } from "@/reader/extract";
import { readRecipe } from "@/reader/run";
import { PLANTED_ANSWER, PLANTED_SAMPLE_ID } from "@/samples/planted";
import { SAMPLES } from "@/samples/recipes";
import { allowRead } from "./limit";

export const maxDuration = 60;

const Body = z.object({ text: z.string(), planted: z.boolean().optional() });

const refuse = (code: ReadErrorCode, status: number) =>
  Response.json({ type: "error", code } satisfies ReadEvent, { status });

export async function POST(request: Request): Promise<Response> {
  const body = Body.safeParse(await request.json().catch(() => null));
  const text = body.data?.text.trim();
  if (!text) return refuse("empty", 400);
  if (text.length > MAX_RECIPE_LENGTH) return refuse("too_long", 413);

  const ownKey = request.headers.get(KEY_HEADER)?.trim();
  // People on their own key spend their own money, so only the shared key is limited.
  if (
    !ownKey &&
    !allowRead(request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local")
  )
    return refuse("busy", 429);

  const planted =
    body.data?.planted && text === SAMPLES.find((sample) => sample.id === PLANTED_SAMPLE_ID)?.text;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ReadEvent) => {
        if (!request.signal.aborted)
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const result = await readRecipe(text, {
          ask: askClaude(ownKey || process.env.ANTHROPIC_API_KEY, DEFAULT_MODEL, request.signal),
          model: DEFAULT_MODEL,
          onProgress: (progress) => send({ type: "progress", progress }),
          ...(planted && { plantedAnswer: PLANTED_ANSWER }),
        });
        console.log(JSON.stringify({ event: "recipe_read", status: result.status, ...result.run }));
        send({ type: "result", result });
      } catch (error) {
        const code = error instanceof ReadError ? error.code : "down";
        const attempts = error instanceof ReadError ? error.attempts : [];
        const costUsd = attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0);
        const event = request.signal.aborted ? "recipe_read_cancelled" : "recipe_read_failed";
        console.error(
          JSON.stringify({
            event,
            code,
            detail: error instanceof Error ? error.message : "unknown",
            costUsd,
            attempts,
          }),
        );
        send({ type: "error", code });
      } finally {
        if (!request.signal.aborted) controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
