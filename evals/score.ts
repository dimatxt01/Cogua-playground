import type { ReadResult, Row } from "../src/reader/run";

type Measure = { name: string; amount: number | null; unit: string | null };
export type Expected =
  | { notARecipe: true }
  | {
      notARecipe?: undefined;
      title: string;
      servings: { min: number; max: number } | null;
      makes: string | null;
      ingredients: (Measure & { note: string | null; alternative: Measure | null })[];
      needsLook: string[];
      leftOut: string[];
    };

/**
 * must: amounts, units, alternatives, servings, what is flagged, nothing missing or invented.
 * wording: names, notes and titles, where two good answers can differ.
 */
export type Check = {
  level: "must" | "wording";
  item: string;
  field: string;
  pass: boolean;
  want: string;
  got: string;
  flagged: boolean;
};

const words = (text: string) =>
  (text.toLowerCase().match(/\p{L}+/gu) ?? []).map((word) => word.replace(/(?:es|s)$/, ""));
const sameThing = (a: string, b: string) => {
  const [left, right] = [words(a), words(b)];
  return left.every((word) => right.includes(word)) || right.every((word) => left.includes(word));
};
const show = (value: unknown) => (value === null || value === undefined ? "none" : String(value));
const measure = (item: Measure | null) =>
  item
    ? [item.amount === null ? "no amount" : Number(item.amount.toFixed(2)), item.unit]
        .filter(Boolean)
        .join(" ")
    : "none";
const range = (servings: { min: number; max: number } | null) =>
  servings ? `${servings.min}-${servings.max}` : "none";

export function score(expected: Expected, result: ReadResult): Check[] {
  const checks: Check[] = [];
  const add = (
    level: Check["level"],
    item: string,
    field: string,
    want: string,
    got: string,
    flagged = false,
    pass = want === got,
  ) => checks.push({ level, item, field, pass, want, got, flagged });

  if (expected.notARecipe) {
    add("must", "text", "is it a recipe", "not_a_recipe", result.status);
    return checks;
  }
  add("must", "text", "is it a recipe", "ok", result.status);
  add("must", "recipe", "servings", range(expected.servings), range(result.servings));
  add("wording", "recipe", "title", expected.title.toLowerCase(), show(result.title).toLowerCase());
  add(
    "wording",
    "recipe",
    "makes",
    show(expected.makes),
    show(result.makes),
    false,
    sameThing(show(expected.makes), show(result.makes)),
  );

  const unmatched = new Set<Row>(result.ingredients);
  for (const want of expected.ingredients) {
    const got = [...unmatched].find((row) => sameThing(row.name, want.name));
    if (!got) {
      const flagged = result.missed.some((item) => sameThing(item.quote, want.name));
      add("must", want.name, "listed", "yes", "no", flagged);
      continue;
    }
    unmatched.delete(got);
    const flagged = got.state === "needs_look";
    add("must", want.name, "amount", measure(want), measure(got), flagged);
    add(
      "must",
      want.name,
      "alternative",
      measure(want.alternative),
      measure(got.alternative),
      flagged,
    );
    if (want.alternative)
      add(
        "wording",
        want.name,
        "alternative name",
        want.alternative.name,
        show(got.alternative?.name).toLowerCase(),
      );
    add(
      "must",
      want.name,
      "needs a look",
      String(expected.needsLook.includes(want.name)),
      String(flagged),
      flagged,
    );
    add("wording", want.name, "name", want.name, got.name.toLowerCase());
    add(
      "wording",
      want.name,
      "note",
      show(want.note),
      show(got.note),
      flagged,
      words(show(want.note)).join() === words(show(got.note)).join(),
    );
  }
  for (const row of unmatched)
    add("must", row.name, "invented", "not listed", measure(row), row.state === "needs_look");
  for (const item of result.missed)
    add("must", item.quote, "flagged for nothing", "not flagged", "flagged", true);
  for (const name of expected.leftOut) {
    add(
      "must",
      name,
      "left out",
      "yes",
      result.leftOut.some((item) => sameThing(item.name, name)) ? "yes" : "no",
    );
  }
  return checks;
}
