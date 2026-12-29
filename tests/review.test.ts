import { describe, expect, it } from "vitest";
import { parseAmount } from "@/intake/format";
import { checkIngredient, checkLeftOut, findMissed } from "@/reader/check";
import { ReadError } from "@/reader/errors";
import { quantitiesIn } from "@/reader/quantities";
import { findQuote } from "@/reader/quote";
import { type Ask, readRecipe } from "@/reader/run";
import type { FirstRead, Ingredient } from "@/reader/schema";

/** Bugs found by an independent review of the first version. Each one passed unnoticed before. */

const row = (
  name: string,
  amount: number | null,
  unit: string | null,
  quote: string,
  over: Partial<Ingredient> = {},
): Ingredient => ({
  name,
  amount,
  unit,
  note: null,
  alternative: null,
  quote,
  ...over,
});
const rules = (source: string, item: Ingredient) =>
  checkIngredient(source, item).map((p) => p.rule);

describe("a quote cannot cut a number or word in half", () => {
  it.each([
    ["1 1/2 cups sugar", "1/2 cups sugar"],
    ["1/2 cups sugar", "2 cups sugar"],
    ["1½ cups sugar", "½ cups sugar"],
    ["1.5 cups sugar", "5 cups sugar"],
    ["12 eggs", "2 eggs"],
    ["2-3 tbsp honey", "3 tbsp honey"],
    ["2 cups buttermilk", "2 cups butter"],
  ])("in %j, %j is not a real quote", (source, quote) =>
    expect(findQuote(source, quote)).toBeNull(),
  );

  it("still finds a whole quote that comes later", () => {
    expect(findQuote("12 eggs, then 2 eggs", "2 eggs")).toEqual({ start: 14, end: 20 });
    expect(findQuote("- 2 eggs\n- 200g flour", "200g flour")).not.toBeNull();
  });
});

describe("saying no to something", () => {
  it.each([
    [
      "8 oz no boil lasagna noodles",
      row("lasagna noodles", 8, "oz", "8 oz no boil lasagna noodles"),
    ],
    ["1 cup no fat milk", row("milk", 1, "cup", "1 cup no fat milk")],
    ["1 cup sugar, not brown sugar", row("sugar", 1, "cup", "1 cup sugar, not brown sugar")],
    ["2 eggs, no eggplant", row("eggs", 2, null, "2 eggs, no eggplant")],
    ["1 lb steak, cut it thin", row("steak", 1, "lb", "1 lb steak, cut it thin")],
    [
      "3 cloves garlic, do not burn garlic",
      row("garlic", 3, "clove", "3 cloves garlic, do not burn garlic"),
    ],
  ])("%j keeps the real ingredient", (source, item) => expect(rules(source, item)).toEqual([]));

  it("does not let a real ingredient with an amount hide in left out", () => {
    const source = "8 oz no boil lasagna noodles";
    expect(
      checkLeftOut(source, { name: "lasagna noodles", quote: source }).map((p) => p.rule),
    ).toEqual(["left_out_has_reason"]);
  });
  it("still accepts the real thing", () => {
    expect(
      checkLeftOut("no onion or garlic", { name: "garlic", quote: "no onion or garlic" }),
    ).toEqual([]);
    expect(
      checkLeftOut("1 cup cream but I left it out", {
        name: "cream",
        quote: "1 cup cream but I left it out",
      }),
    ).toEqual([]);
    expect(rules("cake, without nuts", row("nuts", null, null, "without nuts"))).toEqual([
      "ruled_out",
    ]);
  });
});

describe("ways people write numbers", () => {
  it.each([
    ["1-1/2 cups", 1.5],
    ["1 and 1/2 cups", 1.5],
    ["one and a half cups", 1.5],
    ["1 and a half cups", 1.5],
    [".5 cup", 0.5],
    ["1⁄2 cup", 0.5],
    ["1,000 g", 1000],
    ["1 ½ cups", 1.5],
    ["1,5 kg", 1.5],
  ])("%s is %d", (text, value) => expect(quantitiesIn(text).map((q) => q.value)).toEqual([value]));

  it.each([
    [".5", 0.5],
    ["1-1/2", 1.5],
    ["1,000", 1000],
    ["2 or 3", undefined],
    ["about 2", undefined],
    ["2x", undefined],
  ])("typing %j gives %s", (text, value) => expect(parseAmount(text)).toBe(value));
});

describe("names, units and repeats", () => {
  it("needs the whole name, not one shared word", () => {
    expect(
      rules("1 tsp baking powder", row("baking soda", 1, "tsp", "1 tsp baking powder")),
    ).toContain("quote_names_it");
    expect(rules("1 cup white sugar", row("brown sugar", 1, "cup", "1 cup white sugar"))).toContain(
      "quote_names_it",
    );
  });
  it("does not lend the can's size to the count", () => {
    const quote = "1 (15 oz) can kidney beans";
    expect(rules(quote, row("kidney beans", 1, "oz", quote))).toEqual(["unit_matches"]);
    expect(rules(quote, row("kidney beans", 1, "can", quote))).toEqual([]);
  });
  it("notices skipped brown sugar when plain sugar is listed", () => {
    expect(findMissed("1 cup sugar, 1/2 cup brown sugar", ["1 cup sugar"], ["sugar"])).toEqual([
      "1/2 cup brown sugar",
    ]);
    expect(findMissed("1 cup sugar, 1 cup brown sugar", ["1 cup sugar"], ["sugar"])).toEqual([
      "1 cup brown sugar",
    ]);
  });
});

describe("retries", () => {
  const first = (ingredients: Ingredient[]): FirstRead => ({
    isRecipe: true,
    title: "T",
    servings: null,
    makes: null,
    ingredients,
    leftOut: [],
  });
  const fix = (problem: number, ...ingredients: Ingredient[]) => ({
    problem,
    ingredients,
    leftOut: [],
    servings: null,
  });
  const script = (...answers: unknown[]) => {
    const sent: string[] = [];
    const ask: Ask = async ({ message }) => {
      const answer = answers[sent.length];
      sent.push(message);
      if (answer instanceof Error) throw answer;
      return {
        data: answer,
        usage: { inputTokens: 1000, outputTokens: 1000 },
        stopReason: "end_turn",
        ms: 1,
      };
    };
    return { ask, sent };
  };
  const read = (source: string, ask: Ask) => readRecipe(source, { ask, model: "claude-haiku-5-5" });
  const bread = row("bread", 2, "slice", "2 slices bread");

  it("asks once about one skipped item, and lists it once", async () => {
    const beans = row("kidney beans", 1, "can", "1 (15 oz) can kidney beans");
    const ai = script(first([bread]), { fixes: [fix(1, beans), fix(2, beans)] });
    const result = await read("2 slices bread, 1 (15 oz) can kidney beans", ai.ask);
    expect(ai.sent[1]).not.toContain("Problem 2");
    expect(result.ingredients.map((i) => i.name)).toEqual(["bread", "kidney beans"]);
  });
  it("ignores a fix that is about a different ingredient", async () => {
    const wrong = { fixes: [fix(1, bread)] };
    const result = await read(
      "2 slices bread, 1 tbsp butter",
      script(first([bread, row("butter", 1, "knob", "1 tbsp butter")]), wrong, wrong).ask,
    );
    expect(result.ingredients.map((i) => [i.name, i.state])).toEqual([
      ["bread", "ok"],
      ["butter", "needs_look"],
    ]);
  });
  it("keeps a good read when a retry fails", async () => {
    const result = await read(
      "2 slices bread, 1 tbsp butter",
      script(first([bread, row("butter", 1, "knob", "1 tbsp butter")]), new ReadError("down")).ask,
    );
    expect(result.ingredients.map((i) => i.state)).toEqual(["ok", "needs_look"]);
    expect(result.run.costUsd).toBeCloseTo(0.0006, 8);
  });
  it("reports what was spent even when no answer was usable", async () => {
    const error = await read("2 slices bread", script(null, null, null).ask).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({ code: "unreadable" });
    expect((error as ReadError).attempts).toHaveLength(3);
  });
  it("keeps the retry small however hostile the text is", async () => {
    const ai = script(
      first([row("flour", 2, "cup", "2 cups flour")]),
      { fixes: [] },
      { fixes: [] },
    );
    await read(`2 cups flour. ${"2 ham ".repeat(990)}`, ai.ask);
    await read(
      `2 cups flour. ${Array.from({ length: 700 }, (_, i) => `${i + 3} ham`).join(" ")}`.slice(
        0,
        6000,
      ),
      script(first([row("flour", 2, "cup", "2 cups flour")]), { fixes: [] }, { fixes: [] }).ask,
    ).then((r) => expect(JSON.stringify(r).length).toBeLessThan(300_000));
    expect(Math.max(...ai.sent.map((m) => m.length))).toBeLessThan(12_000);
  });
});
