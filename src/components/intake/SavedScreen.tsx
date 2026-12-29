"use client";
import Image from "next/image";
import { useState } from "react";
import pasta from "@/images/pasta.webp";
import { capitalise, formatMeasure, formatServings } from "@/intake/format";
import type { SavedRecipe } from "@/intake/storage";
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

/** The only dish we have a photo of. Any other recipe goes without, because the wrong food looks worse than none. */
const isPasta = (recipe: SavedRecipe) =>
  /\b(?:pasta|spaghetti|linguine)\b/i.test(
    [recipe.title, ...recipe.items.map((item) => item.name)].join(" "),
  );

export function SavedScreen({
  recipe,
  justSaved,
  onAnother,
}: {
  recipe: SavedRecipe;
  justSaved: boolean;
  onAnother: () => void;
}) {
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
        {justSaved && (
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
              <span>
                {capitalise(item.name)}
                {item.note && item.amount !== null && (
                  <span className="block text-base text-faint">{item.note}</span>
                )}
              </span>
              <span className="shrink-0 text-right text-soft tabular-nums">
                {formatMeasure(item) || capitalise(item.note ?? "any amount")}
              </span>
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
