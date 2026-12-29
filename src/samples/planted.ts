import type { FirstRead } from "@/reader/schema";
import { SAMPLES } from "./recipes";

/**
 * A wrong first answer for the pasta, written by hand so the demo can show the checker at work.
 * Everything after it is real: the checks, the errors sent back and the AI's retry.
 *
 * What's wrong: spaghetti is "8 box", the jarred garlic is 15 tsp, the olive oil quote is reworded,
 * the cream that was cut is listed, and the lemon is missing.
 */
export const PLANTED_SAMPLE_ID = "3-pasta";
export const PLANTED_SAMPLE = SAMPLES.find((sample) => sample.id === PLANTED_SAMPLE_ID)!;
export const PLANTED_ANSWER: FirstRead = {
  isRecipe: true,
  title: "Lemon garlic pasta",
  servings: null,
  makes: null,
  ingredients: [
    {
      name: "spaghetti",
      amount: 8,
      unit: "box",
      note: null,
      alternative: null,
      quote: "half a box of spaghetti (8oz)",
    },
    {
      name: "garlic",
      amount: 3,
      unit: "clove",
      note: null,
      quote: "3 cloves garlic or 1 1/2 tsp jarred",
      alternative: { name: "jarred garlic", amount: 15, unit: "tsp" },
    },
    {
      name: "olive oil",
      amount: 0.25,
      unit: "cup",
      note: null,
      alternative: null,
      quote: "1/4 cup extra virgin olive oil",
    },
    {
      name: "parmesan",
      amount: null,
      unit: null,
      note: "lots",
      alternative: null,
      quote: "parmesan?? lots",
    },
    {
      name: "heavy cream",
      amount: null,
      unit: null,
      note: null,
      alternative: null,
      quote: "heavy cream",
    },
  ],
  leftOut: [],
};
