"use client";
import { useState } from "react";
import { capitalise, formatMeasure, formatServings } from "@/intake/format";
import type { SavedRecipe } from "@/intake/storage";
import { BottomBar, Button, Check } from "./ui";

const yieldLine = ({ servings, makes }: SavedRecipe) => (servings ? `Serves ${formatServings(servings)}` : makes ? capitalise(makes.replace(/^(?!makes)/i, "Makes ")) : null);

function asText(recipe: SavedRecipe): string {
  const lines = recipe.items.map((item) => `- ${[formatMeasure(item), item.name].filter(Boolean).join(" ")}${item.note ? `, ${item.note}` : ""}`);
  return [recipe.title, yieldLine(recipe), "", ...lines].filter((line) => line !== null).join("\n");
}

export function SavedScreen({ recipe, justSaved, onAnother }: { recipe: SavedRecipe; justSaved: boolean; onAnother: () => void }) {
  const [copied, setCopied] = useState(false);
  const line = yieldLine(recipe);
  return (
    <>
      {justSaved && (
        <p role="status" className="mb-4 flex items-center gap-2 font-semibold text-herb"><Check />Saved on this device</p>
      )}
      <article className="rim p-5">
        <h1 className="text-3xl leading-[1.05] font-bold tracking-tight text-balance">{recipe.title}</h1>
        {line && <p className="mt-2 text-soft">{line}</p>}
        <ul className="mt-5">
          {recipe.items.map((item) => (
            <li key={item.id} className="grid grid-cols-[5.5rem_1fr] gap-3 border-t border-line py-2.5">
              <span className="font-bold tabular-nums">{formatMeasure(item) || <span className="quoted font-normal text-soft">{item.note ?? "any"}</span>}</span>
              <span>{item.name}{item.note && item.amount !== null && <span className="text-soft">, {item.note}</span>}</span>
            </li>
          ))}
        </ul>
      </article>
      <BottomBar>
        <div className="grid grid-cols-2 gap-2">
          <Button look="secondary" onClick={() => navigator.clipboard.writeText(asText(recipe)).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy as text"}</Button>
          <Button onClick={onAnother}>Add another</Button>
        </div>
      </BottomBar>
    </>
  );
}
