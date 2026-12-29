import { knownModels } from "./cost";

const FALLBACK = "claude-haiku-5-5";

/** RECIPE_MODEL, or Haiku when it is not set or has no price in cost.ts. */
export function modelFromEnv(): string {
  const model = process.env.RECIPE_MODEL?.trim();
  if (!model) return FALLBACK;
  if (knownModels.includes(model)) return model;
  console.warn(`RECIPE_MODEL "${model}" has no price in src/reader/cost.ts. Using ${FALLBACK}.`);
  return FALLBACK;
}
