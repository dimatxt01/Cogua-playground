import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ReadError } from "./errors";
import type { Ask } from "./run";

export const DEFAULT_MODEL = "claude-haiku-5-5";
/** A hard ceiling on what one call can cost, thinking included. */
const MAX_OUTPUT_TOKENS = 6000;
const TIMEOUT_MS = 18_000;
/** Pinned, because the SDK otherwise follows ANTHROPIC_BASE_URL and would send people's keys wherever that points. */
const API_URL = "https://api.anthropic.com";

function toReadError(error: unknown): unknown {
  if (error instanceof Anthropic.APIUserAbortError) return error;
  if (
    error instanceof Anthropic.EnforcedSpendLimitReachedError ||
    error instanceof Anthropic.PaymentRequiredError
  )
    return new ReadError("limit");
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  )
    return new ReadError("bad_key");
  if (error instanceof Anthropic.RateLimitError) return new ReadError("busy");
  if (error instanceof Anthropic.APIError)
    return new ReadError(
      "down",
      `Anthropic API: ${error.status ?? "no response"} ${error.type ?? ""}`,
    );
  return error;
}

/** The only place that talks to the AI. */
export function askClaude(apiKey: string | undefined, model: string, signal?: AbortSignal): Ask {
  if (!apiKey) throw new ReadError("no_key");
  const client = new Anthropic({ apiKey, baseURL: API_URL, timeout: TIMEOUT_MS });

  return async ({ kind, system, message, schema }) => {
    const started = performance.now();
    const response = await client.messages
      .create(
        {
          model,
          max_tokens: MAX_OUTPUT_TOKENS,
          system,
          messages: [{ role: "user", content: message }],
          output_config: { effort: "low", format: zodOutputFormat(schema) },
        },
        // A failed retry only means the item gets flagged, so don't keep someone waiting for a second go.
        { signal, maxRetries: kind === "read" ? 1 : 0 },
      )
      .catch((error: unknown) => {
        throw toReadError(error);
      });

    if (response.stop_reason === "refusal") throw new ReadError("refused");
    const text = response.content.findLast((block) => block.type === "text")?.text;
    return {
      data: response.stop_reason === "end_turn" && text ? parseJson(text) : null,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
      stopReason: response.stop_reason ?? "unknown",
      ms: Math.round(performance.now() - started),
    };
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
