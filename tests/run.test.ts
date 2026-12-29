import { afterEach, describe, expect, it, vi } from "vitest";
import { ReadError } from "@/reader/errors";
import type { Ask } from "@/reader/run";
import { MAX_RETRIES, readRecipe } from "@/reader/run";
import type { FirstRead, Ingredient, Retry } from "@/reader/schema";

const SOURCE = "Toast. 2 slices bread, 1 tbsp butter, jam?? loads. Serves 1.";
const bread: Ingredient = {
  name: "bread",
  amount: 2,
  unit: "slice",
  note: null,
  alternative: null,
  quote: "2 slices bread",
};
const butter: Ingredient = {
  name: "butter",
  amount: 1,
  unit: "tbsp",
  note: null,
  alternative: null,
  quote: "1 tbsp butter",
};
const jam: Ingredient = {
  name: "jam",
  amount: null,
  unit: null,
  note: "loads",
  alternative: null,
  quote: "jam?? loads",
};
const first = (over: Partial<FirstRead> = {}): FirstRead => ({
  isRecipe: true,
  title: "Toast",
  servings: { min: 1, max: 1, quote: "Serves 1" },
  makes: null,
  ingredients: [bread, butter, jam],
  leftOut: [],
  ...over,
});
const fix = (problem: number, ingredients: Ingredient[]): Retry["fixes"][number] => ({
  problem,
  ingredients,
  leftOut: [],
  servings: null,
});

/** A stand-in for the AI: hands back scripted answers and records what it was sent. */
function script(...answers: unknown[]) {
  const sent: string[] = [];
  const ask: Ask = async ({ message }) => {
    sent.push(message);
    if (sent.length > answers.length) throw new Error("asked too many times");
    return {
      data: answers[sent.length - 1],
      usage: { inputTokens: 1000, outputTokens: 1000 },
      stopReason: "end_turn",
      ms: 1,
    };
  };
  return { ask, sent };
}
const read = (ask: Ask) => readRecipe(SOURCE, { ask, model: "claude-haiku-5-5" });

describe("readRecipe", () => {
  it("stops after one call when nothing is wrong, and flags the vague item without a retry", async () => {
    const ai = script(first());
    const result = await read(ai.ask);
    expect(ai.sent).toHaveLength(1);
    expect(result.ingredients.map((i) => [i.name, i.state])).toEqual([
      ["bread", "ok"],
      ["butter", "ok"],
      ["jam", "needs_look"],
    ]);
  });

  it("sends only the failed item back, with the error, and keeps the fix", async () => {
    const ai = script(first({ ingredients: [bread, { ...butter, unit: "knob" }, jam] }), {
      fixes: [fix(1, [butter])],
    });
    const result = await read(ai.ask);
    expect(ai.sent[1]).toContain("knob");
    expect(ai.sent[1]).not.toContain('"bread"');
    expect(result.ingredients[1]).toMatchObject({ unit: "tbsp", state: "ok" });
    expect(result.run.attempts).toHaveLength(2);
    expect(result.run.attempts[0]!.failed.map((f) => f.rule)).toContain("unit_is_real");
  });

  it("gives up after the retry limit and puts the item on the needs-a-look list", async () => {
    const bad = { ...butter, unit: "knob" };
    const ai = script(
      first({ ingredients: [bread, bad, jam] }),
      ...Array.from({ length: MAX_RETRIES }, () => ({ fixes: [fix(1, [bad])] })),
    );
    const result = await read(ai.ask);
    expect(ai.sent).toHaveLength(1 + MAX_RETRIES);
    expect(result.ingredients[1]).toMatchObject({ name: "butter", state: "needs_look" });
  });

  it("does not let the AI delete an ingredient to make an error go away", async () => {
    const bad = { ...butter, unit: "knob" };
    const gone = { fixes: [fix(1, [])] };
    const result = await read(script(first({ ingredients: [bread, bad, jam] }), gone, gone).ask);
    expect(result.ingredients.map((i) => i.name)).toContain("butter");
  });

  it("does let it remove something that was never in the recipe", async () => {
    const invented = { ...butter, name: "honey", quote: "1 tbsp honey" };
    const result = await read(
      script(first({ ingredients: [bread, butter, jam, invented] }), { fixes: [fix(1, [])] }).ask,
    );
    expect(result.ingredients.map((i) => i.name)).toEqual(["bread", "butter", "jam"]);
  });

  it("asks about text that was skipped", async () => {
    const ai = script(first({ ingredients: [bread, jam] }), { fixes: [fix(1, [butter])] });
    const result = await read(ai.ask);
    expect(ai.sent[1]).toContain("1 tbsp butter");
    expect(result.ingredients.map((i) => i.name)).toContain("butter");
    expect(result.missed).toEqual([]);
  });

  it("lets the AI rule out a stray number once it has looked again", async () => {
    const source = `${SOURCE} Cut into 2 triangles.`;
    const ai = script(first(), { fixes: [fix(1, [])] });
    const result = await readRecipe(source, { ask: ai.ask, model: "claude-haiku-5-5" });
    expect(ai.sent[1]).toContain("2 triangles");
    expect(ai.sent).toHaveLength(2);
    expect(result.missed).toEqual([]);
  });

  it("adds up the cost of every call, retries included", async () => {
    const ai = script(first({ ingredients: [bread, { ...butter, unit: "knob" }, jam] }), {
      fixes: [fix(1, [butter])],
    });
    const result = await read(ai.ask);
    // Haiku 5.5: 1,000 in at $0.10/M plus 1,000 out at $0.50/M, twice
    expect(result.run.costUsd).toBeCloseTo(2 * 0.0006, 8);
  });

  it("treats a cut-off answer as a failed try", async () => {
    const good = script(first());
    let calls = 0;
    const ask: Ask = async (request) => {
      calls += 1;
      if (calls === 1)
        return {
          data: null,
          usage: { inputTokens: 10, outputTokens: 10 },
          stopReason: "max_tokens",
          ms: 1,
        };
      return good.ask(request);
    };
    const result = await read(ask);
    expect(result.run.attempts).toHaveLength(2);
    expect(result.status).toBe("ok");
  });

  it("says so when the text is not a recipe", async () => {
    const ai = script(first({ isRecipe: false, title: null, servings: null, ingredients: [] }));
    expect((await read(ai.ask)).status).toBe("not_a_recipe");
    expect(ai.sent).toHaveLength(1);
  });
});

describe("limits and logging", () => {
  afterEach(() => vi.useRealTimers());
  const badButter = first({ ingredients: [bread, { ...butter, unit: "knob" }, jam] });

  it("does not start another call when there is no time left to finish it", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    const ai = script(null, null, null);
    const slow: Ask = (request) => {
      vi.advanceTimersByTime(40_000);
      return ai.ask(request);
    };
    await expect(read(slow)).rejects.toMatchObject({ code: "unreadable" });
    expect(ai.sent).toHaveLength(1);
  });

  it("lets only the first call be sent again, so the later ones fit in the time limit", async () => {
    const ai = script(null, badButter, { fixes: [fix(1, [butter])] });
    const mayResend: boolean[] = [];
    await read((request) => {
      mayResend.push(request.mayResend);
      return ai.ask(request);
    });
    expect(mayResend).toEqual([true, false, false]);
  });

  it("keeps what was spent when the person cancels during a retry", async () => {
    const ai = script(badButter);
    const cancelled: Ask = (request) => {
      if (ai.sent.length === 1) throw new Error("Request was aborted.");
      return ai.ask(request);
    };
    const error = await read(cancelled).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "down", message: "Request was aborted." });
    expect((error as ReadError).attempts.map((attempt) => attempt.costUsd)).toEqual([0.0006]);
  });

  it("tells a retry nobody answered apart from an answer we could not use", async () => {
    const ai = script(badButter);
    const busy: Ask = (request) => {
      if (ai.sent.length === 1) throw new ReadError("busy");
      return ai.ask(request);
    };
    const result = await read(busy);
    expect(result.run.attempts[1]!.failed.map((f) => f.rule)).toEqual([
      "no_answer",
      "unit_is_real",
      "amount_is_vague",
    ]);
  });

  it("writes units one way, so nobody sees 1 cups", async () => {
    const alternative = { name: "margarine", amount: 2, unit: "tablespoons" };
    const quote = "1 tablespoon butter or 2 tablespoons margarine";
    const spelledOut = { ...butter, unit: "tablespoons", alternative, quote };
    const ai = script(first({ servings: null, ingredients: [spelledOut] }));
    const result = await readRecipe(quote, { ask: ai.ask, model: "claude-haiku-5-5" });
    expect(result.ingredients[0]).toMatchObject({
      state: "ok",
      unit: "tbsp",
      alternative: { unit: "tbsp" },
    });
  });
});
