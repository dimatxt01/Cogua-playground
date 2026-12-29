import type { Rule } from "./check";
import { findQuote } from "./quote";
import type { Rejected } from "./rejected";
import type { ReadResult } from "./run";
import type { FirstRead } from "./schema";
import { toUnit } from "./units";

/** What the app gets, before the log of the run is added. */
type Recipe = Omit<ReadResult, "run">;

export const NOT_A_RECIPE: Recipe = {
  status: "not_a_recipe",
  title: null,
  servings: null,
  makes: null,
  ingredients: [],
  missed: [],
  leftOut: [],
};

/** Turns the AI's last answer into the result, with everything that still fails marked for the user. */
export function toRecipe(source: string, answer: FirstRead, rejected: Rejected[]): Recipe {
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
    status: "ok",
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
