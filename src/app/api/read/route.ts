import { z } from "zod";
import { KEY_HEADER, MAX_RECIPE_LENGTH, type ReadEvent } from "@/intake/protocol";
import { ReadError, type ReadErrorCode } from "@/reader/errors";
import { askClaude } from "@/reader/extract";
import { modelFromEnv } from "@/reader/model";
import { type Progress, type ReadResult, readRecipe } from "@/reader/run";
import { PLANTED_ANSWER, PLANTED_SAMPLE } from "@/samples/planted";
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
    const planted = body.data?.planted && text === PLANTED_SAMPLE.text;
    return readRecipe(text, {
      ask,
      model,
      onProgress,
      ...(planted && { plantedAnswer: PLANTED_ANSWER }),
    });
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
        send({ type: "error", code: error instanceof ReadError ? error.code : "down" });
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
  const code = error instanceof ReadError ? error.code : "down";
  const detail = error instanceof Error ? error.message : "unknown";
  const attempts = error instanceof ReadError ? error.attempts : [];
  const costUsd = attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0);
  console.error(JSON.stringify({ event, code, detail, model, costUsd, attempts }));
}
