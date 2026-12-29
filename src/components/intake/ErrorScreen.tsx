"use client";
import type { ReadErrorCode } from "@/reader/errors";
import { BottomBar, Button, PastedText } from "./ui";

export type ErrorReason = ReadErrorCode | "offline" | "not_a_recipe";

const COPY: Record<ErrorReason, { title: string; body: string; main: "retry" | "edit" | "key" }> = {
  not_a_recipe: {
    title: "We couldn’t find a recipe in that",
    body: "Check that the ingredients made it into the paste, then try again.",
    main: "edit",
  },
  refused: {
    title: "We couldn’t read that text",
    body: "Try pasting only the ingredients and the servings.",
    main: "edit",
  },
  unreadable: {
    title: "That one came out garbled",
    body: "We couldn’t use the answer we got. A second go often works.",
    main: "retry",
  },
  empty: { title: "There’s nothing to read yet", body: "Paste a recipe first.", main: "edit" },
  too_long: {
    title: "That’s too long to read in one go",
    body: "Keep the ingredients and trim the story around them.",
    main: "edit",
  },
  offline: {
    title: "You’re offline",
    body: "Your recipe is still here. Reconnect and try again.",
    main: "retry",
  },
  down: {
    title: "The reader isn’t answering",
    body: "Your recipe is still here. Try again in a moment.",
    main: "retry",
  },
  busy: {
    title: "That’s a lot of recipes at once",
    body: "Your recipe is still here. Try again in a minute, or use your own key.",
    main: "retry",
  },
  limit: {
    title: "This key has reached its spending limit",
    body: "Use your own Anthropic key to keep reading recipes.",
    main: "key",
  },
  no_key: {
    title: "The reader needs an Anthropic key",
    body: "Add yours to start reading recipes.",
    main: "key",
  },
  bad_key: {
    title: "Anthropic didn’t accept that key",
    body: "Check that it’s complete and still active.",
    main: "key",
  },
};
const LABEL = { retry: "Try again", edit: "Edit the text", key: "Use my own key" };

type Props = {
  reason: ErrorReason;
  text: string;
  hasSavedResult: boolean;
  onRetry: () => void;
  onEdit: () => void;
  onKey: () => void;
  onSavedResult: () => void;
  onByHand: () => void;
};

export function ErrorScreen({
  reason,
  text,
  hasSavedResult,
  onRetry,
  onEdit,
  onKey,
  onSavedResult,
  onByHand,
}: Props) {
  const { title, body, main } = COPY[reason];
  const act = { retry: onRetry, edit: onEdit, key: onKey };
  return (
    <>
      <PastedText text={text} className="h-[34dvh] text-[1.375rem] leading-9 text-faint" />
      <div role="alert" className="mt-auto pb-6">
        <h1 className="headline text-[2.625rem] leading-[1.09]">{title}</h1>
        <p className="mt-3 text-pretty text-soft">{body}</p>
      </div>
      <BottomBar>
        <Button onClick={act[main]}>{LABEL[main]}</Button>
        {hasSavedResult && (
          <Button look="outline" className="mt-1" onClick={onSavedResult}>
            Show a saved result
          </Button>
        )}
        <div className="flex justify-center gap-4">
          {main !== "edit" && (
            <Button look="quiet" onClick={onEdit}>
              Edit the text
            </Button>
          )}
          <Button look="quiet" onClick={onByHand}>
            Type it in myself
          </Button>
        </div>
      </BottomBar>
    </>
  );
}
