import { expect, it } from "vitest";
import { type Ask, readRecipe } from "@/reader/run";
import { keepOneMistake, PLANTED_ANSWER, PLANTED_SAMPLE } from "@/samples/planted";
import saved from "@/samples/saved.json";

it("the demo fixes most mistakes, and gives up on the spaghetti after two retries", async () => {
  const right = saved["3-pasta"].ingredients;
  const rowFor = (name: string) => right.filter((row) => name.includes(row.name));
  // An AI that gets everything right. The demo spoils only the spaghetti.
  const ask: Ask = async ({ message }) => {
    const names = [...message.matchAll(/^Problem (\d+)\n(?:Your answer: \{"name":"([^"]+)")?/gm)];
    const fixes = names.map(([, problem, name]) => ({
      problem: Number(problem),
      ingredients: rowFor(name ?? "lemon"),
      leftOut: [],
      servings: null,
    }));
    const usage = { inputTokens: 1000, outputTokens: 1000 };
    return { data: { fixes }, usage, stopReason: "end_turn", ms: 1 };
  };
  const { ingredients, run } = await readRecipe(PLANTED_SAMPLE.text, {
    ask: keepOneMistake(ask),
    model: "claude-haiku-5-5",
    plantedAnswer: PLANTED_ANSWER,
  });
  expect(run.attempts).toHaveLength(3);
  expect(run.costUsd).toBeCloseTo(0.0012, 8);
  expect(run.needsLook).toEqual(["spaghetti", "parmesan"]);
  expect(ingredients.find((row) => row.name === "spaghetti")).toMatchObject({ unit: "box" });
});
