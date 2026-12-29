import type { z } from "zod";
import {
  aboutTheSame,
  checkIngredient,
  checkLeftOut,
  checkServings,
  findMissed,
  findUnclaimedCounts,
  isDuplicate,
  type Problem,
  type Rule,
} from "./check";
import { costOf, type Usage } from "./cost";
import { ReadError } from "./errors";
import { firstMessage, type Numbered, PROMPT_VERSION, retryMessage, SYSTEM } from "./prompt";
import { findQuote } from "./quote";
import { quantitiesIn } from "./quantities";
import {
  type FirstRead,
  FirstReadSchema,
  type Ingredient,
  type LeftOut,
  RetrySchema,
  type Servings,
} from "./schema";

/** One read, then up to two retries. Three calls is the most any recipe can cost. */
export const MAX_RETRIES = 2;
/** Stop retrying after this long and flag what is left, so a slow day never ends in a timeout. */
const RETRY_UNTIL_MS = 36_000;
/** Keep every request small, whatever was pasted. Anything past this is flagged for the person instead. */
const MAX_FIXES_PER_RETRY = 25;
const MAX_SKIPPED = 40;

export type Ask = (request: {
  kind: Attempt["kind"];
  system: string;
  message: string;
  schema: z.ZodType;
}) => Promise<{
  data: unknown;
  usage: Usage;
  stopReason: string;
  ms: number;
}>;

export type Row = Ingredient & { id: string; state: "ok" | "needs_look"; why: string | null };
export type Failure = {
  item: string;
  rule: Rule | "unreadable_answer";
  message: string;
  /** What the AI answered. */ tried: unknown;
};
export type Attempt = {
  kind: "read" | "retry";
  ms: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  failed: Failure[];
  /** True when the answer was written by us to show the checker working, not by the AI. */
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

/** Something the checker rejected, and what a fix is allowed to do to it. */
type Open =
  | { kind: "ingredient"; index: number; problems: Problem[] }
  | { kind: "leftOut"; index: number; problems: Problem[] }
  | { kind: "servings"; problems: Problem[] }
  | { kind: "missed"; quote: string; certain: boolean; problems: Problem[] };

/** The AI may only drop a row when the rule says it should not have been there. */
const REMOVABLE = new Set<Rule>(["quote_in_recipe", "quote_names_it", "ruled_out"]);

export async function readRecipe(
  source: string,
  { ask, model, onProgress, plantedAnswer }: Options,
): Promise<ReadResult> {
  const attempts: Attempt[] = [];
  const started = performance.now();

  async function call<T>(
    kind: Attempt["kind"],
    message: string,
    schema: z.ZodType<T>,
  ): Promise<{ data: T | null; attempt: Attempt }> {
    const answer = await ask({ kind, system: SYSTEM, message, schema }).catch((error: unknown) => {
      if (error instanceof ReadError) error.attempts = attempts;
      throw error;
    });
    const parsed = schema.safeParse(answer.data);
    const attempt: Attempt = {
      kind,
      ms: answer.ms,
      ...answer.usage,
      costUsd: costOf(model, answer.usage),
      failed: [],
    };
    if (!parsed.success)
      attempt.failed.push({
        item: "whole answer",
        rule: "unreadable_answer",
        message: `Unusable answer (${answer.stopReason})`,
        tried: null,
      });
    attempts.push(attempt);
    return { data: parsed.success ? parsed.data : null, attempt };
  }

  onProgress?.({ step: "reading" });
  let first: FirstRead | null = null;
  if (plantedAnswer) {
    first = structuredClone(plantedAnswer);
    attempts.push({
      kind: "read",
      ms: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      failed: [],
      planted: true,
    });
  }
  while (!first && attempts.length <= MAX_RETRIES) {
    first = (await call("read", firstMessage(source), FirstReadSchema)).data;
  }
  if (!first) throw Object.assign(new ReadError("unreadable"), { attempts });

  const finish = (
    status: ReadResult["status"],
    parts: Omit<ReadResult, "status" | "run">,
  ): ReadResult => ({
    status,
    ...parts,
    run: {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      model,
      promptVersion: PROMPT_VERSION,
      attempts,
      needsLook: [
        ...parts.ingredients.filter((row) => row.state === "needs_look").map((row) => row.name),
        ...parts.missed.map((m) => m.quote),
      ],
      costUsd: attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0),
      ms: Math.round(performance.now() - started),
    },
  });

  if (!first.isRecipe || first.ingredients.length === 0) {
    return finish("not_a_recipe", {
      title: null,
      servings: null,
      makes: null,
      ingredients: [],
      missed: [],
      leftOut: [],
    });
  }

  const draft = first;
  /** Bare numbers the AI looked at twice and says are not ingredients, like "cut into 2 pieces". */
  const dismissed = new Set<string>();
  onProgress?.({ step: "checking", found: draft.ingredients.length });
  let open = findProblems(source, draft, dismissed);
  attempts.at(-1)!.failed = describe(draft, open);

  while (attempts.length <= MAX_RETRIES && performance.now() - started < RETRY_UNTIL_MS) {
    const fixable = open
      .filter((entry) => entry.problems.some((problem) => problem.who === "ai"))
      .slice(0, MAX_FIXES_PER_RETRY);
    if (fixable.length === 0) break;

    onProgress?.({
      step: "retrying",
      items: fixable.map((entry) => nameOf(draft, entry)),
      attempt: attempts.length,
    });
    const numbered: Numbered[] = fixable.map((entry, i) => ({
      problem: i + 1,
      answer: answerOf(draft, entry),
      errors: entry.problems.map((problem) => problem.message),
    }));
    const retry = await call("retry", retryMessage(source, numbered), RetrySchema).catch(
      (error: unknown) => {
        if (error instanceof ReadError) return error;
        throw error;
      },
    );
    if (retry instanceof ReadError) {
      // The first read is still good, so keep it and flag what we could not fix.
      const noAnswer: Failure = {
        item: "retry",
        rule: "unreadable_answer",
        message: `No answer (${retry.code})`,
        tried: null,
      };
      attempts.push({
        kind: "retry",
        ms: 0,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        failed: [noAnswer, ...describe(draft, open)],
      });
      break;
    }
    const { data, attempt } = retry;
    if (data) {
      applyFixes(source, draft, fixable, data.fixes);
      fixable.forEach((entry, i) => {
        const answered = data.fixes.some(
          (fix) => fix.problem === i + 1 && fix.ingredients.length === 0,
        );
        if (entry.kind === "missed" && !entry.certain && answered) dismissed.add(entry.quote);
      });
    }
    open = findProblems(source, draft, dismissed);
    attempt.failed.push(...describe(draft, open));
  }

  // Out of tries, or only the person can answer. Nothing uncertain passes silently.
  const problemsByRow = new Map(
    open.flatMap((entry) =>
      entry.kind === "ingredient" ? [[entry.index, entry.problems] as const] : [],
    ),
  );
  const doubtfulLeftOut = new Set(
    open.flatMap((entry) => (entry.kind === "leftOut" ? [entry.index] : [])),
  );
  const servingsFailed = open.some((entry) => entry.kind === "servings");

  return finish("ok", {
    title: draft.title?.trim() || null,
    servings: servingsFailed ? null : draft.servings,
    makes: draft.makes && findQuote(source, draft.makes) ? draft.makes : null,
    ingredients: draft.ingredients.map((item, i) => {
      const problems = problemsByRow.get(i);
      return {
        ...item,
        id: `row-${i}`,
        state: problems ? "needs_look" : "ok",
        why: problems?.[0]?.rule ?? null,
      };
    }),
    missed: [
      ...open.flatMap((entry) => (entry.kind === "missed" ? [entry.quote] : [])),
      ...draft.leftOut
        .filter((item, i) => doubtfulLeftOut.has(i) && findQuote(source, item.quote))
        .map((item) => item.quote),
    ].map((quote, i) => ({ id: `missed-${i}`, quote })),
    leftOut: draft.leftOut.filter((_, i) => !doubtfulLeftOut.has(i)),
  });
}

function findProblems(source: string, draft: FirstRead, dismissed: Set<string>): Open[] {
  const open: Open[] = [];
  draft.ingredients.forEach((item, index) => {
    const problems = checkIngredient(source, item);
    if (problems.length > 0) open.push({ kind: "ingredient", index, problems });
  });
  draft.leftOut.forEach((item, index) => {
    const problems = checkLeftOut(source, item);
    if (problems.length > 0) open.push({ kind: "leftOut", index, problems });
  });
  const servings = checkServings(source, draft.servings);
  if (servings.length > 0) open.push({ kind: "servings", problems: servings });

  const claimed = [...draft.ingredients, ...draft.leftOut].map((item) => item.quote);
  if (draft.servings) claimed.push(draft.servings.quote);
  if (draft.makes) claimed.push(draft.makes);
  const missed = findMissed(
    source,
    claimed,
    draft.ingredients.map((item) => item.name),
  );
  const counts = findUnclaimedCounts(source, claimed).filter((quote) => !dismissed.has(quote));
  for (const quote of [...new Set([...missed, ...counts])].slice(0, MAX_SKIPPED)) {
    const certain = quantitiesIn(quote).some((quantity) => quantity.unit !== null);
    const message = certain
      ? `"${quote}" has an amount, but no ingredient uses it. Add it if it is an ingredient.`
      : `"${quote}" has a number, but no ingredient uses it. Add it if it is an ingredient. If not, leave the fix empty.`;
    open.push({
      kind: "missed",
      quote,
      certain,
      problems: [{ rule: "text_skipped", who: "ai", message }],
    });
  }
  return open;
}

/** Changes only what was rejected. Everything the checker accepted stays exactly as it was. */
function applyFixes(
  source: string,
  draft: FirstRead,
  asked: Open[],
  fixes: {
    problem: number;
    ingredients: Ingredient[];
    leftOut: LeftOut[];
    servings: Servings | null;
  }[],
): void {
  const newRows = new Map<number, Ingredient[]>();
  const dropLeftOut = new Set<number>();
  const extraRows: Ingredient[] = [];
  const extraLeftOut: LeftOut[] = [];

  asked.forEach((entry, i) => {
    const fix = fixes.find((candidate) => candidate.problem === i + 1);
    if (!fix) return;
    if (entry.kind === "servings") {
      draft.servings = fix.servings;
    } else if (entry.kind === "ingredient") {
      // A fix has to be about the row it fixes. Anything else would overwrite one ingredient with another.
      const rejected = draft.ingredients[entry.index]!;
      const rows = fix.ingredients.filter((item) => aboutTheSame(source, rejected, item));
      const leftOut = fix.leftOut.filter((item) => aboutTheSame(source, rejected, item));
      const saysRemove =
        fix.ingredients.length === 0 &&
        entry.problems.some((problem) => REMOVABLE.has(problem.rule));
      if (rows.length > 0 || leftOut.length > 0 || saysRemove) newRows.set(entry.index, rows);
      extraLeftOut.push(...leftOut);
    } else {
      extraRows.push(...fix.ingredients);
      extraLeftOut.push(...fix.leftOut);
      if (entry.kind === "leftOut" && fix.ingredients.length + fix.leftOut.length > 0)
        dropLeftOut.add(entry.index);
    }
  });

  draft.ingredients = draft.ingredients.flatMap((item, i) => newRows.get(i) ?? [item]);
  for (const row of extraRows) {
    if (!draft.ingredients.some((item) => isDuplicate(source, item, row)))
      draft.ingredients.push(row);
  }
  draft.leftOut = [...draft.leftOut.filter((_, i) => !dropLeftOut.has(i)), ...extraLeftOut];
}

function answerOf(draft: FirstRead, entry: Open): unknown {
  if (entry.kind === "ingredient") return draft.ingredients[entry.index];
  if (entry.kind === "leftOut") return { leftOut: draft.leftOut[entry.index] };
  if (entry.kind === "servings") return { servings: draft.servings };
  return null;
}

function nameOf(draft: FirstRead, entry: Open): string {
  if (entry.kind === "ingredient") return draft.ingredients[entry.index]!.name;
  if (entry.kind === "leftOut") return draft.leftOut[entry.index]!.name;
  return entry.kind === "servings" ? "servings" : entry.quote;
}

const describe = (draft: FirstRead, open: Open[]): Failure[] =>
  open.flatMap((entry) =>
    entry.problems.map(({ rule, message }) => ({
      item: nameOf(draft, entry),
      rule,
      message,
      tried: structuredClone(answerOf(draft, entry)),
    })),
  );
