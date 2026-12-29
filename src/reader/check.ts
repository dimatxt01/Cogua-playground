import { quantitiesIn, type Quantity, sameAmount } from "./quantities";
import { findQuote } from "./quote";
import type { Ingredient, LeftOut, Servings } from "./schema";
import { toUnit, UNITS } from "./units";

/**
 * The checker. Plain code, no AI.
 *
 * A rule either blames the AI (it can fix this, so we send the message back and retry) or leaves
 * it to the person (the recipe itself is vague, so asking the AI again would only burn money).
 */
export type Rule =
  | "amount_is_number"
  | "amount_in_quote"
  | "amount_is_vague"
  | "unit_is_real"
  | "unit_matches"
  | "quote_in_recipe"
  | "quote_names_it"
  | "ruled_out"
  | "exact_amount_given"
  | "alternative_is_offered"
  | "alternative_names_it"
  | "left_out_has_reason"
  | "servings_are_people"
  | "servings_in_recipe"
  | "servings_skipped"
  | "text_skipped";

export type Problem = { rule: Rule; who: "ai" | "person"; message: string };

const ai = (rule: Rule, message: string): Problem => ({ rule, who: "ai", message });

const NO_AMOUNT_NEEDED =
  /\b(?:to taste|as needed|as desired|optional|for (?:serving|garnish|greasing|frying|dusting))\b/i;
const OFFERS_A_CHOICE =
  /\b(?:or|if|instead|sub|substitute|swap|alternatively|up to)\b|\d\s*(?:-|–|—|to)\s*\d/i;
const SAYS_LEFT_OUT =
  /\b(?:not|no|never|don'?t|without|skip\w*|omit\w*|cut|remov\w*|drop\w*|left|leave|instead|used to|original(?:ly)?)\b/i;
const THEN_REMOVED =
  /^[^,;().!?\n]*,?\s*(?:but\s+(?:(?:i|we)\s+)?|(?:i|we)\s+)(?:\w+\s+)?(?:cut|left|took|skip(?:ped)?|dropped|removed|omit(?:ted)?)\s+(?:it|that|them)\b(?!\s+(?:in|into|up|thin\w*|small|fine\w*)\b)/i;
const NEGATED = /\b(?:not|no|without|skip|omit)[ \t]+([\p{L}'\- \t]+)/giu;
const NEGATION = /\b(?:not|no|without)\b/i;
/** Words after which "no soda ..." has stopped naming the thing: "no soda this time". */
const NAMING_ENDS =
  /\b(?:this|time|please|at|in|on|here|for|if|because|since|as|needed|allowed|either)\b.*/i;
const SERVES = /\b(?:serv(?:es?|ings?)|feeds|people|persons|portions?)\b/i;
const CONTAINERS = new Set(["can", "jar", "box", "packet"]);
const WEIGHTS_AND_VOLUMES = new Set(["g", "kg", "oz", "lb", "ml", "l", "fl oz"]);
/** What can follow or precede a bare number that is not counting an ingredient. */
const COUNTS_SOMETHING_ELSE =
  /^\s*(?:°|degrees?\b|[fc]\b|h(?:ou)?rs?\b|min(?:ute)?s?\b|sec(?:ond)?s?\b|days?\b|in(?:ch(?:es)?)?\b|cm\b|["%\-–—.,;:!?)]|to\b|x\b|(?:at a )?times?\b|more\b|people\b|servings?\b|portions?\b|for\b|if\b|(?:of )?the\b|$)/i;
const COMES_AFTER_A_YIELD =
  /\b(?:serves|feeds|makes|yields?|step|gas mark)\s+(?:about\s+|around\s+)?(?:\d+\s*(?:-|–|—|to)\s*)?$/i;
const FILLER = new Set(["of", "the", "and", "or", "a", "an", "fresh", "large", "small", "medium"]);
const MAX_PHRASE = 80;

const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
const stem = (word: string) =>
  word
    .replace(/ies$/, "y")
    .replace(/(s|x|z|ch|sh|o)es$/, "$1")
    .replace(/([^s])s$/, "$1");
const namingWords = (name: string) => {
  const naming = words(name).filter((word) => !FILLER.has(word));
  return (naming.length > 0 ? naming : words(name)).map(stem);
};

/** Every word of the name has to be there. "Baking soda" is not "baking powder". */
function mentions(text: string, name: string): boolean {
  const present = new Set(words(text).map(stem));
  const naming = namingWords(name);
  return naming.length > 0 && naming.every((word) => present.has(word));
}

/** "NOT soda" rules out baking soda. "No boil noodles" and "not brown sugar" rule out neither noodles nor sugar. */
function saysNoTo(text: string, name: string): boolean {
  if (NEGATION.test(name)) return false;
  const naming = namingWords(name);
  const negated = [...text.matchAll(NEGATED)].flatMap((match) =>
    match[1]!.split(/\b(?:or|and|nor)\b/i),
  );
  const named = negated.some((part) => {
    const said = words(part.replace(NAMING_ENDS, ""))
      .filter((word) => !FILLER.has(word) && !/^(?:any|more|add|use)$/.test(word))
      .map(stem);
    return (
      said.length > 0 &&
      said.length <= naming.length &&
      said.join(" ") === naming.slice(-said.length).join(" ")
    );
  });
  return named && !mentions(text.replace(NEGATED, " "), name);
}

/** True when the recipe names this ingredient only to rule it out: "NOT soda", "had cream but I cut it". */
function isRuledOut(source: string, name: string, quote: string): boolean {
  const span = findQuote(source, quote);
  const isFinished = /[.!?\n]\s*$/.test(quote);
  const sentence =
    span && !isFinished ? quote + (/^[^.!?\n]*/.exec(source.slice(span.end))?.[0] ?? "") : quote;
  if (saysNoTo(sentence, name)) return true;
  const last = namingWords(name).at(-1);
  const at = last
    ? sentence.toLowerCase().search(new RegExp(String.raw`(?<!\p{L})${last}`, "u"))
    : -1;
  return (
    at >= 0 &&
    THEN_REMOVED.test(sentence.slice(at + last!.length, at + 200).replace(/^\p{L}+/u, ""))
  );
}

type Measured = { name: string; amount: number | null; unit: string | null };

function checkMeasure(
  item: Measured,
  quote: string,
  label: string,
  sharedUnit: string | null = null,
): Problem[] {
  const problems: Problem[] = [];
  const { amount } = item;
  const written = quantitiesIn(quote);

  const unit = item.unit === null ? null : toUnit(item.unit);
  const unitIsReal = item.unit === null || unit !== null;
  if (!unitIsReal) {
    problems.push(
      ai(
        "unit_is_real",
        `${label} unit "${item.unit}" is not a real unit. Use one of: ${UNITS.join(", ")}, or null when the item is just counted.`,
      ),
    );
  }

  if (amount === null) {
    if (written.length > 0) {
      problems.push(
        ai(
          "amount_in_quote",
          `${label} amount is empty, but the quote "${quote}" has a number in it.`,
        ),
      );
    }
    return problems;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return [
      ...problems,
      ai(
        "amount_is_number",
        `${label} amount must be a number above zero, or null if none is written.`,
      ),
    ];
  }
  const sameValue = written.filter((quantity) => sameAmount(quantity.value, amount));
  if (sameValue.length === 0) {
    return [
      ...problems,
      ai("amount_in_quote", `${label} amount ${amount} is not written in the quote "${quote}".`),
    ];
  }
  if (!unitIsReal) return problems;

  // "half a box (8oz)": nobody can shop for half a box, and the recipe says exactly how much it is.
  const exact = written.find((quantity) => quantity.unit && WEIGHTS_AND_VOLUMES.has(quantity.unit));
  if (unit && CONTAINERS.has(unit) && !Number.isInteger(amount) && exact) {
    return [
      ...problems,
      ai(
        "exact_amount_given",
        `${label} amount should be the exact one in the quote, ${exact.value} ${exact.unit}. Put "${amount} ${unit}" in the note as the recipe words it.`,
      ),
    ];
  }

  const agrees = sameValue.some(
    (quantity) =>
      quantity.unit === unit ||
      (quantity.unit === null && (unit === sharedUnit || standsAlone(quote, written, unit))),
  );
  if (!agrees) {
    const expected = sameValue.find((quantity) => quantity.unit)?.unit;
    const hint = expected ? ` Next to ${amount} it says "${expected}".` : "";
    problems.push(
      ai(
        "unit_matches",
        `${label} unit ${unit ? `"${unit}"` : "is empty, which"} does not match the quote "${quote}".${hint}`,
      ),
    );
  }
  return problems;
}

/** The unit is in the quote and is not the unit of some other number. In "1 (15 oz) can" that is true of "can", not of "oz". */
function standsAlone(quote: string, written: Quantity[], unit: string | null): boolean {
  if (unit === null) return true;
  let rest = quote;
  for (const { start, end } of written)
    rest = rest.slice(0, start) + "|".repeat(end - start) + rest.slice(end);
  return (
    words(rest).some((word) => toUnit(word) === unit) ||
    (unit === "fl oz" && /fl\.?\s*oz/i.test(rest))
  );
}

/** Whether two rows describe the same thing, by the text they came from or by name. */
export function aboutTheSame(
  source: string,
  a: { name: string; quote: string },
  b: { name: string; quote: string },
): boolean {
  const naming = new Set(namingWords(a.name));
  return overlap(source, a.quote, b.quote) || namingWords(b.name).some((word) => naming.has(word));
}

export function isDuplicate(
  source: string,
  a: { name: string; quote: string },
  b: { name: string; quote: string },
): boolean {
  return (
    namingWords(a.name).join(" ") === namingWords(b.name).join(" ") &&
    overlap(source, a.quote, b.quote)
  );
}

function overlap(source: string, a: string, b: string): boolean {
  const [left, right] = [findQuote(source, a), findQuote(source, b)];
  return left !== null && right !== null && left.start < right.end && right.start < left.end;
}

/** What the writer calls the second option: "or 1 1/2 tsp jarred" gives "jarred". */
function wordsAfterOr(quote: string): string {
  const option = /\bor\b(.*)/is.exec(quote)?.[1]?.replace(/\bif\b.*/is, "") ?? "";
  return words(option)
    .filter((word) => !FILLER.has(word) && toUnit(word) === null && quantitiesIn(word).length === 0)
    .join(" ");
}

export function checkIngredient(source: string, item: Ingredient): Problem[] {
  if (!findQuote(source, item.quote)) {
    return [
      ai(
        "quote_in_recipe",
        `The quote "${item.quote}" is not in the recipe word for word. Copy it exactly, or remove the item if the recipe never mentions it.`,
      ),
    ];
  }
  if (isRuledOut(source, item.name, item.quote)) {
    return [ai("ruled_out", `The recipe says not to use "${item.name}". Move it to leftOut.`)];
  }

  // Report everything wrong at once, so one retry can fix it all.
  const problems = checkMeasure(item, item.quote, "The");
  if (!mentions(item.quote, item.name)) {
    problems.unshift(
      ai("quote_names_it", `The quote "${item.quote}" does not mention "${item.name}".`),
    );
  }
  const { alternative } = item;
  if (alternative) {
    if (isRuledOut(source, alternative.name, item.quote)) {
      problems.push(
        ai(
          "ruled_out",
          `The recipe says not to use "${alternative.name}", so it is not an alternative.`,
        ),
      );
    } else if (!OFFERS_A_CHOICE.test(item.quote)) {
      problems.push(
        ai(
          "alternative_is_offered",
          `The quote "${item.quote}" does not offer a choice. Set alternative to null.`,
        ),
      );
    } else {
      problems.push(...checkMeasure(alternative, item.quote, "The alternative", item.unit));
      if (alternative.unit === null && item.unit !== null && alternative.name === item.name) {
        problems.push(
          ai(
            "unit_matches",
            `The alternative is the same ingredient, so its unit should be "${item.unit}" too.`,
          ),
        );
      }
      const difference = wordsAfterOr(item.quote);
      if (alternative.name === item.name && difference) {
        problems.push(
          ai(
            "alternative_names_it",
            `The alternative is named just "${item.name}", but the quote calls it "${difference}". Include that in its name.`,
          ),
        );
      }
    }
  }
  if (problems.length === 0 && item.amount === null && !NO_AMOUNT_NEEDED.test(item.quote)) {
    problems.push({
      rule: "amount_is_vague",
      who: "person",
      message: `The recipe gives no real amount: "${item.quote}".`,
    });
  }
  return problems;
}

export function checkLeftOut(source: string, item: LeftOut): Problem[] {
  const span = findQuote(source, item.quote);
  if (!span)
    return [
      ai(
        "quote_in_recipe",
        `The leftOut quote "${item.quote}" is not in the recipe word for word.`,
      ),
    ];
  const sentence = item.quote + (/^[^.!?\n,]*/.exec(source.slice(span.end))?.[0] ?? "");
  // With an amount beside it, it looks like a real ingredient, so a stray "no" is not enough.
  const hasAmount = quantitiesIn(item.quote).length > 0;
  if (isRuledOut(source, item.name, item.quote) || (!hasAmount && SAYS_LEFT_OUT.test(sentence)))
    return [];
  return [
    ai(
      "left_out_has_reason",
      `Nothing in "${item.quote}" says to leave out "${item.name}". If it is an ingredient, list it as one.`,
    ),
  ];
}

export function checkServings(source: string, servings: Servings | null): Problem[] {
  if (servings === null) {
    const written = /\b(?:serves|feeds)\s+\d[^.,;\n]*/i.exec(source);
    return written
      ? [ai("servings_skipped", `The recipe says "${written[0]}", but servings is empty.`)]
      : [];
  }
  const { min, max, quote } = servings;
  if (!findQuote(source, quote))
    return [
      ai(
        "servings_in_recipe",
        `The servings quote "${quote}" is not in the recipe. Set servings to null if it does not say.`,
      ),
    ];
  if (!SERVES.test(quote))
    return [
      ai(
        "servings_are_people",
        `"${quote}" says how much it makes, not how many people it serves. Set servings to null.`,
      ),
    ];
  const written = quantitiesIn(quote).map((quantity) => quantity.value);
  const grounded = [min, max].every(
    (value) => value > 0 && written.some((number) => sameAmount(number, value)),
  );
  return grounded && min <= max
    ? []
    : [ai("servings_in_recipe", `Servings ${min} to ${max} does not match the quote "${quote}".`)];
}

/** Blanks out everything an ingredient already claims, keeping positions the same. */
function unclaimed(source: string, claimedQuotes: string[]): string {
  let rest = source;
  for (const quote of claimedQuotes) {
    const span = findQuote(rest, quote);
    if (span)
      rest = rest.slice(0, span.start) + "\n".repeat(span.end - span.start) + rest.slice(span.end);
  }
  return rest;
}

type Phrase = { quantity: Quantity; text: string };

/** Splits text into "amount plus what follows", ending at punctuation, the next number, or a sensible length. */
function phrasesIn(text: string): Phrase[] {
  const quantities = quantitiesIn(text);
  const phrases: Phrase[] = [];
  let reached = 0;
  quantities.forEach((quantity, i) => {
    if (quantity.start < reached) return;
    // "1 (15 oz) can kidney beans" is one phrase, and the size in brackets is not a second ingredient.
    const size =
      quantity.unit === null
        ? (/^\s*\([^()\n]{1,30}\)/.exec(text.slice(quantity.end, quantity.end + 40))?.[0] ?? "")
        : "";
    const bodyStart = quantity.end + size.length;
    let next = i + 1;
    while (next < quantities.length && quantities[next]!.start < bodyStart) next += 1;
    const stop = Math.min(quantities[next]?.start ?? text.length, bodyStart + MAX_PHRASE);
    const body = /^(?:[^,;.!?()\n]|\.(?=\S))*/.exec(text.slice(bodyStart, stop))?.[0] ?? "";
    reached = bodyStart + body.length;
    phrases.push({ quantity, text: text.slice(quantity.start, reached).trim() });
  });
  return phrases;
}

/** Text with an amount and a unit that no ingredient claimed: the mistake the other rules cannot see. */
export function findMissed(
  source: string,
  claimedQuotes: string[],
  listedNames: string[],
): string[] {
  const claims = claimedQuotes.map((quote) => ({ quote, quantities: quantitiesIn(quote) }));
  const names = listedNames.map((name) => ({ name, naming: namingWords(name).join(" ") }));
  /** A step that repeats a listed item: same amount, same unit, and the name straight after it. */
  const isRepeat = ({ quantity, text }: Phrase) => {
    const said = `${words(text.slice(quantity.end - quantity.start))
      .filter((word) => !FILLER.has(word))
      .map(stem)
      .join(" ")} `;
    return names.some(
      ({ name, naming }) =>
        said.startsWith(`${naming} `) &&
        claims.some(
          (claim) =>
            claim.quantities.some(
              (q) => q.unit === quantity.unit && sameAmount(q.value, quantity.value),
            ) && mentions(claim.quote, name),
        ),
    );
  };
  return phrasesIn(unclaimed(source, claimedQuotes))
    .filter((phrase) => phrase.quantity.unit !== null && !isRepeat(phrase))
    .map(({ text }) => text);
}

/** Bare counts nobody claimed, like "2 eggs". Less certain than findMissed, because "cut into 2 pieces" looks the same. */
export function findUnclaimedCounts(source: string, claimedQuotes: string[]): string[] {
  const rest = unclaimed(source, claimedQuotes);
  return phrasesIn(rest)
    .filter(
      ({ quantity: { unit, start, end } }) =>
        unit === null &&
        !COUNTS_SOMETHING_ELSE.test(rest.slice(end, end + 40)) &&
        !COMES_AFTER_A_YIELD.test(rest.slice(Math.max(0, start - 40), start)),
    )
    .map(({ text }) => text);
}
