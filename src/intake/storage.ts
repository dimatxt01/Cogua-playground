import { type Draft, type Item, newId, type ServingRange } from "./draft";

export type SavedRecipe = {
  id: string;
  title: string;
  servings: ServingRange | null;
  makes: string | null;
  items: Pick<Item, "id" | "name" | "amount" | "unit" | "note">[];
};

const RECIPES = "recipes";
const API_KEY = "anthropic-key";
/** The oldest one goes when there are more. */
export const MAX_SAVED_RECIPES = 20;

export function loadRecipes(): SavedRecipe[] {
  try {
    return JSON.parse(localStorage.getItem(RECIPES) ?? "[]") as SavedRecipe[];
  } catch {
    return [];
  }
}

/** saved is false when the browser's storage is full or blocked. */
export function saveRecipe(draft: Draft): { recipe: SavedRecipe; saved: boolean } {
  const { title, servings, makes, items } = draft;
  const recipe: SavedRecipe = {
    id: newId(),
    title: title.trim(),
    servings,
    makes,
    items: items.map(({ id, name, amount, unit, note }) => ({ id, name, amount, unit, note })),
  };
  try {
    const recipes = [recipe, ...loadRecipes()].slice(0, MAX_SAVED_RECIPES);
    localStorage.setItem(RECIPES, JSON.stringify(recipes));
    return { recipe, saved: true };
  } catch {
    return { recipe, saved: false };
  }
}

/** The key stays in this tab. Our server uses it for the read and never stores or logs it. */
export function loadKey(): string | null {
  try {
    return sessionStorage.getItem(API_KEY);
  } catch {
    return null;
  }
}

export function saveKey(key: string): void {
  try {
    if (key) sessionStorage.setItem(API_KEY, key);
    else sessionStorage.removeItem(API_KEY);
  } catch {
    // Storage is blocked. The key still works until the page is reloaded.
  }
}
