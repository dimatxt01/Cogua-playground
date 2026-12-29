import type { Draft, Item, ServingRange } from "./draft";

export type SavedRecipe = {
  id: string;
  title: string;
  servings: ServingRange | null;
  makes: string | null;
  items: Pick<Item, "id" | "name" | "amount" | "unit" | "note">[];
};

const RECIPES = "recipes";
const KEY = "anthropic-key";

export function loadRecipes(): SavedRecipe[] {
  try {
    return JSON.parse(localStorage.getItem(RECIPES) ?? "[]") as SavedRecipe[];
  } catch {
    return [];
  }
}

export function saveRecipe(draft: Draft): SavedRecipe {
  const { title, servings, makes, items } = draft;
  const recipe: SavedRecipe = {
    id: crypto.randomUUID(),
    title: title.trim(),
    servings,
    makes,
    items: items.map(({ id, name, amount, unit, note }) => ({ id, name, amount, unit, note })),
  };
  try {
    localStorage.setItem(RECIPES, JSON.stringify([recipe, ...loadRecipes()].slice(0, 20)));
  } catch {
    // Storage can be full or blocked. They can still copy the recipe from the screen.
  }
  return recipe;
}

/** The key stays in this tab. Our server uses it for the read and never stores or logs it. */
export const loadKey = () => sessionStorage.getItem(KEY);
export const saveKey = (key: string) =>
  key ? sessionStorage.setItem(KEY, key) : sessionStorage.removeItem(KEY);
