import { isRuledOut, keyWords, mentions, words } from "./naming";
import { quantitiesIn, type Quantity, sameAmount } from "./quantities";
import { findQuote } from "./quote";
import type { Ingredient, LeftOut, Servings } from "./schema";
import { toUnit, type Unit, UNITS } from "./units";

export { findMissed, findUnclaimedCounts } from "./missed";

export type Rule =
  | "quote_in_recipe"
  | "quote_names_it"
  | "ruled_out"
  | "amount_is_number"
  | "amount_in_quote"
  | "amount_is_vague"
  | "exact_amount_given"
  | "unit_is_real"
  | "unit_matches"
  | "alternative_is_offered"
  | "alternative_names_it"
  | "left_out_has_reason"
  | "servings_are_people"
  | "servings_in_recipe"
  | "servings_skipped"
  | "text_skipped";

/**
 * who: "ai" problems are sent back to the AI with the message. "person" problems go straight to the
 * user, because the recipe itself is unclear and asking the AI again would not help.
 */
export type Problem = { rule: Rule; who: "ai" | "person"; message: string };

const forAi = (rule: Rule, message: string): Problem => ({ rule, who: "ai", message });

const NO_AMOUNT_NEEDED =
  /\b(?:to taste|as needed|as desired|optional|for (?:serving|garnish|greasing|frying|dusting))\b/i;
const OFFERS_A_CHOICE =
  /\b(?:or|if|instead|sub|substitute|swap|alternatively|up to)\b|\d\s*(?:-|–|—|to)\s*\d/i;
const SAYS_LEFT_OUT =
  /\b(?:not|no|never|don'?t|without|skip\w*|omit\w*|cut|remov\w*|drop\w*|left|leave|instead|used to|original(?:ly)?)\b/i;
const FEEDS_PEOPLE = /\b(?:serv(?:es?|ings?)|feeds|people|persons|portions?)\b/i;
const CONTAINERS = new Set<Unit>(["can", "jar", "box", "packet"]);
const EXACT_UNITS = new Set<Unit>(["g", "kg", "oz", "lb", "ml", "l", "fl oz"]);

export function checkIngredient(source: string, item: Ingredient): Problem[] {
  const { name, quote, alternative } = item;
  if (!findQuote(source, quote)) {
    const message = `The quote "${quote}" is not in the recipe word for word. Copy it exactly, or remove the item if the recipe never mentions it.`;
    return [forAi("quote_in_recipe", message)];
  }
  if (isRuledOut(source, name, quote)) {
    return [forAi("ruled_out", `The recipe says not to use "${name}". Move it to leftOut.`)];
  }

  // Collect everything that is wrong, so one retry can fix it all.
  const problems: Problem[] = [];
  if (!mentions(quote, name)) {
    problems.push(forAi("quote_names_it", `The quote "${quote}" does not mention "${name}".`));
  }
  problems.push(...checkAmountAndUnit(item, quote, "The"));
  if (alternative) problems.push(...checkAlternative(source, item, alternative));

  if (problems.length === 0 && item.amount === null && !NO_AMOUNT_NEEDED.test(quote)) {
    const message = `The recipe gives no real amount: "${quote}".`;
    problems.push({ rule: "amount_is_vague", who: "person", message });
  }
  return problems;
}

type Measured = { name: string; amount: number | null; unit: string | null };

/** sharedUnit is the main item's unit, for alternatives like "1 tbsp (2 if you like it hot)". */
function checkAmountAndUnit(
  { amount, unit: givenUnit }: Measured,
  quote: string,
  label: string,
  sharedUnit: string | null = null,
): Problem[] {
  const written = quantitiesIn(quote);
  const unit = givenUnit === null ? null : toUnit(givenUnit);
  const unitIsMadeUp = givenUnit !== null && unit === null;

  const problems: Problem[] = [];
  const add = (rule: Rule, message: string) => problems.push(forAi(rule, `${label} ${message}`));

  if (unitIsMadeUp) {
    const units = UNITS.join(", ");
    add(
      "unit_is_real",
      `unit "${givenUnit}" is not a real unit. Use one of: ${units}, or null when the item is just counted.`,
    );
  }
  if (amount === null) {
    if (written.length > 0) {
      add("amount_in_quote", `amount is empty, but the quote "${quote}" has a number in it.`);
    }
    return problems;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    add("amount_is_number", "amount must be a number above zero, or null if none is written.");
    return problems;
  }
  const matching = written.filter((quantity) => sameAmount(quantity.value, amount));
  if (matching.length === 0) {
    add("amount_in_quote", `amount ${amount} is not written in the quote "${quote}".`);
    return problems;
  }
  if (unitIsMadeUp) return problems;

  // "half a box (8oz)" has to come back as 8 oz, because you can't shop for half a box.
  const exact = written.find((quantity) => quantity.unit && EXACT_UNITS.has(quantity.unit));
  if (exact && unit && CONTAINERS.has(unit) && !Number.isInteger(amount)) {
    add(
      "exact_amount_given",
      `amount should be the exact one in the quote, ${exact.value} ${exact.unit}. Put "${amount} ${unit}" in the note as the recipe words it.`,
    );
    return problems;
  }

  const unitFits = (quantity: Quantity) =>
    quantity.unit === unit ||
    (quantity.unit === null && (unit === sharedUnit || isUnitOnItsOwn(quote, written, unit)));
  if (!matching.some(unitFits)) {
    const shown = unit ? `"${unit}"` : "is empty, which";
    const next = matching.find((quantity) => quantity.unit)?.unit;
    const hint = next ? ` Next to ${amount} it says "${next}".` : "";
    add("unit_matches", `unit ${shown} does not match the quote "${quote}".${hint}`);
  }
  return problems;
}

/** In "1 (15 oz) can", "can" stands on its own but "oz" belongs to the 15. */
function isUnitOnItsOwn(quote: string, written: Quantity[], unit: Unit | null): boolean {
  if (unit === null) return true;
  let rest = quote;
  for (const { start, end } of written) {
    rest = rest.slice(0, start) + "|".repeat(end - start) + rest.slice(end);
  }
  if (unit === "fl oz") return /fl\.?\s*oz/i.test(rest);
  return words(rest).some((word) => toUnit(word) === unit);
}

function checkAlternative(source: string, item: Ingredient, alternative: Measured): Problem[] {
  const { name, unit, quote } = item;
  if (isRuledOut(source, alternative.name, quote)) {
    const message = `The recipe says not to use "${alternative.name}", so it is not an alternative.`;
    return [forAi("ruled_out", message)];
  }
  if (!OFFERS_A_CHOICE.test(quote)) {
    const message = `The quote "${quote}" does not offer a choice. Set alternative to null.`;
    return [forAi("alternative_is_offered", message)];
  }

  const problems = checkAmountAndUnit(alternative, quote, "The alternative", unit);
  if (alternative.name === name) {
    if (alternative.unit === null && unit !== null) {
      const message = `The alternative is the same ingredient, so its unit should be "${unit}" too.`;
      problems.push(forAi("unit_matches", message));
    }
    const difference = wordsAfterOr(quote);
    if (difference) {
      const message = `The alternative is named just "${name}", but the quote calls it "${difference}". Include that in its name.`;
      problems.push(forAi("alternative_names_it", message));
    }
  }
  return problems;
}

/** What the recipe calls the second option: "or 1 1/2 tsp jarred" gives "jarred". */
function wordsAfterOr(quote: string): string {
  const option = /\bor\b(.*)/is.exec(quote)?.[1]?.replace(/\bif\b.*/is, "") ?? "";
  return keyWords(option)
    .filter((word) => toUnit(word) === null && quantitiesIn(word).length === 0)
    .join(" ");
}

export function checkLeftOut(source: string, { name, quote }: LeftOut): Problem[] {
  const span = findQuote(source, quote);
  if (!span) {
    const message = `The leftOut quote "${quote}" is not in the recipe word for word.`;
    return [forAi("quote_in_recipe", message)];
  }
  if (isRuledOut(source, name, quote)) return [];

  // With an amount next to it, it is probably a real ingredient, so a stray "no" is not enough.
  const hasAmount = quantitiesIn(quote).length > 0;
  const clause = quote + /^[^.!?\n,]*/.exec(source.slice(span.end))![0];
  if (!hasAmount && SAYS_LEFT_OUT.test(clause)) return [];

  const message = `Nothing in "${quote}" says to leave out "${name}". If it is an ingredient, list it as one.`;
  return [forAi("left_out_has_reason", message)];
}

export function checkServings(source: string, servings: Servings | null): Problem[] {
  if (!servings) {
    const written = /\b(?:serves|feeds)\s+\d[^.,;\n]*/i.exec(source)?.[0];
    if (!written) return [];
    const message = `The recipe says "${written}", but servings is empty.`;
    return [forAi("servings_skipped", message)];
  }

  const { min, max, quote } = servings;
  if (!findQuote(source, quote)) {
    const message = `The servings quote "${quote}" is not in the recipe. Set servings to null if it does not say.`;
    return [forAi("servings_in_recipe", message)];
  }
  if (!FEEDS_PEOPLE.test(quote)) {
    const message = `"${quote}" says how much it makes, not how many people it serves. Set servings to null.`;
    return [forAi("servings_are_people", message)];
  }
  const written = quantitiesIn(quote);
  const isWritten = (count: number) =>
    count > 0 && written.some((quantity) => sameAmount(quantity.value, count));
  if (isWritten(min) && isWritten(max) && min <= max) return [];
  const message = `Servings ${min} to ${max} does not match the quote "${quote}".`;
  return [forAi("servings_in_recipe", message)];
}
