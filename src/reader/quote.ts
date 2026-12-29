type Span = { start: number; end: number };

/** Swaps curly quotes and long dashes for plain ones. One for one, so positions stay the same. */
const plainPunctuation = (text: string) =>
  text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\u00a0/g, " ");

/** The part of a number that can sit before "2 cups": "1/", "1.", "1-", "1 to ". */
const START_OF_A_NUMBER = /\p{N}(?:[/⁄.,]|[ \t]*-[ \t]*|[ \t]+(?:and|to)[ \t]+)$/u;
/** The part that can sit after "1": "/2", ".5", "-2", " 1/2", " ½". */
const REST_OF_A_NUMBER = /^(?:[/⁄.,]\p{N}|[ \t]*-[ \t]*\p{N}|[ \t]+(?:\d+[/⁄]\d|[¼½¾⅓⅔⅛⅜⅝⅞]))/u;
/** "1/2 cups" or "½ cups". After "1 " it is the second half of "1 1/2 cups". */
const FRACTION_FIRST = /^(?:\d+[/⁄]\d|[¼½¾⅓⅔⅛⅜⅝⅞])/;

/** True when the match starts or ends inside a word or a number: "1/2 cups" inside "1 1/2 cups". */
function isCutShort(text: string, { start, end }: Span): boolean {
  const before = text.slice(Math.max(0, start - 20), start);
  const quote = text.slice(start, end);
  const after = text.slice(end, end + 20);
  if (isOneWord(before, quote) || isOneWord(quote, after)) return true;
  if (/^\.?\p{N}/u.test(quote) && START_OF_A_NUMBER.test(before)) return true;
  if (FRACTION_FIRST.test(quote) && /\p{N}[ \t]+$/u.test(before)) return true;
  return /\p{N}$/u.test(quote) && REST_OF_A_NUMBER.test(after);
}

/** True for "butter" and "milk", false for "butter" and " milk". */
const isOneWord = (left: string, right: string) =>
  /[\p{L}\p{N}]$/u.test(left) && /^[\p{L}\p{N}]/u.test(right);

/** Finds a quote in the recipe word for word. Only spacing and quote marks may differ. */
export function findQuote(source: string, quote: string): Span | null {
  const words = plainPunctuation(quote).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const text = plainPunctuation(source);
  for (const match of text.matchAll(new RegExp(pattern, "g"))) {
    const span = { start: match.index, end: match.index + match[0].length };
    if (!isCutShort(text, span)) return span;
  }
  return null;
}

/** Covers part of a text with filler, one character for one, so positions stay the same. */
export const cover = (text: string, { start, end }: Span, filler: string) =>
  text.slice(0, start) + filler.repeat(end - start) + text.slice(end);
