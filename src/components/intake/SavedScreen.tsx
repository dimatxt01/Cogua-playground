"use client";
import Image from "next/image";
import { useState } from "react";
import pasta from "@/images/pasta.webp";
import { capitalise, formatMeasure, formatServings } from "@/intake/format";
import type { SavedRecipe } from "@/intake/storage";
import { IngredientRow } from "./IngredientRow";
import { BottomBar, Button, Check } from "./ui";

const yieldLine = ({ servings, makes }: SavedRecipe) =>
  servings
    ? `Serves ${formatServings(servings)}`
    : makes
      ? capitalise(makes.replace(/^(?!makes)/i, "Makes "))
      : null;

function asText(recipe: SavedRecipe): string {
  const lines = recipe.items.map(
    (item) =>
      `- ${[formatMeasure(item), item.name].filter(Boolean).join(" ")}${item.note ? `, ${item.note}` : ""}`,
  );
  return [recipe.title, yieldLine(recipe), "", ...lines].filter((line) => line !== null).join("\n");
}

/** We only have one dish photo, so other recipes are shown without one. */
const isPasta = (recipe: SavedRecipe) =>
  /\b(?:pasta|spaghetti|linguine)\b/i.test(
    [recipe.title, ...recipe.items.map((item) => item.name)].join(" "),
  );

export type SaveOutcome = "saved" | "not_saved";
/** outcome is null when an already saved recipe was opened from the list. */
type Props = { recipe: SavedRecipe; outcome: SaveOutcome | null; onAnother: () => void };

export function SavedScreen({ recipe, outcome, onAnother }: Props) {
  const [copied, setCopied] = useState(false);
  const line = yieldLine(recipe);
  const hasPhoto = isPasta(recipe);
  return (
    <>
      {hasPhoto && (
        <div className="relative -mx-7 -mb-14 aspect-[13/14] max-h-[52dvh] shrink-0 overflow-hidden">
          <Image
            src={pasta}
            alt=""
            fill
            preload
            placeholder="blur"
            sizes="28rem"
            className="animate-settle object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-night from-5% to-transparent to-40%" />
        </div>
      )}
      <div className={`relative ${hasPhoto ? "" : "pt-14"}`}>
        {outcome === "not_saved" && (
          <p role="alert" className="mb-1 text-tomato">
            This browser wouldn’t save it. Copy it before you leave.
          </p>
        )}
        {outcome === "saved" && (
          <p role="status" className="mb-1 flex items-center gap-2 text-soft">
            <Check className="size-5 text-lemon" />
            Saved on this device
          </p>
        )}
        <h1 className="headline text-[2.625rem] leading-[1.14] break-words">{recipe.title}</h1>
        {line && <p className="mt-2 mb-4 text-xl font-medium">{line}</p>}
        <ul className="mt-4 mb-6 text-button">
          {recipe.items.map((item) => (
            <li
              key={item.id}
              className="flex min-h-12 items-center justify-between gap-6 border-t border-line py-2 leading-snug"
            >
              <IngredientRow item={item} />
            </li>
          ))}
        </ul>
      </div>
      <BottomBar>
        <div className="grid grid-cols-[auto_1fr] gap-2.5">
          <Button
            look="outline"
            className="px-5"
            onClick={() =>
              navigator.clipboard.writeText(asText(recipe)).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button onClick={onAnother}>Add another recipe</Button>
        </div>
      </BottomBar>
    </>
  );
}
