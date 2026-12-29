import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { checkIngredient } from "@/reader/check";
import { PLANTED_ANSWER, PLANTED_SAMPLE_ID } from "@/samples/planted";
import { SAMPLES } from "@/samples/recipes";

it.each(SAMPLES)("the $id sample is the recipe the eval scores", ({ id, text }) => {
  expect(text).toBe(readFileSync(`evals/recipes/${id}.txt`, "utf8").trim());
});

it("the checker catches every planted mistake", () => {
  const source = SAMPLES.find((sample) => sample.id === PLANTED_SAMPLE_ID)!.text;
  const caught = PLANTED_ANSWER.ingredients.map((item) => [
    item.name,
    checkIngredient(source, item).map((p) => p.rule),
  ]);
  expect(Object.fromEntries(caught)).toEqual({
    spaghetti: ["unit_matches"],
    garlic: ["amount_in_quote"],
    "olive oil": ["quote_in_recipe"],
    parmesan: ["amount_is_vague"],
    "heavy cream": ["ruled_out"],
  });
});
