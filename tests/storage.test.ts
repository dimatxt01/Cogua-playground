import { afterEach, describe, expect, it, vi } from "vitest";
import { blankDraft } from "@/intake/draft";
import { loadKey, loadRecipes, MAX_SAVED_RECIPES, saveKey, saveRecipe } from "@/intake/storage";

afterEach(() => vi.unstubAllGlobals());

const draft = (title: string) => ({ ...blankDraft("text"), title });
const memory = () => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
};
const blocked = () => {
  throw new DOMException("blocked", "SecurityError");
};

describe("saving a recipe", () => {
  it("says it was saved, and puts it first in the list", () => {
    vi.stubGlobal("localStorage", memory());
    saveRecipe(draft("Soup"));
    expect(saveRecipe(draft(" Pie "))).toMatchObject({ saved: true, recipe: { title: "Pie" } });
    expect(loadRecipes().map((recipe) => recipe.title)).toEqual(["Pie", "Soup"]);
  });

  it("says so when the browser refuses, instead of claiming it was saved", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: blocked });
    expect(saveRecipe(draft("Soup"))).toMatchObject({ saved: false, recipe: { title: "Soup" } });
  });

  it("keeps the newest ones", () => {
    vi.stubGlobal("localStorage", memory());
    for (let i = 0; i <= MAX_SAVED_RECIPES; i++) saveRecipe(draft(`Recipe ${i}`));
    expect(loadRecipes()).toHaveLength(MAX_SAVED_RECIPES);
    expect(loadRecipes()[0]!.title).toBe(`Recipe ${MAX_SAVED_RECIPES}`);
  });
});

it("still opens the app when the browser blocks storage", () => {
  vi.stubGlobal("sessionStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
  expect(loadKey()).toBeNull();
  expect(() => saveKey("key")).not.toThrow();
});
