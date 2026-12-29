/** Every unit we accept, with the ways people write it. Anything else is not a unit. */
const SPELLINGS = {
  tsp: ["tsp", "tsps", "teaspoon", "teaspoons"],
  tbsp: ["tbsp", "tbsps", "tbs", "tablespoon", "tablespoons"],
  cup: ["cup", "cups"],
  "fl oz": ["fl oz", "fluid ounce", "fluid ounces"],
  pint: ["pint", "pints", "pt"],
  quart: ["quart", "quarts", "qt"],
  ml: ["ml", "milliliter", "milliliters", "millilitre", "millilitres"],
  l: ["l", "liter", "liters", "litre", "litres"],
  g: ["g", "gram", "grams"],
  kg: ["kg", "kilo", "kilos", "kilogram", "kilograms"],
  oz: ["oz", "ounce", "ounces"],
  lb: ["lb", "lbs", "pound", "pounds"],
  can: ["can", "cans", "tin", "tins"],
  jar: ["jar", "jars"],
  box: ["box", "boxes"],
  packet: ["packet", "packets", "package", "packages", "pack", "packs"],
  bunch: ["bunch", "bunches"],
  clove: ["clove", "cloves"],
  slice: ["slice", "slices"],
  stick: ["stick", "sticks"],
  sprig: ["sprig", "sprigs"],
  stalk: ["stalk", "stalks"],
  head: ["head", "heads"],
  handful: ["handful", "handfuls"],
  pinch: ["pinch", "pinches"],
  dash: ["dash", "dashes"],
} as const;

export type Unit = keyof typeof SPELLINGS;
export const UNITS = Object.keys(SPELLINGS) as Unit[];

const BY_SPELLING = new Map<string, Unit>(
  UNITS.flatMap((unit) => SPELLINGS[unit].map((spelling) => [spelling, unit] as const)),
);

/** Longest first, so "fl oz" wins over "oz" and "cups" over "cup". */
export const UNIT_PATTERN = [...BY_SPELLING.keys()].sort((a, b) => b.length - a.length).join("|");

export function toUnit(text: string): Unit | null {
  return BY_SPELLING.get(text.trim().toLowerCase().replace(/\.$/, "").replace(/\s+/g, " ")) ?? null;
}

const PLURALS: Partial<Record<Unit, string>> = {
  cup: "cups",
  pint: "pints",
  quart: "quarts",
  can: "cans",
  jar: "jars",
  box: "boxes",
  packet: "packets",
  bunch: "bunches",
  clove: "cloves",
  slice: "slices",
  stick: "sticks",
  sprig: "sprigs",
  stalk: "stalks",
  head: "heads",
  handful: "handfuls",
  pinch: "pinches",
  dash: "dashes",
};

export function unitLabel(unit: string, amount: number | null): string {
  return amount !== null && amount > 1 ? (PLURALS[unit as Unit] ?? unit) : unit;
}
