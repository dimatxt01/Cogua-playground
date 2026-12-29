import { toUnit, UNIT_PATTERN, type Unit } from "./units";

export type Quantity = { value: number; unit: Unit | null; start: number; end: number };

const VULGAR: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
};
const WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  half: 1 / 2,
  quarter: 1 / 4,
  dozen: 12,
};

/** One line per way of writing a number. Longer forms come first, so "1 1/2" isn't read as 1. */
const NUMBER = [
  // "half a dozen", "half dozen", "a half dozen"
  String.raw`\b(?<halfDozen>(?:a\s+)?half\s+(?:a\s+)?dozen)\b`,
  // "1 and a half", "two and a half"
  String.raw`(?<andHalf>(?:\d+|\b(?:one|two|three|four|five|six))[ \t]+and[ \t]+a[ \t]+half)\b`,
  // "1 1/2", "1-1/2", "1 and 1/2"
  String.raw`(?<mixed>\d+(?:[ \t]+and[ \t]+|[ \t]+|-)\d+[\/⁄]\d+)`,
  // "1/2"
  String.raw`(?<fraction>\d+[\/⁄]\d+)`,
  // "½", "1½", "1 ½"
  String.raw`(?<vulgar>(?:\d+(?:[ \t]+and[ \t]+|[ \t]|-)?)?[¼½¾⅓⅔⅛⅜⅝⅞])`,
  // "1,000", "1,000.5"
  String.raw`(?<thousands>\d{1,3}(?:,\d{3})+(?:\.\d+)?)`,
  // "2", "1.5", "1,5", ".5"
  String.raw`(?<decimal>\d+(?:\.\d+|,\d{1,2}(?!\d))?|\.\d+)`,
  // "half a", "half of an", "a half"
  String.raw`\b(?<half>half\s+(?:of\s+)?an?|a\s+half)\b`,
  // "a", "two", "dozen"
  String.raw`\b(?<word>${Object.keys(WORDS).join("|")})\b`,
].join("|");
const QUANTITY = new RegExp(String.raw`(?:${NUMBER})(?:\s*(?<unit>${UNIT_PATTERN})\b)?`, "gi");
/** What sits between the numbers in "2-3" and "2 to 3". */
const RANGE_GAP = /^\s*(?:-|–|—|to)\s*$/;
const BARE_MEASURE = /\b(?:pinch|dash|handful|bunch|sprig)\b/gi;

function divide(text: string): number {
  const [top, bottom] = text.split(/[/⁄]/).map(Number);
  return top! / bottom!;
}

function valueOf(groups: Record<string, string | undefined>): number {
  const { halfDozen, andHalf, mixed, fraction, vulgar, thousands, decimal, half, word } = groups;
  if (halfDozen) return 6;
  if (andHalf) {
    const whole = andHalf.split(/\s/)[0]!.toLowerCase();
    return (WORDS[whole] ?? Number(whole)) + 1 / 2;
  }
  if (mixed) return Number.parseInt(mixed, 10) + divide(/\d+[/⁄]\d+$/.exec(mixed)![0]);
  if (fraction) return divide(fraction);
  if (vulgar) return (Number.parseInt(vulgar, 10) || 0) + VULGAR[vulgar.at(-1)!]!;
  if (thousands) return Number(thousands.replaceAll(",", ""));
  if (decimal) return Number(decimal.replace(",", "."));
  if (half) return 1 / 2;
  return WORDS[word!.toLowerCase()]!;
}

/** Finds every number in the text, with the unit right after it if there is one. */
export function quantitiesIn(text: string): Quantity[] {
  const found: Quantity[] = [];
  for (const match of text.matchAll(QUANTITY)) {
    const groups = match.groups!;
    const unit = groups.unit ? toUnit(groups.unit) : null;
    // "a" counts as 1 in "a pinch" but not in "a big pot".
    if (groups.word && /^an?$/i.test(groups.word) && !unit) continue;
    found.push({
      value: valueOf(groups),
      unit,
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  // In "2-3 tbsp" the unit belongs to both ends of the range.
  found.forEach((quantity, i) => {
    const next = found[i + 1];
    if (next && quantity.unit === null && RANGE_GAP.test(text.slice(quantity.end, next.start)))
      quantity.unit = next.unit;
  });
  // "pinch of salt" means one pinch.
  for (const match of text.matchAll(BARE_MEASURE)) {
    const end = match.index + match[0].length;
    if (!found.some((q) => q.start <= match.index && q.end >= end)) {
      found.push({ value: 1, unit: toUnit(match[0]), start: match.index, end });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

export const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.01;
