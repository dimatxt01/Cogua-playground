import { describe, expect, it } from "vitest";
import { quantitiesIn } from "@/reader/quantities";

describe("quantitiesIn", () => {
  it.each([
    ["2 lbs ground beef", [[2, "lb"]]],
    ["200g flour", [[200, "g"]]],
    ["1 1/2 tsp jarred", [[1.5, "tsp"]]],
    ["1½ cups cornmeal", [[1.5, "cup"]]],
    ["¾ cup flour", [[0.75, "cup"]]],
    ["1/4 cup olive oil", [[0.25, "cup"]]],
    ["2 eggs", [[2, null]]],
    [
      "1 (15 oz) can kidney beans",
      [
        [1, null],
        [15, "oz"],
      ],
    ],
    [
      "half a box of spaghetti (8oz)",
      [
        [0.5, "box"],
        [8, "oz"],
      ],
    ],
    [
      "2-3 tbsp honey",
      [
        [2, "tbsp"],
        [3, "tbsp"],
      ],
    ],
    ["pinch of salt", [[1, "pinch"]]],
    ["a pinch of salt", [[1, "pinch"]]],
    ["salt to taste", []],
    ["parmesan?? lots", []],
  ] as const)("reads %j", (text, expected) => {
    expect(quantitiesIn(text).map((q) => [q.value, q.unit])).toEqual(expected);
  });
});
