import {
  checkIngredient,
  checkLeftOut,
  checkServings,
  findMissed,
  findUnclaimedCounts,
  type Problem,
} from "./check";
import { quantitiesIn } from "./quantities";
import type { FirstRead } from "./schema";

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
