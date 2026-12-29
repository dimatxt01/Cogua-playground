import { z } from "zod";
import { KEY_HEADER, MAX_RECIPE_LENGTH, type ReadEvent } from "@/intake/protocol";
import { askClaude } from "@/reader/claude";
import { asReadError, type ReadErrorCode } from "@/reader/errors";
import { modelFromEnv } from "@/reader/model";
import { type Progress, type ReadResult, readRecipe } from "@/reader/run";
import { keepOneMistake, PLANTED_ANSWER, PLANTED_SAMPLE } from "@/samples/planted";
import { allowRead } from "./limit";

export const maxDuration = 60;

const Body = z.object({ text: z.string(), planted: z.boolean().optional() });

/** Reads a recipe and streams progress, then the result or an error, as one JSON object per line. */
export async function POST(request: Request): Promise<Response> {
  const body = Body.safeParse(await request.json().catch(() => null));
  const text = body.data?.text.trim();
  if (!text) return refuse("empty", 400);
  if (text.length > MAX_RECIPE_LENGTH) return refuse("too_long", 413);

  // Only reads on our key are limited. People who bring their own key pay for themselves.
  const ownKey = request.headers.get(KEY_HEADER)?.trim();
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!ownKey && !allowRead(visitor)) return refuse("busy", 429);

  const model = modelFromEnv();
  const read = (onProgress: (progress: Progress) => void) => {
    const ask = askClaude(ownKey || process.env.ANTHROPIC_API_KEY, model, request.signal);
    const isDemo = body.data?.planted && text === PLANTED_SAMPLE.text;
    if (!isDemo) return readRecipe(text, { ask, model, onProgress });
    const demo = { ask: keepOneMistake(ask), plantedAnswer: PLANTED_ANSWER };
    return readRecipe(text, { ...demo, model, onProgress });
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ReadEvent) => {
        if (request.signal.aborted) return;
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      try {
        const result = await read((progress) => send({ type: "progress", progress }));
        logRead(result);
        send({ type: "result", result });
      } catch (error) {
        logFailure(error, model, request.signal.aborted);
        send({ type: "error", code: asReadError(error).code });
      }
      if (!request.signal.aborted) controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}

const refuse = (code: ReadErrorCode, status: number) =>
  Response.json({ type: "error", code } satisfies ReadEvent, { status });

function logRead({ status, run }: ReadResult): void {
  console.log(JSON.stringify({ event: "recipe_read", status, ...run }));
}

function logFailure(error: unknown, model: string, cancelled: boolean): void {
  const event = cancelled ? "recipe_read_cancelled" : "recipe_read_failed";
  const { code, message, attempts, cause } = asReadError(error);
  // With a cause it is something we did not expect, so log where it came from.
  const detail = !cancelled && cause instanceof Error ? cause.stack : message;
  const costUsd = attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0);
  console.error(JSON.stringify({ event, code, detail, model, costUsd, attempts }));
}
