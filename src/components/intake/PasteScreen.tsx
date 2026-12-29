"use client";
import { type RefObject, useEffect, useState } from "react";
import { MAX_RECIPE_LENGTH } from "@/intake/protocol";
import { loadRecipes, type SavedRecipe } from "@/intake/storage";
import { PLANTED_SAMPLE_ID } from "@/samples/planted";
import { SAMPLES } from "@/samples/recipes";
import { BottomBar, Button, Key } from "./ui";

type Props = {
  text: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  hasOwnKey: boolean;
  showPlantedDemo: boolean;
  onText: (text: string) => void;
  onRead: (text: string, planted?: boolean) => void;
  onOpenKey: () => void;
  onOpenSaved: (recipe: SavedRecipe) => void;
};

export function PasteScreen({ text, inputRef, hasOwnKey, showPlantedDemo, onText, onRead, onOpenKey, onOpenSaved }: Props) {
  const [recipes, setRecipes] = useState<SavedRecipe[]>([]);
  const [canPaste, setCanPaste] = useState(false);
  useEffect(() => {
    setRecipes(loadRecipes());
    setCanPaste(typeof navigator.clipboard?.readText === "function");
  }, []);

  const tooLong = text.length > MAX_RECIPE_LENGTH;
  const planted = SAMPLES.find((sample) => sample.id === PLANTED_SAMPLE_ID)!;

  async function paste() {
    const copied = await navigator.clipboard.readText().catch(() => "");
    if (copied.trim()) onText(copied);
    else inputRef.current?.focus();
  }

  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <h1 className="text-4xl leading-none font-bold tracking-tight">Add a recipe</h1>
        <button type="button" onClick={onOpenKey} aria-label={hasOwnKey ? "Using your own key" : "Use your own key"} className="relative -m-2 grid size-11 shrink-0 place-items-center rounded-full text-soft active:bg-cobalt-wash">
          <Key />
          {hasOwnKey && <span className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-enamel bg-herb" />}
        </button>
      </header>
      <p className="mt-3 text-soft">Paste it however it’s written. We’ll sort out the details.</p>

      <div className="rim relative mt-6 focus-within:shadow-[0_0_0_4px_var(--color-cobalt-wash)]">
        <textarea
          ref={inputRef}
          value={text}
          onChange={(event) => onText(event.target.value)}
          aria-label="Recipe text"
          aria-invalid={tooLong}
          rows={7}
          placeholder="Two big handfuls of spinach, a tin of chickpeas, garlic (lots)…"
          className="quoted block w-full resize-none rounded-plate bg-transparent p-5 text-xl leading-snug outline-none placeholder:text-soft/80"
        />
        {text === "" && canPaste && (
          <Button look="secondary" className="absolute right-4 bottom-4" onClick={paste}>Paste</Button>
        )}
      </div>
      {tooLong && <p role="alert" className="mt-3 text-tomato">That’s {(text.length - MAX_RECIPE_LENGTH).toLocaleString("en")} characters too long. Keep the ingredients and trim the story.</p>}

      {text === "" && (
        <section className="mt-7">
          <h2 className="font-semibold">Nothing to paste? Try one of these</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLES.map((sample) => (
              <Button key={sample.id} look="secondary" onClick={() => onText(sample.text)}>{sample.label}</Button>
            ))}
            {showPlantedDemo && (
              <button type="button" onClick={() => onRead(planted.text, true)} className="min-h-12 rounded-control bg-butter px-4 py-2.5 text-left font-semibold">
                Demo: pasta with planted mistakes
              </button>
            )}
          </div>
        </section>
      )}
      {text === "" && recipes.length > 0 && (
        <section className="mt-7 pb-4">
          <h2 className="font-semibold">Saved on this device</h2>
          <ul className="mt-2 divide-y divide-line">
            {recipes.slice(0, 5).map((recipe) => (
              <li key={recipe.id}>
                <button type="button" onClick={() => onOpenSaved(recipe)} className="flex min-h-12 w-full items-center justify-between gap-4 py-2 text-left">
                  <span className="truncate">{recipe.title}</span>
                  <span className="shrink-0 text-soft">{recipe.items.length} ingredients</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <BottomBar>
        <Button className="w-full text-lg" disabled={!text.trim() || tooLong} onClick={() => onRead(text)}>Read recipe</Button>
      </BottomBar>
    </>
  );
}
