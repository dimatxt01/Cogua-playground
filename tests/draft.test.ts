import { describe, expect, it } from "vitest";
import * as d from "@/intake/draft";
import { formatAmount, formatMeasure, parseAmount } from "@/intake/format";
import type { ReadResult } from "@/reader/run";
import saved from "@/samples/saved.json";
import { SAMPLES } from "@/samples/recipes";

const draftOf = (id: keyof typeof saved) => d.fromResult(SAMPLES.find((s) => s.id === id)!.text, saved[id] as unknown as ReadResult);
const asked = (draft: d.Draft) => d.questionsFor(draft).map((q) => ("item" in q ? `${q.kind}: ${q.item.name}` : q.kind));

describe("what the intake asks", () => {
  it("chili: only the chili powder choice, because servings are written down", () => {
    expect(asked(draftOf("1-chili"))).toEqual(["choice: chili powder"]);
  });
  it("pancakes: only servings, because it says how many pancakes but not how many people", () => {
    const draft = draftOf("2-pancakes");
    expect(asked(draft)).toEqual(["servings"]);
    expect(draft.makes).toContain("12 pancakes");
  });
  it("pasta: the flagged item first, then what is missing, then choices", () => {
    expect(asked(draftOf("3-pasta"))).toEqual(["amount: parmesan", "servings", "choice: garlic"]);
  });
});

describe("one tap answers", () => {
  const pasta = draftOf("3-pasta");
  const id = (name: string) => pasta.items.find((item) => item.name === name)!.id;

  it("keeps a vague amount in the writer's own word", () => {
    const next = d.keepAsWritten(pasta, id("parmesan"));
    expect(next.items.find((item) => item.name === "parmesan")).toMatchObject({ amount: null, note: "lots", ask: null });
    expect(asked(next)).not.toContain("amount: parmesan");
  });
  it("swaps in the alternative and can swap back", () => {
    const swapped = d.choose(pasta, id("garlic"), "alternative");
    expect(swapped.items.find((item) => item.id === id("garlic"))).toMatchObject({ name: "jarred garlic", amount: 1.5, unit: "tsp" });
    const back = d.choose(swapped, id("garlic"), "alternative");
    expect(back.items.find((item) => item.id === id("garlic"))).toMatchObject({ name: "garlic", amount: 3, unit: "clove" });
  });
  it("lets the person skip servings", () => {
    expect(asked(d.setServings(pasta, null))).not.toContain("servings");
  });
  it("adds skipped text as an ingredient", () => {
    const draft = { ...pasta, missed: [{ id: "m", quote: "1 tsp vanilla" }] };
    const next = d.addMissed(draft, "m");
    expect(next.items.at(-1)).toMatchObject({ name: "vanilla", amount: 1, unit: "tsp" });
    expect(next.missed).toEqual([]);
  });
  it("is ready to save once everything is answered", () => {
    let draft = d.keepAsWritten(pasta, id("parmesan"));
    draft = d.setServings(draft, { min: 4, max: 4 });
    draft = d.choose(draft, id("garlic"), "original");
    expect(d.questionsFor(draft)).toEqual([]);
  });
});

describe("amounts", () => {
  it.each([[1.5, "1½"], [0.25, "¼"], [200, "200"], [0.333, "⅓"], [2.4, "2.4"]])("shows %d as %s", (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });
  it.each([["1 1/2", 1.5], ["½", 0.5], ["2", 2], ["", null], ["lots", undefined], ["0", undefined]])("reads %j as %s", (text, value) => {
    expect(parseAmount(text)).toBe(value);
  });
  it("uses plurals where people do", () => {
    expect(formatMeasure({ amount: 3, unit: "clove" })).toBe("3 cloves");
    expect(formatMeasure({ amount: 200, unit: "g" })).toBe("200 g");
    expect(formatMeasure({ amount: null, unit: null })).toBe("");
  });
});
