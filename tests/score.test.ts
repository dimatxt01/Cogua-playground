import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ReadResult } from "@/reader/run";
import saved from "@/samples/saved.json";
import { type Expected, score } from "../evals/score";

const expected = JSON.parse(readFileSync("evals/expected/1-chili.json", "utf8")) as Expected;
const good = saved["1-chili"] as unknown as ReadResult;
const failed = (result: ReadResult) =>
  score(expected, result)
    .filter((check) => check.level === "must" && !check.pass)
    .map(({ item, field, flagged }) => ({ item, field, flagged }));
const [beef, ...rest] = good.ingredients;

describe("the eval notices", () => {
  it("nothing wrong with a good read", () => {
    expect(failed(good)).toEqual([]);
  });
  it("a missing ingredient", () => {
    expect(failed({ ...good, ingredients: rest })).toEqual([
      { item: "ground beef", field: "listed", flagged: false },
    ]);
  });
  it("an invented ingredient", () => {
    const honey = { ...beef!, name: "honey" };
    expect(failed({ ...good, ingredients: [...good.ingredients, honey] })).toEqual([
      { item: "honey", field: "invented", flagged: false },
    ]);
  });
  it("a wrong amount, and whether it was flagged", () => {
    const wrong = { ...beef!, amount: 3 };
    expect(failed({ ...good, ingredients: [wrong, ...rest] })).toEqual([
      { item: "ground beef", field: "amount", flagged: false },
    ]);
  });
});
