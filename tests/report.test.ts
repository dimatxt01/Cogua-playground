import { expect, it } from "vitest";
import type { ReadResult } from "@/reader/run";
import { averages } from "../evals/report";
import type { Check } from "../evals/score";

const check = (level: Check["level"], pass: boolean): Check => ({
  level,
  item: "x",
  field: "name",
  pass,
  want: "a",
  got: "b",
  flagged: false,
});
const result = { run: { costUsd: 0.001 } } as ReadResult;

it("gives no wording score to a recipe that has no wording to compare", () => {
  const scored = [
    { id: "soup", run: 1, result, checks: [check("must", true), check("wording", true)] },
    { id: "not-a-recipe", run: 1, result, checks: [check("must", true)] },
  ];
  expect(averages(scored)).toEqual({
    soup: { costUsd: 0.001, wording: 1 },
    "not-a-recipe": { costUsd: 0.001, wording: null },
  });
});
