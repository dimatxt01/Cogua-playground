import { expect, it } from "vitest";
import { quantitiesIn } from "@/reader/quantities";

it.each([
  ["half a dozen eggs", 6],
  ["half dozen eggs", 6],
  ["a half dozen eggs", 6],
  ["a dozen eggs", 12],
  ["half a cup milk", 0.5],
])("%s is %d", (text, value) => {
  expect(quantitiesIn(text).map((quantity) => quantity.value)).toEqual([value]);
});
