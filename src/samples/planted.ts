import type { FirstRead } from "@/reader/schema";

/**
 * A wrong first answer for the pasta recipe, written by hand to show the checker working on demand.
 * Only the first answer is fake: the checks, the errors sent back and the AI's retry are all real.
 *
 * Mistakes: spaghetti "8 box", garlic alternative misread as 15, olive oil quote reworded,
 * the cream that was cut is listed, and the lemon is skipped.
 */
export const PLANTED_SAMPLE_ID = "3-pasta";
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
