import type { z } from "zod";
import type { Rule } from "./check";
import { costOf, type Usage } from "./cost";
import { ReadError } from "./errors";
import { firstMessage, PROMPT_VERSION, retryMessage, SYSTEM } from "./prompt";
import { findQuote } from "./quote";
import { answerFor, applyFixes, findRejected, nameFor, type Rejected } from "./rejected";
import {
  type FirstRead,
  FirstReadSchema,
  type Ingredient,
  type LeftOut,
  RetrySchema,
  type Servings,
} from "./schema";
import { toUnit } from "./units";

/** So at most three answers per recipe: the first one and two retries. */
export const MAX_RETRIES = 2;
/** No new calls after this. One can take 18 seconds, and the route has to answer within 60. */
const LAST_CALL_AFTER_MS = 36_000;
/** Keeps the retry message small on a bad read. The rest is flagged for the user. */
const MAX_FIXES_PER_RETRY = 25;

/** Sends one message to the AI. The real one is askClaude in extract.ts, and tests pass a fake. */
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
  /** What the AI answered. */
  tried: unknown;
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
export type Row = Ingredient & { id: string; state: "ok" | "needs_look"; why: string | null };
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

const NO_CALL = { ms: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };

/** Reads the recipe, checks the answer, sends back what failed, and flags what is still wrong. */
export async function readRecipe(
  source: string,
  { ask, model, onProgress, plantedAnswer }: Options,
): Promise<ReadResult> {
  const started = performance.now();
  const attempts: Attempt[] = [];
  const canCallAgain = () =>
    attempts.length <= MAX_RETRIES && performance.now() - started < LAST_CALL_AFTER_MS;

  async function call<T>(kind: Attempt["kind"], message: string, schema: z.ZodType<T>) {
    const reply = await ask({
      mayResend: attempts.length === 0,
      system: SYSTEM,
      message,
      schema,
    });
    const parsed = schema.safeParse(reply.data);
    const costUsd = costOf(model, reply.usage);
    const attempt: Attempt = { kind, ms: reply.ms, ...reply.usage, costUsd, failed: [] };
    if (!parsed.success) {
      attempt.failed.push({
        item: "whole answer",
        rule: "unreadable_answer",
        message: `Unusable answer (${reply.stopReason})`,
        tried: null,
      });
    }
    attempts.push(attempt);
    return { answer: parsed.data ?? null, attempt };
  }

  async function firstRead(): Promise<FirstRead> {
    if (plantedAnswer) {
      attempts.push({ kind: "read", ...NO_CALL, failed: [], planted: true });
      return structuredClone(plantedAnswer);
    }
    while (canCallAgain()) {
      const { answer } = await call("read", firstMessage(source), FirstReadSchema);
      if (answer) return answer;
    }
    throw new ReadError("unreadable");
  }

  /** A failed or cancelled read can cost money too, so the error carries the calls made so far. */
  function fail(error: unknown): never {
    const failure =
      error instanceof ReadError
        ? error
        : new ReadError("down", error instanceof Error ? error.message : String(error));
    failure.attempts = attempts;
    throw failure;
  }

  const runLog = (needsLook: string[]): RunLog => ({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    model,
    promptVersion: PROMPT_VERSION,
    attempts,
    needsLook,
    costUsd: attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0),
    ms: Math.round(performance.now() - started),
  });

  onProgress?.({ step: "reading" });
  const answer = await firstRead().catch(fail);
  if (!answer.isRecipe || answer.ingredients.length === 0) return notARecipe(runLog([]));

  onProgress?.({ step: "checking", found: answer.ingredients.length });
  const notIngredients = new Set<string>();
  let rejected = findRejected(source, answer, notIngredients);
  attempts.at(-1)!.failed = toFailures(answer, rejected);

  while (canCallAgain()) {
    const asked = rejected
      .filter(({ problems }) => problems.some(({ who }) => who === "ai"))
      .slice(0, MAX_FIXES_PER_RETRY);
    if (asked.length === 0) break;

    const items = asked.map((entry) => nameFor(answer, entry));
    onProgress?.({ step: "retrying", items, attempt: attempts.length });
    const message = retryMessage(
      source,
      asked.map((entry, i) => ({
        problem: i + 1,
        answer: answerFor(answer, entry),
        errors: entry.problems.map((problem) => problem.message),
      })),
    );
    const retry = await call("retry", message, RetrySchema).catch((error: unknown) => {
      return error instanceof ReadError ? error : fail(error);
    });
    if (retry instanceof ReadError) {
      // Keep the first read. Whatever it got wrong is flagged below.
      const failed = [
        {
          item: "retry",
          rule: "no_answer" as const,
          message: `No answer (${retry.code})`,
          tried: null,
        },
        ...toFailures(answer, rejected),
      ];
      attempts.push({ kind: "retry", ...NO_CALL, failed });
      break;
    }

    if (retry.answer) {
      const { fixes } = retry.answer;
      applyFixes(source, answer, asked, fixes);
      asked.forEach((entry, i) => {
        // The AI looked again and left the fix empty, so "cut into 2 pieces" is not an ingredient.
        const fix = fixes.find(({ problem }) => problem === i + 1);
        const isNotOne = fix?.ingredients.length === 0;
        if (entry.kind === "missed" && !entry.hasUnit && isNotOne) notIngredients.add(entry.quote);
      });
    }
    rejected = findRejected(source, answer, notIngredients);
    retry.attempt.failed.push(...toFailures(answer, rejected));
  }

  const recipe = flagRejected(source, answer, rejected);
  const flagged = recipe.ingredients.filter((row) => row.state === "needs_look");
  const needsLook = [
    ...flagged.map((row) => row.name),
    ...recipe.missed.map((entry) => entry.quote),
  ];
  return { status: "ok", ...recipe, run: runLog(needsLook) };
}

/** Turns the answer into the result, with everything that still fails marked for the user. */
function flagRejected(
  source: string,
  answer: FirstRead,
  rejected: Rejected[],
): Omit<ReadResult, "status" | "run"> {
  const brokenRules = new Map<number, Rule>();
  const doubtfulLeftOut = new Set<number>();
  const missed: string[] = [];
  let servings = answer.servings;
  for (const entry of rejected) {
    if (entry.kind === "ingredient") brokenRules.set(entry.index, entry.problems[0]!.rule);
    if (entry.kind === "leftOut") doubtfulLeftOut.add(entry.index);
    if (entry.kind === "missed") missed.push(entry.quote);
    if (entry.kind === "servings") servings = null;
  }

  // If we can't tell whether something was left out, ask about it the way we ask about missed text.
  const unsure = answer.leftOut.filter((item, i) => {
    return doubtfulLeftOut.has(i) && findQuote(source, item.quote);
  });
  missed.push(...unsure.map((item) => item.quote));

  return {
    title: answer.title?.trim() || null,
    servings,
    makes: answer.makes && findQuote(source, answer.makes) ? answer.makes : null,
    ingredients: answer.ingredients.map((item, i) => ({
      ...inOurUnits(item),
      alternative: item.alternative && inOurUnits(item.alternative),
      id: `row-${i}`,
      state: brokenRules.has(i) ? "needs_look" : "ok",
      why: brokenRules.get(i) ?? null,
    })),
    missed: missed.map((quote, i) => ({ id: `missed-${i}`, quote })),
    leftOut: answer.leftOut.filter((_, i) => !doubtfulLeftOut.has(i)),
  };
}

/** The AI may write "cups" or "tablespoon". The screens expect "cup" and "tbsp". */
const inOurUnits = <T extends { unit: string | null }>(item: T): T => ({
  ...item,
  unit: item.unit && (toUnit(item.unit) ?? item.unit),
});

const notARecipe = (run: RunLog): ReadResult => ({
  status: "not_a_recipe",
  title: null,
  servings: null,
  makes: null,
  ingredients: [],
  missed: [],
  leftOut: [],
  run,
});

/** Copies what the AI answered, because a retry changes the answer in place. */
const toFailures = (answer: FirstRead, rejected: Rejected[]): Failure[] =>
  rejected.flatMap((entry) =>
    entry.problems.map(({ rule, message }) => ({
      item: nameFor(answer, entry),
      rule,
      message,
      tried: structuredClone(answerFor(answer, entry)),
    })),
  );
