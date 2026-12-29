import type { ReadResult, Row } from "../src/reader/run";
import type { Measure } from "../src/reader/schema";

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

type Compared = Pick<Check, "item" | "field" | "want" | "got"> & Partial<Check>;

/** Compares a result with the expected answer, field by field. */
export function score(expected: Expected, result: ReadResult): Check[] {
  const checks: Check[] = [];
  const compare = (level: Check["level"], check: Compared) =>
    checks.push({ level, flagged: false, pass: check.want === check.got, ...check });
  const must = (check: Compared) => compare("must", check);
  const wording = (check: Compared) => compare("wording", check);

  const status = expected.notARecipe ? "not_a_recipe" : "ok";
  must({ item: "text", field: "is it a recipe", want: status, got: result.status });
  if (expected.notARecipe) return checks;

  must({
    item: "recipe",
    field: "servings",
    want: range(expected.servings),
    got: range(result.servings),
  });
  wording({
    item: "recipe",
    field: "title",
    want: expected.title.toLowerCase(),
    got: show(result.title).toLowerCase(),
  });
  const [wantMakes, gotMakes] = [show(expected.makes), show(result.makes)];
  wording({
    item: "recipe",
    field: "makes",
    want: wantMakes,
    got: gotMakes,
    pass: sameThing(wantMakes, gotMakes),
  });

  const unmatched = new Set<Row>(result.ingredients);
  for (const want of expected.ingredients) {
    const item = want.name;
    const got = [...unmatched].find((row) => sameThing(row.name, item));
    if (!got) {
      const flagged = result.missed.some(({ quote }) => sameThing(quote, item));
      must({ item, field: "listed", want: "yes", got: "no", flagged });
      continue;
    }
    unmatched.delete(got);
    const flagged = got.state === "needs_look";
    const shouldFlag = expected.needsLook.includes(item);

    must({ item, field: "amount", want: measure(want), got: measure(got), flagged });
    must({
      item,
      field: "alternative",
      want: measure(want.alternative),
      got: measure(got.alternative),
      flagged,
    });
    if (want.alternative) {
      const gotName = show(got.alternative?.name).toLowerCase();
      wording({ item, field: "alternative name", want: want.alternative.name, got: gotName });
    }
    must({
      item,
      field: "needs a look",
      want: String(shouldFlag),
      got: String(flagged),
      flagged,
    });
    wording({ item, field: "name", want: item, got: got.name.toLowerCase() });
    const [wantNote, gotNote] = [show(want.note), show(got.note)];
    wording({
      item,
      field: "note",
      want: wantNote,
      got: gotNote,
      flagged,
      pass: words(wantNote).join() === words(gotNote).join(),
    });
  }

  for (const row of unmatched) {
    const flagged = row.state === "needs_look";
    must({ item: row.name, field: "invented", want: "not listed", got: measure(row), flagged });
  }
  for (const { quote } of result.missed) {
    must({
      item: quote,
      field: "flagged for nothing",
      want: "not flagged",
      got: "flagged",
      flagged: true,
    });
  }
  for (const item of expected.leftOut) {
    const isListed = result.leftOut.some(({ name }) => sameThing(name, item));
    must({ item, field: "left out", want: "yes", got: isListed ? "yes" : "no" });
  }
  return checks;
}
