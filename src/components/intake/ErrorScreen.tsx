"use client";
import type { ReadErrorCode } from "@/reader/errors";
import { BottomBar, Button } from "./ui";

export type Problem = ReadErrorCode | "offline" | "not_a_recipe";

const COPY: Record<Problem, { title: string; body: string; main: "retry" | "edit" | "key" }> = {
  not_a_recipe: { title: "We couldn’t find a recipe in that", body: "Check that the ingredients made it into the paste, then try again.", main: "edit" },
  refused: { title: "We couldn’t read that text", body: "Try pasting only the ingredients and the servings.", main: "edit" },
  unreadable: { title: "That one came out garbled", body: "We tried three times. A second go often works.", main: "retry" },
  empty: { title: "There’s nothing to read yet", body: "Paste a recipe first.", main: "edit" },
  too_long: { title: "That’s too long to read in one go", body: "Keep the ingredients and trim the story around them.", main: "edit" },
  offline: { title: "You’re offline", body: "Your recipe is still here. Reconnect and try again.", main: "retry" },
  down: { title: "The reader isn’t answering", body: "Your recipe is still here. Try again in a moment.", main: "retry" },
  busy: { title: "That’s a lot of recipes at once", body: "Your recipe is still here. Try again in a minute, or use your own key.", main: "retry" },
  limit: { title: "This key has reached its spending limit", body: "Use your own Anthropic key to keep reading recipes.", main: "key" },
  no_key: { title: "The reader needs an Anthropic key", body: "Add yours to start reading recipes.", main: "key" },
  bad_key: { title: "Anthropic didn’t accept that key", body: "Check that it’s complete and still active.", main: "key" },
};
const LABEL = { retry: "Try again", edit: "Edit the text", key: "Use my own key" };

type Props = { problem: Problem; text: string; hasSavedResult: boolean; onRetry: () => void; onEdit: () => void; onKey: () => void; onSavedResult: () => void; onByHand: () => void };

export function ErrorScreen({ problem, text, hasSavedResult, onRetry, onEdit, onKey, onSavedResult, onByHand }: Props) {
  const { title, body, main } = COPY[problem];
  const act = { retry: onRetry, edit: onEdit, key: onKey };
  return (
    <>
      <div role="alert">
        <h1 className="text-3xl leading-[1.1] font-bold tracking-tight text-balance">{title}</h1>
        <p className="mt-3 text-soft">{body}</p>
      </div>
      <p className="rim quoted mt-6 line-clamp-6 p-5 text-xl leading-snug whitespace-pre-wrap">{text}</p>
      <BottomBar>
        <div className="grid gap-2">
          <Button className="w-full text-lg" onClick={act[main]}>{LABEL[main]}</Button>
          {hasSavedResult && <Button look="secondary" onClick={onSavedResult}>Show a saved result for this sample</Button>}
          <div className="flex justify-center gap-2">
            {main !== "edit" && <Button look="quiet" onClick={onEdit}>Edit the text</Button>}
            <Button look="quiet" onClick={onByHand}>Type it in myself</Button>
          </div>
        </div>
      </BottomBar>
    </>
  );
}
