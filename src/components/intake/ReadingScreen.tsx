"use client";
import type { CSSProperties } from "react";
import type { Progress } from "@/reader/run";
import { BottomBar, Button } from "./ui";

const list = new Intl.ListFormat("en", { type: "conjunction" });

function describe(progress: Progress): string {
  if (progress.step === "reading") return "Reading your recipe";
  if (progress.step === "checking") return `Checking ${progress.found} ingredients against your text`;
  const shown = progress.items.slice(0, 2);
  const more = progress.items.length - shown.length;
  return `Double-checking ${list.format(more > 0 ? [...shown, `${more} more`] : shown)}`;
}

export function ReadingScreen({ text, progress, onCancel }: { text: string; progress: Progress; onCancel: () => void }) {
  const words = text.split(/(\s+)/);
  const sweep = `${Math.max(2.4, words.length * 0.045)}s`;
  return (
    <>
      <h1 role="status" className="min-h-[2.2em] text-3xl leading-[1.1] font-bold tracking-tight text-balance">{describe(progress)}</h1>
      <div className="rim mt-5 max-h-[55dvh] overflow-hidden p-5">
        <p className="quoted text-xl leading-snug whitespace-pre-wrap" style={{ "--sweep": sweep } as CSSProperties}>
          {words.map((word, i) => (word.trim() ? <span key={i} className="read-word" style={{ "--at": `${i * 0.045}s` } as CSSProperties}>{word}</span> : word))}
        </p>
      </div>
      <BottomBar>
        <Button look="secondary" className="w-full" onClick={onCancel}>Cancel</Button>
      </BottomBar>
    </>
  );
}
