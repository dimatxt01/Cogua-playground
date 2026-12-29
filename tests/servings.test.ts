import { describe, expect, it } from "vitest";
import { checkServings } from "@/reader/check";

const rules = (source: string) => checkServings(source, null).map((problem) => problem.rule);

describe("servings that were left empty", () => {
  it.each([
    "Serves 4",
    "serves four",
    "Serves about 6",
    "Servings: 4",
    "Yield: 4 servings",
    "feeds 6-8",
    "Enough for 10 people",
  ])("%s is noticed", (line) => {
    expect(rules(`2 eggs. ${line}.`)).toEqual(["servings_skipped"]);
  });

  it.each([
    "Makes 12 pancakes",
    "Per serving: 250 calories",
    "1 lemon for serving",
    "Serves a crowd",
    "People love it, use 2 cups",
  ])("%s says nothing about servings", (line) => {
    expect(rules(`2 eggs. ${line}.`)).toEqual([]);
  });
});
