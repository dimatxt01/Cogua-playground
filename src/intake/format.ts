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
  if (text.trim() === "") return null;
  const value = quantitiesIn(text)[0]?.value;
  return value && value > 0 ? value : undefined;
}

export const formatServings = ({ min, max }: { min: number; max: number }) => (min === max ? `${min}` : `${min}–${max}`);

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
