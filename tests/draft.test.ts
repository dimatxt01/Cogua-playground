import { describe, expect, it } from "vitest";
import * as d from "@/intake/draft";
import { formatAmount, formatMeasure, parseAmount, stepAmount } from "@/intake/format";
import type { ReadResult } from "@/reader/run";
import saved from "@/samples/saved.json";
import { SAMPLES } from "@/samples/recipes";

const draftOf = (id: keyof typeof saved) =>
  d.fromResult(SAMPLES.find((s) => s.id === id)!.text, saved[id] as unknown as ReadResult);
const asked = (draft: d.Draft) =>
  d.questionsFor(draft).map((q) => ("item" in q ? `${q.kind}: ${q.item.name}` : q.kind));

describe("what the intake asks", () => {
  it("chili: only the chili powder choice, because servings are written down", () => {
    expect(asked(draftOf("1-chili"))).toEqual(["choice: chili powder"]);
  });
  it("pancakes: only servings, because it says how many pancakes but not how many people", () => {
    const draft = draftOf("2-pancakes");
    expect(asked(draft)).toEqual(["servings"]);
    expect(draft.makes).toContain("12 pancakes");
  });
  it("pasta: the flagged item first, then what is missing, then choices", () => {
    expect(asked(draftOf("3-pasta"))).toEqual(["amount: parmesan", "servings", "choice: garlic"]);
  });
});

describe("one tap answers", () => {
  const pasta = draftOf("3-pasta");
  const id = (name: string) => pasta.items.find((item) => item.name === name)!.id;

  it("keeps a vague amount in the writer's own word", () => {
    const next = d.keepAsWritten(pasta, id("parmesan"));
    expect(next.items.find((item) => item.name === "parmesan")).toMatchObject({
      amount: null,
      note: "lots",
      ask: null,
    });
    expect(asked(next)).not.toContain("amount: parmesan");
  });
  it("swaps in the alternative and can swap back", () => {
    const swapped = d.choose(pasta, id("garlic"), "alternative");
    expect(swapped.items.find((item) => item.id === id("garlic"))).toMatchObject({
      name: "jarred garlic",
      amount: 1.5,
      unit: "tsp",
    });
    const back = d.choose(swapped, id("garlic"), "alternative");
    expect(back.items.find((item) => item.id === id("garlic"))).toMatchObject({
      name: "garlic",
      amount: 3,
      unit: "clove",
    });
  });
  it("lets the person skip servings", () => {
    expect(asked(d.setServings(pasta, null))).not.toContain("servings");
  });
  it("adds skipped text as an ingredient", () => {
    const draft = { ...pasta, missed: [{ id: "m", quote: "1 tsp vanilla" }] };
    const next = d.addMissed(draft, "m");
    expect(next.items.at(-1)).toMatchObject({ name: "vanilla", amount: 1, unit: "tsp" });
    expect(next.missed).toEqual([]);
  });
  it("is ready to save once everything is answered", () => {
    let draft = d.keepAsWritten(pasta, id("parmesan"));
    draft = d.setServings(draft, { min: 4, max: 4 });
    draft = d.choose(draft, id("garlic"), "original");
    expect(d.questionsFor(draft)).toEqual([]);
  });
});

describe("why something is flagged", () => {
  const source = "3 cloves garlic or 1 1/2 tsp jarred, 1/4 cup olive oil";
  const garlic = {
    name: "garlic",
    amount: 3,
    unit: "clove",
    note: null,
    alternative: null,
    quote: "3 cloves garlic or 1 1/2 tsp jarred",
  };
  const read = (row: object, why: string) =>
    d.fromResult(source, {
      ...(saved["3-pasta"] as unknown as ReadResult),
      ingredients: [{ ...garlic, id: "g", state: "needs_look", why, ...row }],
    } as ReadResult);
  const first = (draft: d.Draft) => draft.items[0]!;

  it("keeps the rule that failed, so the person can be told", () => {
    expect(first(read({ amount: 4 }, "amount_in_quote"))).toMatchObject({
      ask: "confirm",
      doubt: { rule: "amount_in_quote", about: "item" },
    });
  });
  it("blames the second option when only that is wrong", () => {
    const wrong = read(
      { alternative: { name: "jarred garlic", amount: 2, unit: "tsp" } },
      "amount_in_quote",
    );
    expect(first(wrong).doubt).toEqual({ rule: "amount_in_quote", about: "alternative" });
    expect(first(d.dropAlternative(wrong, "g"))).toMatchObject({
      amount: 3,
      unit: "clove",
      alternative: null,
      ask: null,
      choiceOpen: false,
    });
  });
  it("never shows words as a quote when the recipe does not have them", () => {
    expect(first(read({ quote: "4 cloves of garlic" }, "quote_in_recipe")).quote).toBeNull();
    expect(first(read({ amount: 4 }, "amount_in_quote")).quote).toBe(garlic.quote);
  });
  it("has nothing to explain when the row is fine", () => {
    expect(draftOf("1-chili").items.every((item) => item.doubt === null)).toBe(true);
  });
});

describe("nudging an amount up and down", () => {
  it.each([
    [0.25, "cup", 1, 0.5],
    [1 / 3, "cup", 1, 0.5],
    [1 / 3, "cup", -1, 0.25],
    [1.5, "tsp", 1, 2],
    [1, "tsp", -1, 0.75],
    [3, "clove", -1, 2],
    [0.5, null, 1, 1],
    [200, "g", 1, 225],
    [100, "g", -1, 95],
    [5, "ml", -1, 4],
    [null, null, 1, 1],
    [null, "cup", 1, 0.25],
  ] as const)("%s %s by %i gives %s", (amount, unit, by, next) => {
    expect(stepAmount(amount, unit, by)).toBeCloseTo(next);
  });
  it("never goes to zero or below", () => {
    expect(stepAmount(1, "clove", -1)).toBe(1);
    expect(stepAmount(0.25, "cup", -1)).toBe(0.25);
    expect(stepAmount(null, null, -1)).toBeNull();
  });
});

describe("amounts", () => {
  it.each([
    [1.5, "1½"],
    [0.25, "¼"],
    [200, "200"],
    [0.333, "⅓"],
    [2.4, "2.4"],
  ])("shows %d as %s", (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });
  it.each([
    ["1 1/2", 1.5],
    ["½", 0.5],
    ["2", 2],
    ["", null],
    ["lots", undefined],
    ["0", undefined],
  ])("reads %j as %s", (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });
  it("uses plurals where people do", () => {
    expect(formatMeasure({ amount: 3, unit: "clove" })).toBe("3 cloves");
    expect(formatMeasure({ amount: 200, unit: "g" })).toBe("200 g");
    expect(formatMeasure({ amount: null, unit: null })).toBe("");
  });
});
