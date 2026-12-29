import { quantitiesIn } from "@/reader/quantities";
import { unitLabel } from "@/reader/units";

const FRACTIONS: [number, string][] = [
  [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [3 / 8, "⅜"], [1 / 2, "½"], [5 / 8, "⅝"], [2 / 3, "⅔"], [3 / 4, "¾"], [7 / 8, "⅞"],
];

export function formatAmount(value: number): string {
  const whole = Math.floor(value + 0.001);
  const part = value - whole;
  if (part < 0.01) return String(whole);
  const fraction = FRACTIONS.find(([size]) => Math.abs(size - part) < 0.01)?.[1];
  return fraction ? `${whole || ""}${fraction}` : String(Number(value.toFixed(2)));
}

export function formatMeasure({ amount, unit }: { amount: number | null; unit: string | null }): string {
  if (amount === null) return "";
  return unit ? `${formatAmount(amount)} ${unitLabel(unit, amount)}` : formatAmount(amount);
}

/** null means left empty on purpose, undefined means we could not read it as a number. */
export function parseAmount(text: string): number | null | undefined {
  const typed = text.trim();
  if (typed === "") return null;
  const [found, ...others] = quantitiesIn(typed);
  // Read all of it or none of it, so "2 or 3" is never quietly saved as 2.
  const isWhole = found && others.length === 0 && !found.unit && found.start === 0 && found.end === typed.length;
  return isWhole && found.value > 0 ? found.value : undefined;
}

export const formatServings = ({ min, max }: { min: number; max: number }) => (min === max ? `${min}` : `${min}–${max}`);

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
