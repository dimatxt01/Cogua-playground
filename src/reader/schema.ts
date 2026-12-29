import { z } from "zod";

/** The shape of the AI's answers. check.ts checks what is in them. */

const MeasureSchema = z.object({
  name: z.string(),
  amount: z.number().nullable(),
  unit: z.string().nullable(),
});

const IngredientSchema = z.object({
  ...MeasureSchema.shape,
  note: z.string().nullable(),
  alternative: MeasureSchema.nullable(),
  quote: z.string(),
});

const LeftOutSchema = z.object({ name: z.string(), quote: z.string() });

const ServingsSchema = z.object({ min: z.number(), max: z.number(), quote: z.string() });

export const FirstReadSchema = z.object({
  isRecipe: z.boolean(),
  title: z.string().nullable(),
  servings: ServingsSchema.nullable(),
  makes: z.string().nullable(),
  ingredients: z.array(IngredientSchema),
  leftOut: z.array(LeftOutSchema),
});

const FixSchema = z.object({
  problem: z.number(),
  ingredients: z.array(IngredientSchema),
  leftOut: z.array(LeftOutSchema),
  servings: ServingsSchema.nullable(),
});

export const RetrySchema = z.object({ fixes: z.array(FixSchema) });

export type Measure = z.infer<typeof MeasureSchema>;
export type Ingredient = z.infer<typeof IngredientSchema>;
export type LeftOut = z.infer<typeof LeftOutSchema>;
export type Servings = z.infer<typeof ServingsSchema>;
export type FirstRead = z.infer<typeof FirstReadSchema>;
export type Fix = z.infer<typeof FixSchema>;
export type Retry = z.infer<typeof RetrySchema>;
