"use client";
import { useEffect, useState } from "react";
import { loadRecipes, type SavedRecipe } from "@/intake/storage";
import { PLANTED_SAMPLE_ID } from "@/samples/planted";
import { SAMPLES } from "@/samples/recipes";
import { Button, Chevron, Key, Sheet } from "./ui";

type Props = {
  hasText: boolean;
  hasOwnKey: boolean;
  showPlantedDemo: boolean;
  onPaste: () => void;
  onContinue: () => void;
  onSample: (text: string) => void;
  onPlanted: (text: string) => void;
  onOpenKey: () => void;
  onOpenSaved: (recipe: SavedRecipe) => void;
};

/** "Lemon garlic pasta" is just "pasta" here, so all three samples fit on one line. */
const shortName = (label: string) => label.split(" ").at(-1)!.toLowerCase();

export function AddScreen({
  hasText,
  hasOwnKey,
  showPlantedDemo,
  onPaste,
  onContinue,
  onSample,
  onPlanted,
  onOpenKey,
  onOpenSaved,
}: Props) {
  const [recipes, setRecipes] = useState<SavedRecipe[]>([]);
  const [showSaved, setShowSaved] = useState(false);
  useEffect(() => setRecipes(loadRecipes()), []);

  const planted = SAMPLES.find((sample) => sample.id === PLANTED_SAMPLE_ID)!;
  return (
    <>
      <div className="flex min-h-11 items-center justify-between pt-3">
        {recipes.length > 0 ? (
          <Button look="link" onClick={() => setShowSaved(true)}>
            Saved recipes
          </Button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onOpenKey}
          aria-label={hasOwnKey ? "Using your own key" : "Use your own key"}
          className="relative -mr-3 grid size-11 place-items-center rounded-full text-soft hover:text-cream active:text-cream"
        >
          <Key />
          {hasOwnKey && <span className="absolute top-2 right-2 size-2 rounded-full bg-lemon" />}
        </button>
      </div>
      <h1 className="headline mt-1 text-[clamp(2.875rem,14.8vw,3.625rem)] leading-[1.07] whitespace-nowrap">
        Add a recipe
      </h1>
      <p className="mt-2 max-w-76 text-pretty text-soft">
        Paste it however it’s written. We’ll read it and type it up.
      </p>

      <div className="mt-auto grid gap-2 pt-64 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {showPlantedDemo && (
          <Button look="outline" className="bg-night/70" onClick={() => onPlanted(planted.text)}>
            Demo: pasta with planted mistakes
          </Button>
        )}
        {hasText ? (
          <Button onClick={onContinue}>Continue your recipe</Button>
        ) : (
          <Button onClick={onPaste}>Paste a recipe</Button>
        )}
        <p className="flex min-h-13 flex-wrap items-center justify-center gap-x-4">
          Or try
          {SAMPLES.map((sample) => (
            <Button
              key={sample.id}
              look="link"
              aria-label={sample.label}
              onClick={() => onSample(sample.text)}
            >
              {shortName(sample.label)}
            </Button>
          ))}
        </p>
      </div>

      <Sheet open={showSaved} onClose={() => setShowSaved(false)} title="Saved recipes">
        <ul>
          {recipes.map((recipe) => (
            <li key={recipe.id} className="border-t border-line">
              <button
                type="button"
                onClick={() => onOpenSaved(recipe)}
                className="flex min-h-15 w-full items-center gap-4 py-2 text-left"
              >
                <span className="min-w-0 grow">
                  <span className="block truncate font-medium">{recipe.title}</span>
                  <span className="block text-base leading-tight text-faint">
                    {recipe.items.length} {recipe.items.length === 1 ? "ingredient" : "ingredients"}
                  </span>
                </span>
                <Chevron className="size-5 shrink-0 -rotate-90 text-soft" />
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
