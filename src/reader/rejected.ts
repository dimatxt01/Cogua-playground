import {
  checkIngredient,
  checkLeftOut,
  checkServings,
  findMissed,
  findUnclaimedCounts,
  type Problem,
  type Rule,
} from "./check";
import { nameWords } from "./naming";
import { quantitiesIn } from "./quantities";
import { findQuote } from "./quote";
import type { FirstRead, Ingredient, LeftOut, Retry } from "./schema";

/** One thing in the AI's answer that failed a check. index points into the answer's own lists. */
export type Rejected =
  | { kind: "ingredient"; index: number; problems: Problem[] }
  | { kind: "leftOut"; index: number; problems: Problem[] }
  | { kind: "servings"; problems: Problem[] }
  | { kind: "missed"; quote: string; hasUnit: boolean; problems: Problem[] };

const MAX_MISSED = 40;

/** Runs every check on the whole answer. notIngredients are numbers we already asked the AI about. */
export function findRejected(
  source: string,
  answer: FirstRead,
  notIngredients: Set<string>,
): Rejected[] {
  const rejected: Rejected[] = [];
  answer.ingredients.forEach((item, index) => {
    rejected.push({ kind: "ingredient", index, problems: checkIngredient(source, item) });
  });
  answer.leftOut.forEach((item, index) => {
    rejected.push({ kind: "leftOut", index, problems: checkLeftOut(source, item) });
  });
  rejected.push({ kind: "servings", problems: checkServings(source, answer.servings) });

  const quotes = [...answer.ingredients, ...answer.leftOut].map((item) => item.quote);
  if (answer.servings) quotes.push(answer.servings.quote);
  if (answer.makes) quotes.push(answer.makes);
  const names = answer.ingredients.map((item) => item.name);
  const missed = new Set([
    ...findMissed(source, quotes, names),
    ...findUnclaimedCounts(source, quotes).filter((quote) => !notIngredients.has(quote)),
  ]);
  for (const quote of [...missed].slice(0, MAX_MISSED)) rejected.push(missedText(quote));

  return rejected.filter(({ problems }) => problems.length > 0);
}

function missedText(quote: string): Rejected {
  const hasUnit = quantitiesIn(quote).some((quantity) => quantity.unit !== null);
  const message = hasUnit
    ? `"${quote}" has an amount, but no ingredient uses it. Add it if it is an ingredient.`
    : `"${quote}" has a number, but no ingredient uses it. Add it if it is an ingredient. If not, leave the fix empty.`;
  return {
    kind: "missed",
    quote,
    hasUnit,
    problems: [{ rule: "text_skipped", who: "ai", message }],
  };
}

/** What the AI answered for this item, to send back with the error. */
export function answerFor(answer: FirstRead, entry: Rejected): unknown {
  if (entry.kind === "ingredient") return answer.ingredients[entry.index];
  if (entry.kind === "leftOut") return { leftOut: answer.leftOut[entry.index] };
  if (entry.kind === "servings") return { servings: answer.servings };
  return null;
}

export function nameFor(answer: FirstRead, entry: Rejected): string {
  if (entry.kind === "ingredient") return answer.ingredients[entry.index]!.name;
  if (entry.kind === "leftOut") return answer.leftOut[entry.index]!.name;
  return entry.kind === "servings" ? "servings" : entry.quote;
}

/** The AI can delete a row only for these. Otherwise it could drop an ingredient to get rid of an error. */
const MAY_DELETE_ROW = new Set<Rule>(["quote_in_recipe", "quote_names_it", "ruled_out"]);

/** Applies the AI's fixes to the rejected items and leaves every other row alone. */
export function applyFixes(
  source: string,
  answer: FirstRead,
  asked: Rejected[],
  fixes: Retry["fixes"],
): void {
  const replacements = new Map<number, Ingredient[]>();
  const settledLeftOut = new Set<number>();
  const newRows: Ingredient[] = [];
  const newLeftOut: LeftOut[] = [];

  asked.forEach((entry, i) => {
    const fix = fixes.find(({ problem }) => problem === i + 1);
    if (!fix) return;

    if (entry.kind === "servings") {
      answer.servings = fix.servings;
    } else if (entry.kind === "ingredient") {
      // Ignore a fix about some other ingredient, or it would overwrite this one.
      const row = answer.ingredients[entry.index]!;
      const rows = fix.ingredients.filter((item) => isSameItem(source, row, item));
      const leftOut = fix.leftOut.filter((item) => isSameItem(source, row, item));
      const mayDelete = entry.problems.some(({ rule }) => MAY_DELETE_ROW.has(rule));
      const deletes = fix.ingredients.length === 0 && mayDelete;
      if (rows.length > 0 || leftOut.length > 0 || deletes) replacements.set(entry.index, rows);
      newLeftOut.push(...leftOut);
    } else {
      newRows.push(...fix.ingredients);
      newLeftOut.push(...fix.leftOut);
      const answered = fix.ingredients.length + fix.leftOut.length > 0;
      if (entry.kind === "leftOut" && answered) settledLeftOut.add(entry.index);
    }
  });

  answer.ingredients = answer.ingredients.flatMap((row, i) => replacements.get(i) ?? [row]);
  for (const row of newRows) {
    if (!answer.ingredients.some((item) => isDuplicate(source, item, row))) {
      answer.ingredients.push(row);
    }
  }
  answer.leftOut = [...answer.leftOut.filter((_, i) => !settledLeftOut.has(i)), ...newLeftOut];
}

type Quoted = { name: string; quote: string };

function isSameItem(source: string, a: Quoted, b: Quoted): boolean {
  const wanted = nameWords(a.name);
  return (
    quotesOverlap(source, a.quote, b.quote) || nameWords(b.name).some((w) => wanted.includes(w))
  );
}

function isDuplicate(source: string, a: Quoted, b: Quoted): boolean {
  const sameName = nameWords(a.name).join(" ") === nameWords(b.name).join(" ");
  return sameName && quotesOverlap(source, a.quote, b.quote);
}

function quotesOverlap(source: string, a: string, b: string): boolean {
  const [left, right] = [findQuote(source, a), findQuote(source, b)];
  return left !== null && right !== null && left.start < right.end && right.start < left.end;
}
