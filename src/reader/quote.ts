export type Span = { start: number; end: number };

/** Swaps lookalike characters one for one, so positions still line up with the original text. */
const fold = (text: string) =>
  text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\u00a0/g, " ");

/** True when the match starts or ends inside a word or a number: "1/2 cups" inside "1 1/2 cups". */
function isCutShort(text: string, { start, end }: Span): boolean {
  const before = text.slice(Math.max(0, start - 20), start);
  const quote = text.slice(start, end);
  const after = text.slice(end, end + 20);
  if (/[\p{L}\p{N}]$/u.test(before) && /^[\p{L}\p{N}]/u.test(quote)) return true;
  if (/[\p{L}\p{N}]$/u.test(quote) && /^[\p{L}\p{N}]/u.test(after)) return true;
  if (/^\.?\p{N}/u.test(quote)) {
    if (/\p{N}(?:[/⁄.,]|[ \t]*-[ \t]*|[ \t]+(?:and|to)[ \t]+)$/u.test(before)) return true;
    if (/\p{N}[ \t]+$/u.test(before) && /^(?:\d+[/⁄]\d|[¼½¾⅓⅔⅛⅜⅝⅞])/.test(quote)) return true;
  }
  return (
    /\p{N}$/u.test(quote) &&
    /^(?:[/⁄.,]\p{N}|[ \t]*-[ \t]*\p{N}|[ \t]+(?:\d+[/⁄]\d|[¼½¾⅓⅔⅛⅜⅝⅞]))/u.test(after)
  );
}

/** Finds a quote in the recipe word for word. Only the spacing and quote style may differ. */
export function findQuote(source: string, quote: string): Span | null {
  const words = fold(quote).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const text = fold(source);
  for (const match of text.matchAll(new RegExp(pattern, "g"))) {
    const span = { start: match.index, end: match.index + match[0].length };
    if (!isCutShort(text, span)) return span;
  }
  return null;
}
