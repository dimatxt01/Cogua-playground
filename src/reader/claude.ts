import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ReadError } from "./errors";
import type { Ask } from "./run";

/** Caps what one call can cost. Thinking counts too. */
const MAX_OUTPUT_TOKENS = 6000;
const TIMEOUT_MS = 18_000;
/** Set here because the SDK reads ANTHROPIC_BASE_URL, which could send keys to a proxy. */
const API_URL = "https://api.anthropic.com";

/** Every AI call goes through here. */
export function askClaude(apiKey: string | undefined, model: string, signal?: AbortSignal): Ask {
  if (!apiKey) throw new ReadError("no_key");
  const client = new Anthropic({ apiKey, baseURL: API_URL, timeout: TIMEOUT_MS, maxRetries: 0 });

  return async ({ mayResend, system, message, schema }) => {
    const started = performance.now();
    const send = () =>
      client.messages.create(
        {
          model,
          max_tokens: MAX_OUTPUT_TOKENS,
          system,
          messages: [{ role: "user", content: message }],
          output_config: { effort: "low", format: zodOutputFormat(schema) },
        },
        { signal },
      );
    const response = await send()
      .catch((error: unknown) => {
        if (mayResend && isUnanswered(error)) return send();
        throw error;
      })
      .catch((error: unknown) => {
        throw explain(error);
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

/** A timeout or a server error. Not "busy", because then we could be told to wait a minute. */
const isUnanswered = (error: unknown) =>
  error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.InternalServerError;

/** Turns an SDK error into one the app has a screen for. A cancelled call stays as it is. */
function explain(error: unknown): unknown {
  if (!(error instanceof Anthropic.APIError)) return error;
  if (error instanceof Anthropic.APIUserAbortError) return error;
  if (error instanceof Anthropic.EnforcedSpendLimitReachedError) return new ReadError("limit");
  if (error instanceof Anthropic.PaymentRequiredError) return new ReadError("limit");
  if (error instanceof Anthropic.AuthenticationError) return new ReadError("bad_key");
  if (error instanceof Anthropic.PermissionDeniedError) return new ReadError("bad_key");
  if (error instanceof Anthropic.RateLimitError) return new ReadError("busy");
  const detail = `Anthropic API: ${error.status ?? "no response"} ${error.type ?? ""}`;
  return new ReadError("down", detail);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
