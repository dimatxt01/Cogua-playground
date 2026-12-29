import { keyWords, mentions, nameWords, singular } from "./naming";
import { quantitiesIn, type Quantity, sameAmount } from "./quantities";
import { findQuote } from "./quote";

/** Finds amounts in the recipe that no ingredient accounts for. */

const MAX_PHRASE = 80;

/** What follows a bare number that is not counting an ingredient. */
const COUNTS_SOMETHING_ELSE = new RegExp(
  String.raw`^\s*(?:${[
    String.raw`°|degrees?\b|[fc]\b`,
    String.raw`h(?:ou)?rs?\b|min(?:ute)?s?\b|sec(?:ond)?s?\b|days?\b`,
    String.raw`in(?:ch(?:es)?)?\b|cm\b`,
    String.raw`["%\-–—.,;:!?)]|$`,
    String.raw`to\b|x\b|(?:at a )?times?\b|more\b|for\b|if\b|(?:of )?the\b`,
    String.raw`people\b|servings?\b|portions?\b`,
  ].join("|")})`,
  "i",
);
/** What comes before one: "serves 4", "step 2", "makes about 10-12". */
const AFTER_A_YIELD_OR_STEP =
  /\b(?:serves|feeds|makes|yields?|step|gas mark)\s+(?:about\s+|around\s+)?(?:\d+\s*(?:-|–|—|to)\s*)?$/i;

type Phrase = { quantity: Quantity; text: string };

/** Amounts with a unit that no ingredient quoted, like a skipped "1 tsp vanilla". */
export function findMissed(source: string, quotes: string[], names: string[]): string[] {
  const quoted = quotes.map((quote) => ({ quote, quantities: quantitiesIn(quote) }));

  // A step often repeats an ingredient, as in "add the 2 cups flour". That one was not missed.
  const isRepeat = ({ quantity, text }: Phrase) => {
    const afterAmount = keyWords(text.slice(quantity.end - quantity.start)).map(singular);
    const said = `${afterAmount.join(" ")} `;
    const isSame = (other: Quantity) =>
      other.unit === quantity.unit && sameAmount(other.value, quantity.value);
    return names.some(
      (name) =>
        said.startsWith(`${nameWords(name).join(" ")} `) &&
        quoted.some(({ quote, quantities }) => quantities.some(isSame) && mentions(quote, name)),
    );
  };

  return phrasesIn(blankOut(source, quotes))
    .filter((phrase) => phrase.quantity.unit !== null && !isRepeat(phrase))
    .map((phrase) => phrase.text);
}

/** Plain counts that no ingredient quoted, like "2 eggs". These can be wrong: "cut into 2 pieces" looks the same. */
export function findUnclaimedCounts(source: string, quotes: string[]): string[] {
  const rest = blankOut(source, quotes);
  return phrasesIn(rest)
    .filter(({ quantity: { unit, start, end } }) => {
      const before = rest.slice(Math.max(0, start - 40), start);
      const after = rest.slice(end, end + 40);
      return (
        unit === null && !COUNTS_SOMETHING_ELSE.test(after) && !AFTER_A_YIELD_OR_STEP.test(before)
      );
    })
    .map((phrase) => phrase.text);
}

/** Replaces each quote with line breaks, so what is left keeps its position. */
function blankOut(source: string, quotes: string[]): string {
  let rest = source;
  for (const quote of quotes) {
    const span = findQuote(rest, quote);
    if (!span) continue;
    const blank = "\n".repeat(span.end - span.start);
    rest = rest.slice(0, span.start) + blank + rest.slice(span.end);
  }
  return rest;
}

/** Cuts text into an amount plus the words after it, up to punctuation or the next amount. */
function phrasesIn(text: string): Phrase[] {
  const quantities = quantitiesIn(text);
  const phrases: Phrase[] = [];
  let reached = 0;
  for (const quantity of quantities) {
    if (quantity.start < reached) continue;
    const bodyStart = quantity.end + packageSize(text, quantity).length;
    const next = quantities.find(({ start }) => start >= bodyStart);
    const stop = Math.min(next?.start ?? text.length, bodyStart + MAX_PHRASE);
    const body = /^(?:[^,;.!?()\n]|\.(?=\S))*/.exec(text.slice(bodyStart, stop))![0];
    reached = bodyStart + body.length;
    phrases.push({ quantity, text: text.slice(quantity.start, reached).trim() });
  }
  return phrases;
}

/** The "(15 oz)" in "1 (15 oz) can beans". It belongs to the 1 and is not another ingredient. */
function packageSize(text: string, { unit, end }: Quantity): string {
  if (unit !== null) return "";
  return /^\s*\([^()\n]{1,30}\)/.exec(text.slice(end, end + 40))?.[0] ?? "";
}
