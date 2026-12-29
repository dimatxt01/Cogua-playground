import { quantitiesIn } from "@/reader/quantities";
import { toUnit, type Unit, unitLabel } from "@/reader/units";

const FRACTIONS: [number, string][] = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

export function formatAmount(value: number): string {
  const whole = Math.floor(value + 0.001);
  const part = value - whole;
  if (part < 0.01) return String(whole);
  const fraction = FRACTIONS.find(([size]) => Math.abs(size - part) < 0.01)?.[1];
  return fraction ? `${whole || ""}${fraction}` : String(Number(value.toFixed(2)));
}

type Amount = { amount: number | null; unit: string | null };

export function formatMeasure({ amount, unit }: Amount): string {
  if (amount === null) return "";
  return unit ? `${formatAmount(amount)} ${unitLabel(unit, amount)}` : formatAmount(amount);
}

/** "3 cloves garlic", or just "salt" when there is no amount. */
export function formatItem(item: Amount & { name: string }): string {
  return [formatMeasure(item), item.name].filter(Boolean).join(" ");
}

/** null means it was left empty. undefined means it is not a number. */
export function parseAmount(text: string): number | null | undefined {
  const typed = text.trim();
  if (typed === "") return null;
  const [found, ...others] = quantitiesIn(typed);
  // The number has to be the whole text, or "2 or 3" would be saved as 2.
  const isWhole =
    found && others.length === 0 && !found.unit && found.start === 0 && found.end === typed.length;
  return isWhole && found.value > 0 ? found.value : undefined;
}

const IN_QUARTERS = new Set<Unit | null>(["cup", "pint", "quart", "l", "kg", "lb"]);

/** 25 g at a time around 200 g, but 1 g at a time around 5 g. */
function stepSize(unit: Unit | null, amount: number): number {
  if (unit === "g" || unit === "ml") return amount > 100 ? 25 : amount > 20 ? 5 : 1;
  if (unit === "tsp" || unit === "tbsp") return amount > 1 ? 0.5 : 0.25;
  return IN_QUARTERS.has(unit) ? 0.25 : 1;
}

/** Computers store 1/3 slightly off. This makes sure a step never lands on the amount it started from. */
const TINY = 1e-6;

/** The next round amount up or down. Never goes to zero. */
export function stepAmount(amount: number | null, unit: string | null, by: 1 | -1): number | null {
  if (amount === null && by < 0) return null;
  const from = amount ?? 0;
  const size = stepSize(unit === null ? null : toUnit(unit), from + by * TINY);
  const steps = by > 0 ? Math.floor((from + TINY) / size) + 1 : Math.ceil((from - TINY) / size) - 1;
  return steps > 0 ? steps * size : amount;
}

export const formatServings = ({ min, max }: { min: number; max: number }) =>
  min === max ? `${min}` : `${min}–${max}`;

/** "makes about 12 pancakes" gives "about 12 pancakes". */
export const withoutMakes = (makes: string) => makes.replace(/^makes\s+/i, "");

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
