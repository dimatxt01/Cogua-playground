import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkIngredient,
  checkLeftOut,
  checkServings,
  findMissed,
  findUnclaimedCounts,
} from "@/reader/check";
import type { Ingredient } from "@/reader/schema";

const recipe = (name: string) => readFileSync(`evals/recipes/${name}.txt`, "utf8");
const chili = recipe("1-chili");
const pancakes = recipe("2-pancakes");
const pasta = recipe("3-pasta");

const row = (over: Partial<Ingredient>): Ingredient => ({
  name: "ground beef",
  amount: 2,
  unit: "lb",
  note: null,
  alternative: null,
  quote: "2 lbs ground beef",
  ...over,
});
const rules = (source: string, over: Partial<Ingredient>) =>
  checkIngredient(source, row(over)).map((p) => p.rule);

describe("good rows pass", () => {
  it.each<[string, string, Partial<Ingredient>]>([
    ["plain", chili, {}],
    ["counted, no unit", chili, { name: "onion", amount: 1, unit: null, quote: "1 onion diced" }],
    [
      "can with a size",
      chili,
      { name: "kidney beans", amount: 1, unit: "can", quote: "1 (15 oz) can kidney beans drained" },
    ],
    ["to taste", chili, { name: "salt", amount: null, unit: null, quote: "salt to taste" }],
    ["implied one", pancakes, { name: "salt", amount: 1, unit: "pinch", quote: "pinch of salt" }],
    [
      "NOT next to the real one",
      pancakes,
      { name: "baking powder", amount: 1, unit: "tsp", quote: "1 tsp baking powder (NOT soda)" },
    ],
    [
      "alternative amount",
      chili,
      {
        name: "chili powder",
        amount: 1,
        unit: "tbsp",
        quote: "1 tbsp chili powder (2 if you like it hot)",
        alternative: { name: "chili powder", amount: 2, unit: "tbsp" },
      },
    ],
    [
      "alternative ingredient",
      pasta,
      {
        name: "garlic",
        amount: 3,
        unit: "clove",
        quote: "3 cloves garlic or 1 1/2 tsp jarred",
        alternative: { name: "jarred garlic", amount: 1.5, unit: "tsp" },
      },
    ],
  ])("%s", (_label, source, over) => {
    expect(rules(source, over)).toEqual([]);
  });
});

describe("bad rows are caught", () => {
  it.each<[string, string, string, Partial<Ingredient>]>([
    ["amount is not a number", "amount_is_number", chili, { amount: Number.NaN }],
    ["amount is negative", "amount_is_number", chili, { amount: -2 }],
    ["amount is not in the quote", "amount_in_quote", chili, { amount: 3 }],
    [
      "1 1/2 misread as 1",
      "amount_in_quote",
      pasta,
      { name: "garlic", amount: 1, unit: "tsp", quote: "1 1/2 tsp jarred" },
    ],
    ["amount skipped but written down", "amount_in_quote", chili, { amount: null, unit: null }],
    ["unit is made up", "unit_is_real", chili, { unit: "glug" }],
    ["unit is real but not what it says", "unit_matches", chili, { unit: "kg" }],
    ["unit skipped but written down", "unit_matches", chili, { unit: null }],
    [
      "can size used as the amount",
      "unit_matches",
      chili,
      {
        name: "kidney beans",
        amount: 15,
        unit: "can",
        quote: "1 (15 oz) can kidney beans drained",
      },
    ],
    ["quote is not in the recipe", "quote_in_recipe", chili, { quote: "2 lbs lean ground beef" }],
    ["quote is about something else", "quote_names_it", chili, { name: "turkey" }],
    [
      "NOT soda",
      "ruled_out",
      pancakes,
      { name: "baking soda", amount: null, unit: null, quote: "NOT soda" },
    ],
    [
      "cream that was cut",
      "ruled_out",
      pasta,
      { name: "heavy cream", amount: null, unit: null, quote: "heavy cream" },
    ],
    [
      "alternative nobody offered",
      "alternative_is_offered",
      pasta,
      {
        name: "spaghetti",
        amount: 8,
        unit: "oz",
        quote: "half a box of spaghetti (8oz)",
        alternative: { name: "spaghetti", amount: 0.5, unit: "box" },
      },
    ],
    [
      "alternative that was ruled out",
      "ruled_out",
      pancakes,
      {
        name: "baking powder",
        amount: 1,
        unit: "tsp",
        quote: "1 tsp baking powder (NOT soda)",
        alternative: { name: "baking soda", amount: 1, unit: "tsp" },
      },
    ],
    [
      "alternative amount lost its unit",
      "unit_matches",
      chili,
      {
        name: "chili powder",
        amount: 1,
        unit: "tbsp",
        quote: "1 tbsp chili powder (2 if you like it hot)",
        alternative: { name: "chili powder", amount: 2, unit: null },
      },
    ],
    [
      "alternative amount misread",
      "amount_in_quote",
      pasta,
      {
        name: "garlic",
        amount: 3,
        unit: "clove",
        quote: "3 cloves garlic or 1 1/2 tsp jarred",
        alternative: { name: "jarred garlic", amount: 15, unit: "tsp" },
      },
    ],
  ])("%s", (_label, rule, source, over) => {
    expect(rules(source, over)).toContain(rule);
  });

  it("asks the person, not the AI, when the recipe is vague", () => {
    const problems = checkIngredient(
      pasta,
      row({ name: "parmesan", amount: null, unit: null, quote: "parmesan?? lots" }),
    );
    expect(problems.map((p) => [p.rule, p.who])).toEqual([["amount_is_vague", "person"]]);
  });
});

describe("found by the eval", () => {
  it("does not blame an ingredient for what the next sentence says", () => {
    const problems = checkIngredient(
      pasta,
      row({ name: "parmesan", amount: null, unit: null, quote: "parmesan?? lots." }),
    );
    expect(problems.map((p) => p.rule)).toEqual(["amount_is_vague"]);
  });
  it("wants the exact amount when part of a container is also given as a weight", () => {
    expect(
      rules(pasta, {
        name: "spaghetti",
        amount: 0.5,
        unit: "box",
        quote: "half a box of spaghetti (8oz)",
      }),
    ).toEqual(["exact_amount_given"]);
    expect(
      rules(pasta, {
        name: "spaghetti",
        amount: 8,
        unit: "oz",
        quote: "half a box of spaghetti (8oz)",
      }),
    ).toEqual([]);
  });
  it("wants the alternative to say how it differs", () => {
    const garlic = {
      name: "garlic",
      amount: 3,
      unit: "clove",
      quote: "3 cloves garlic or 1 1/2 tsp jarred",
    };
    expect(
      rules(pasta, { ...garlic, alternative: { name: "garlic", amount: 1.5, unit: "tsp" } }),
    ).toEqual(["alternative_names_it"]);
    const butter = { name: "butter", amount: 1, unit: "stick", quote: "1 stick butter or 1/2 cup" };
    expect(
      rules("1 stick butter or 1/2 cup", {
        ...butter,
        alternative: { name: "butter", amount: 0.5, unit: "cup" },
      }),
    ).toEqual([]);
  });
  it("notices a counted item that was skipped", () => {
    expect(
      findUnclaimedCounts(pasta, [
        "half a box of spaghetti (8oz)",
        "3 cloves garlic or 1 1/2 tsp jarred",
        "1/4 cup olive oil",
      ]),
    ).toEqual(["1 lemon plus the juice"]);
    expect(
      findUnclaimedCounts(pancakes, [
        "200g flour",
        "300 ml milk",
        "1 tbsp sugar",
        "1 tsp baking powder",
      ]),
    ).toEqual(["2 eggs"]);
  });
  it("does not mistake times, temperatures and yields for ingredients", () => {
    expect(
      findUnclaimedCounts(
        "Bake at 400F for 25 min. Simmer 1 hr. Makes about 12 pancakes. Feeds 8. Serves 6-8.",
        [],
      ),
    ).toEqual([]);
  });
});

describe("servings", () => {
  it("accepts a range", () => {
    expect(checkServings(chili, { min: 6, max: 8, quote: "Serves 6-8" })).toEqual([]);
  });
  it("does not accept a yield as servings", () => {
    const problems = checkServings(pancakes, {
      min: 12,
      max: 12,
      quote: "Makes about 12 pancakes",
    });
    expect(problems.map((p) => p.rule)).toEqual(["servings_are_people"]);
  });
  it("notices servings that were skipped", () => {
    expect(checkServings(chili, null).map((p) => p.rule)).toEqual(["servings_skipped"]);
    expect(checkServings(pancakes, null)).toEqual([]);
  });
});

describe("left out", () => {
  it("accepts text that says so", () => {
    expect(
      checkLeftOut(pasta, {
        name: "heavy cream",
        quote: "the original had heavy cream but i cut it",
      }),
    ).toEqual([]);
    expect(checkLeftOut(pancakes, { name: "baking soda", quote: "NOT soda" })).toEqual([]);
  });
  it("catches a real ingredient hidden there", () => {
    expect(
      checkLeftOut(chili, { name: "onion", quote: "1 onion diced" }).map((p) => p.rule),
    ).toEqual(["left_out_has_reason"]);
  });
});

describe("findMissed", () => {
  it("finds an ingredient nobody listed", () => {
    expect(
      findMissed(
        chili,
        [
          "2 lbs ground beef",
          "1 onion diced",
          "1 (15 oz) can kidney beans drained",
          "1 can crushed tomatoes",
        ],
        [],
      ),
    ).toEqual(["1 tbsp chili powder"]);
  });
  it("ignores times and yields", () => {
    expect(findMissed("Simmer 1 hr. Bake at 400F. Makes 12.", [], [])).toEqual([]);
  });
  it("ignores steps that repeat a listed ingredient", () => {
    expect(findMissed("1 cup milk. Pour in 1 cup milk slowly.", ["1 cup milk"], ["milk"])).toEqual(
      [],
    );
  });
});
