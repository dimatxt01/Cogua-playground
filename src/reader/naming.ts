import { findQuote } from "./quote";

/** Deciding whether a piece of recipe text names an ingredient, or says to leave it out. */

const FILLER = new Set(["of", "the", "and", "or", "a", "an", "fresh", "large", "small", "medium"]);

const NEGATION = /\b(?:not|no|without)\b/i;
/** "NOT soda", "without walnuts". Captures "soda" and "walnuts". */
const NEGATED = /\b(?:not|no|without|skip|omit)[ \t]+([\p{L}'\- \t]+)/giu;
/** In "no soda this time" the ingredient is only "soda". */
const AFTER_THE_NAME =
  /\b(?:this|time|please|at|in|on|here|for|if|because|since|as|needed|allowed|either)\b.*/i;

/** Follows an ingredient that was dropped: "heavy cream but i cut it". Not "butter, i cut it into cubes". */
const THEN_REMOVED = new RegExp(
  [
    String.raw`^[^,;().!?\n]*,?\s*`,
    String.raw`(?:but\s+(?:(?:i|we)\s+)?|(?:i|we)\s+)(?:\w+\s+)?`,
    String.raw`(?:cut|left|took|skip(?:ped)?|dropped|removed|omit(?:ted)?)\s+(?:it|that|them)\b`,
    String.raw`(?!\s+(?:in|into|up|thin\w*|small|fine\w*)\b)`,
  ].join(""),
  "i",
);

export const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

export const keyWords = (text: string) => words(text).filter((word) => !FILLER.has(word));

const IRREGULAR = new Map([
  ["leaves", "leaf"],
  ["loaves", "loaf"],
  ["halves", "half"],
  ["chilies", "chili"],
  ["chillies", "chilli"],
  ["cookies", "cookie"],
  ["brownies", "brownie"],
  ["smoothies", "smoothie"],
  ["veggies", "veggie"],
  ["pies", "pie"],
]);

export const singular = (word: string) =>
  IRREGULAR.get(word) ??
  word
    .replace(/ies$/, "y")
    .replace(/(ss|x|z|ch|sh|o)es$/, "$1")
    .replace(/([^s])s$/, "$1");

/** The words that identify an ingredient: "fresh tomatoes" gives ["tomato"]. */
export function nameWords(name: string): string[] {
  const kept = keyWords(name);
  return (kept.length > 0 ? kept : words(name)).map(singular);
}

/** Every word of the name has to be in the text, so "baking soda" does not match "baking powder". */
export function mentions(text: string, name: string): boolean {
  const present = new Set(words(text).map(singular));
  const wanted = nameWords(name);
  return wanted.length > 0 && wanted.every((word) => present.has(word));
}

/** True when the recipe brings this ingredient up only to rule it out. */
export function isRuledOut(source: string, name: string, quote: string): boolean {
  const sentence = quoteToSentenceEnd(source, quote);
  return saysNoTo(sentence, name) || isRemovedAfterwards(sentence, name);
}

/** "heavy cream" gives "heavy cream but i cut it". */
function quoteToSentenceEnd(source: string, quote: string): string {
  const span = findQuote(source, quote);
  if (!span || /[.!?\n]\s*$/.test(quote)) return quote;
  return quote + /^[^.!?\n]*/.exec(source.slice(span.end))![0];
}

/** "NOT soda" rules out baking soda, but "not brown sugar" does not rule out sugar. */
function saysNoTo(text: string, name: string): boolean {
  if (NEGATION.test(name)) return false;
  const wanted = nameWords(name);
  const isTheName = (phrase: string) => {
    const said = keyWords(phrase.replace(AFTER_THE_NAME, ""))
      .filter((word) => !/^(?:any|more|add|use)$/.test(word))
      .map(singular);
    return (
      said.length > 0 &&
      said.length <= wanted.length &&
      said.join(" ") === wanted.slice(-said.length).join(" ")
    );
  };
  const negated = [...text.matchAll(NEGATED)].flatMap((match) =>
    match[1]!.split(/\b(?:or|and|nor)\b/i),
  );
  const saidElsewhere = mentions(text.replace(NEGATED, " "), name);
  return negated.some(isTheName) && !saidElsewhere;
}

function isRemovedAfterwards(sentence: string, name: string): boolean {
  const last = nameWords(name).at(-1);
  if (!last) return false;
  const at = sentence.toLowerCase().search(new RegExp(String.raw`(?<!\p{L})${last}`, "u"));
  if (at < 0) return false;
  const after = sentence.slice(at + last.length, at + 200).replace(/^\p{L}+/u, "");
  return THEN_REMOVED.test(after);
}
