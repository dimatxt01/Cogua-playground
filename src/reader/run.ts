import type { z } from "zod";
import type { Rule } from "./check";
import { costOf, type Usage } from "./cost";
import { asReadError, ReadError } from "./errors";
import { applyFixes, notIngredientsIn } from "./fixes";
import { firstMessage, matchFixes, PROMPT_VERSION, retryMessage, SYSTEM } from "./prompt";
import { answerFor, findRejected, nameFor, type Rejected, type Tried } from "./rejected";
import { NOT_A_RECIPE, toRecipe } from "./result";
import {
  type FirstRead,
  FirstReadSchema,
  type Fix,
  type Ingredient,
  type LeftOut,
  RetrySchema,
  type Servings,
} from "./schema";

/** So at most three answers per recipe: the first one and two retries. */
export const MAX_RETRIES = 2;
/** No new calls after this. One can take 18 seconds, and the route has to answer within 60. */
const LAST_CALL_AFTER_MS = 36_000;
/** Keeps the retry message small on a bad read. The rest is flagged for the user. */
const MAX_FIXES_PER_RETRY = 25;

/** Sends one message to the AI. The real one is askClaude in claude.ts, and tests pass a fake. */
export type Ask = (request: {
  /** Whether to send it once more if nobody answers. That doubles how long it can take. */
  mayResend: boolean;
  system: string;
  message: string;
  schema: z.ZodType;
}) => Promise<{
  data: unknown;
  usage: Usage;
  stopReason: string;
  ms: number;
}>;

export type Failure = {
  item: string;
  rule: Rule | "unreadable_answer" | "no_answer";
  message: string;
  /** The part of the answer that failed. null when it was skipped or there was no answer. */
  tried: Tried;
};
export type Attempt = {
  kind: "read" | "retry";
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  failed: Failure[];
  /** Set on the demo's hand-written wrong answer. */
  planted?: true;
};
export type RunLog = {
  id: string;
  at: string;
  model: string;
  promptVersion: string;
  attempts: Attempt[];
  needsLook: string[];
  costUsd: number;
  ms: number;
};
/** why is the rule that still fails, or null when the row is fine. */
export type Row = Ingredient & { id: string; state: "ok" | "needs_look"; why: Rule | null };
export type ReadResult = {
  status: "ok" | "not_a_recipe";
  title: string | null;
  servings: Servings | null;
  makes: string | null;
  ingredients: Row[];
  missed: { id: string; quote: string }[];
  leftOut: LeftOut[];
  run: RunLog;
};
export type Progress =
  | { step: "reading" }
  | { step: "checking"; found: number }
  | { step: "retrying"; items: string[]; attempt: number };

type Options = {
  ask: Ask;
  model: string;
  onProgress?: (progress: Progress) => void;
  plantedAnswer?: FirstRead;
};

/** Reads the recipe, checks the answer, sends back what failed, and flags what is still wrong. */
export async function readRecipe(
  source: string,
  { ask, model, onProgress, plantedAnswer }: Options,
): Promise<ReadResult> {
  const calls = new Calls(source, ask, model);
  try {
    onProgress?.({ step: "reading" });
    let answer = plantedAnswer ? calls.plant(plantedAnswer) : await calls.firstRead();
    if (!answer.isRecipe || answer.ingredients.length === 0) {
      return { ...NOT_A_RECIPE, run: calls.log([]) };
    }

    onProgress?.({ step: "checking", found: answer.ingredients.length });
    const notIngredients = new Set<string>();
    let rejected = findRejected(source, answer, notIngredients);
    calls.addFailures(answer, rejected);

    while (calls.canCallAgain()) {
      const toFix = rejected.filter(canAiFix).slice(0, MAX_FIXES_PER_RETRY);
      if (toFix.length === 0) break;
      const items = toFix.map((entry) => nameFor(answer, entry));
      onProgress?.({ step: "retrying", items, attempt: calls.attempts.length });

      const fixes = await calls.retry(answer, toFix);
      if (fixes) {
        const matched = matchFixes(toFix, fixes);
        answer = applyFixes(source, answer, matched);
        for (const quote of notIngredientsIn(matched)) notIngredients.add(quote);
        rejected = findRejected(source, answer, notIngredients);
      }
      calls.addFailures(answer, rejected);
      // Nobody answered. Keep what we have, and let the user check the rest.
      if (!fixes) break;
    }

    const recipe = toRecipe(source, answer, rejected);
    const needsLook = [
      ...recipe.ingredients.filter((row) => row.state === "needs_look").map((row) => row.name),
      ...recipe.missed.map((entry) => entry.quote),
      ...(rejected.some((entry) => entry.kind === "servings") ? ["servings"] : []),
    ];
    return { ...recipe, run: calls.log(needsLook) };
  } catch (error) {
    // A failed or cancelled read can cost money too, so the error carries the calls made so far.
    const failure = asReadError(error);
    failure.attempts = calls.attempts;
    throw failure;
  }
}

const canAiFix = ({ problems }: Rejected) => problems.some(({ who }) => who === "ai");

const NO_CALL = { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };

/** Makes the AI calls for one recipe and keeps the log of them. */
class Calls {
  readonly attempts: Attempt[] = [];
  private readonly started = performance.now();

  constructor(
    private readonly source: string,
    private readonly ask: Ask,
    private readonly model: string,
  ) {}

  canCallAgain(): boolean {
    const elapsed = performance.now() - this.started;
    return this.attempts.length <= MAX_RETRIES && elapsed < LAST_CALL_AFTER_MS;
  }

  async firstRead(): Promise<FirstRead> {
    while (this.canCallAgain()) {
      const answer = await this.call("read", firstMessage(this.source), FirstReadSchema);
      if (answer) return answer;
    }
    throw new ReadError("unreadable");
  }

  /** Uses a ready-made answer instead of a first read. */
  plant(answer: FirstRead): FirstRead {
    this.attempts.push({ kind: "read", ...NO_CALL, failed: [], planted: true });
    return answer;
  }

  /** Returns null when nobody answered. An answer we can't use counts as no fixes. */
  async retry(answer: FirstRead, toFix: Rejected[]): Promise<Fix[] | null> {
    const problems = toFix.map((entry) => ({
      answer: answerFor(answer, entry),
      errors: entry.problems.map((problem) => problem.message),
    }));
    try {
      const reply = await this.call("retry", retryMessage(this.source, problems), RetrySchema);
      return reply?.fixes ?? [];
    } catch (error) {
      if (!(error instanceof ReadError)) throw error;
      const message = `No answer (${error.code})`;
      const failure: Failure = { item: "retry", rule: "no_answer", message, tried: null };
      this.attempts.push({ kind: "retry", ...NO_CALL, failed: [failure] });
      return null;
    }
  }

  /** Returns null when the answer is not in the shape we asked for. */
  private async call<T>(
    kind: Attempt["kind"],
    message: string,
    schema: z.ZodType<T>,
  ): Promise<T | null> {
    const mayResend = this.attempts.length === 0;
    const reply = await this.ask({ mayResend, system: SYSTEM, message, schema });
    const parsed = schema.safeParse(reply.data);
    const failed: Failure[] = [];
    if (!parsed.success) {
      const why = `Unusable answer (${reply.stopReason})`;
      failed.push({ item: "whole answer", rule: "unreadable_answer", message: why, tried: null });
    }
    const costUsd = costOf(this.model, reply.usage);
    this.attempts.push({ kind, ms: reply.ms, ...reply.usage, costUsd, failed });
    return parsed.data ?? null;
  }

  /** Logs what the checker rejected in the latest answer. */
  addFailures(answer: FirstRead, rejected: Rejected[]): void {
    const failures = rejected.flatMap((entry) =>
      entry.problems.map(({ rule, message }) => ({
        item: nameFor(answer, entry),
        rule,
        message,
        tried: answerFor(answer, entry),
      })),
    );
    this.attempts.at(-1)!.failed.push(...failures);
  }

  log(needsLook: string[]): RunLog {
    return {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      model: this.model,
      promptVersion: PROMPT_VERSION,
      attempts: this.attempts,
      needsLook,
      costUsd: this.attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0),
      ms: Math.round(performance.now() - this.started),
    };
  }
}
