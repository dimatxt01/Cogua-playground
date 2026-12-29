import { z } from "zod";

/** What the AI returns. The checker in check.ts decides whether to believe it. */

const quantity = {
  name: z.string(),
  amount: z.number().nullable(),
  unit: z.string().nullable(),
};

export const IngredientSchema = z.object({
  ...quantity,
  note: z.string().nullable(),
  alternative: z.object(quantity).nullable(),
  quote: z.string(),
});

export const LeftOutSchema = z.object({ name: z.string(), quote: z.string() });

export const ServingsSchema = z.object({ min: z.number(), max: z.number(), quote: z.string() });

export const FirstReadSchema = z.object({
  isRecipe: z.boolean(),
  title: z.string().nullable(),
  servings: ServingsSchema.nullable(),
  makes: z.string().nullable(),
  ingredients: z.array(IngredientSchema),
  leftOut: z.array(LeftOutSchema),
});

export const RetrySchema = z.object({
  fixes: z.array(
    z.object({
      problem: z.number(),
      ingredients: z.array(IngredientSchema),
      leftOut: z.array(LeftOutSchema),
      servings: ServingsSchema.nullable(),
    }),
  ),
});

export type Ingredient = z.infer<typeof IngredientSchema>;
export type LeftOut = z.infer<typeof LeftOutSchema>;
export type Servings = z.infer<typeof ServingsSchema>;
export type FirstRead = z.infer<typeof FirstReadSchema>;
export type Retry = z.infer<typeof RetrySchema>;
