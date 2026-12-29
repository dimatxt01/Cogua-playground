import { describe, expect, it } from "vitest";
import { mentions } from "@/reader/naming";

describe("one and many are the same ingredient", () => {
  it.each([
    ["2 cookies", "cookie"],
    ["4 brownies", "brownie"],
    ["3 soft cheeses", "cheese"],
    ["2 cups blueberries", "blueberry"],
    ["4 tomatoes", "tomato"],
    ["2 peaches", "peach"],
    ["2 glasses wine", "glass"],
    ["2 bay leaves", "bay leaf"],
    ["3 dried chilies", "dried chili"],
  ])("%s mentions %s", (text, name) => {
    expect(mentions(text, name)).toBe(true);
  });
});
