import type { Rule } from "./check";
import { nameWords } from "./naming";
import type { Matched } from "./prompt";
import { findQuote } from "./quote";
import type { Rejected } from "./rejected";
import type { FirstRead, Fix, Ingredient, LeftOut } from "./schema";

/** The AI can delete a row only for these. Otherwise it could drop an ingredient to get rid of an error. */
const MAY_DELETE_ROW = new Set<Rule>(["quote_in_recipe", "quote_names_it", "ruled_out"]);

/** Returns the answer with the rejected items fixed and every other row as it was. */
export function applyFixes(
  source: string,
  answer: FirstRead,
  matched: Matched<Rejected>[],
): FirstRead {
  let { servings } = answer;
  const replacements = new Map<number, Ingredient[]>();
  const settledLeftOut = new Set<number>();
  const newRows: Ingredient[] = [];
  const newLeftOut: LeftOut[] = [];

  for (const { problem, fix } of matched) {
    if (problem.kind === "servings") {
      servings = fix.servings;
    } else if (problem.kind === "ingredient") {
      const row = answer.ingredients[problem.index]!;
      const { rows, leftOut } = aboutSameItem(source, row, fix);
      const mayDelete = problem.problems.some(({ rule }) => MAY_DELETE_ROW.has(rule));
      const deletes = fix.ingredients.length === 0 && mayDelete;
      if (rows.length > 0 || leftOut.length > 0 || deletes) replacements.set(problem.index, rows);
      newLeftOut.push(...leftOut);
    } else {
      newRows.push(...fix.ingredients);
      newLeftOut.push(...fix.leftOut);
      const answered = fix.ingredients.length + fix.leftOut.length > 0;
      if (problem.kind === "leftOut" && answered) settledLeftOut.add(problem.index);
    }
  }

  const ingredients = answer.ingredients.flatMap((row, i) => replacements.get(i) ?? [row]);
  for (const row of newRows) {
    const at = ingredients.findIndex((item) => isDuplicate(source, item, row));
    if (at < 0) ingredients.push(row);
    // "1 tbsp chili powder" came back with the "(2 if you like it hot)" it had missed.
    else if (quotesMore(source, row.quote, ingredients[at]!.quote)) ingredients[at] = row;
  }
  const leftOut = answer.leftOut.filter((_, i) => !settledLeftOut.has(i));
  for (const item of newLeftOut) {
    if (!leftOut.some((other) => isDuplicate(source, other, item))) leftOut.push(item);
  }
  return { ...answer, servings, ingredients, leftOut };
}

/**
 * Numbers the AI looked at again and left out, so "cut into 2 pieces" is not an ingredient. An amount
 * with a unit, like "1 tsp vanilla", doesn't count. The user gets to decide about those.
 */
export function notIngredientsIn(matched: Matched<Rejected>[]): string[] {
  return matched.flatMap(({ problem, fix }) => {
    const isLeftEmpty = fix.ingredients.length === 0;
    return problem.kind === "missed" && !problem.hasUnit && isLeftEmpty ? [problem.quote] : [];
  });
}

/** Drops the parts of a fix about some other ingredient, or they would overwrite this one. */
function aboutSameItem(source: string, row: Ingredient, fix: Fix) {
  return {
    rows: fix.ingredients.filter((item) => isSameItem(source, row, item)),
    leftOut: fix.leftOut.filter((item) => isSameItem(source, row, item)),
  };
}

type Quoted = { name: string; quote: string };

function isSameItem(source: string, a: Quoted, b: Quoted): boolean {
  if (quotesOverlap(source, a.quote, b.quote)) return true;
  const wanted = nameWords(a.name);
  return nameWords(b.name).some((word) => wanted.includes(word));
}

function isDuplicate(source: string, a: Quoted, b: Quoted): boolean {
  const sameName = nameWords(a.name).join(" ") === nameWords(b.name).join(" ");
  return sameName && quotesOverlap(source, a.quote, b.quote);
}

/** True when quote a has all of quote b in it, and something more. */
function quotesMore(source: string, a: string, b: string): boolean {
  const [outer, inner] = [findQuote(source, a), findQuote(source, b)];
  if (!outer || !inner) return false;
  const isLonger = outer.end - outer.start > inner.end - inner.start;
  return isLonger && outer.start <= inner.start && outer.end >= inner.end;
}

function quotesOverlap(source: string, a: string, b: string): boolean {
  const [left, right] = [findQuote(source, a), findQuote(source, b)];
  return left !== null && right !== null && left.start < right.end && right.start < left.end;
}
