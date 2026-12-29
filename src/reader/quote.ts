export type Span = { start: number; end: number };

/** Swaps lookalike characters one for one, so positions still line up with the original text. */
const fold = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\u00a0/g, " ");

/** Finds a quote in the recipe word for word. Only the spacing and quote style may differ. */
export function findQuote(source: string, quote: string): Span | null {
  const words = fold(quote).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const match = new RegExp(pattern).exec(fold(source));
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}
