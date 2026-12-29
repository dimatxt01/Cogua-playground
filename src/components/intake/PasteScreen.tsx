"use client";
import type { RefObject } from "react";
import { MAX_RECIPE_LENGTH } from "@/intake/protocol";
import { BottomBar, Button } from "./ui";

type Props = {
  text: string;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onText: (text: string) => void;
  onPaste: () => void;
  onRead: () => void;
  onBack: () => void;
};

export function PasteScreen({ text, inputRef, onText, onPaste, onRead, onBack }: Props) {
  const tooLong = text.length > MAX_RECIPE_LENGTH;
  return (
    <>
      <h1 className="headline pt-14 text-[2.875rem] leading-[1.09]">
        Paste
        <br />
        the recipe
      </h1>
      <div className="mt-3 flex min-h-11 items-center justify-between gap-4 text-soft">
        Messy is fine.
        {text && (
          <Button
            look="link"
            onClick={() => {
              onText("");
              inputRef.current?.focus();
            }}
          >
            Clear
          </Button>
        )}
      </div>
      <textarea
        ref={inputRef}
        value={text}
        onChange={(event) => onText(event.target.value)}
        aria-label="Recipe text"
        aria-invalid={tooLong}
        placeholder="Ingredients, notes, half-finished sentences. Drop all of it in."
        className="relative z-20 mt-1 mb-3 min-h-52 w-full grow resize-none rounded-control border border-edge bg-well p-5 text-[1.375rem] leading-9 aria-invalid:border-tomato"
      />
      {tooLong && (
        <p role="alert" className="mb-2 text-tomato">
          That’s {(text.length - MAX_RECIPE_LENGTH).toLocaleString("en")} characters too long. Keep
          the ingredients and trim the story.
        </p>
      )}
      <BottomBar>
        {text.trim() ? (
          <Button disabled={tooLong} onClick={onRead}>
            Read recipe
          </Button>
        ) : (
          <Button onClick={onPaste}>Paste from clipboard</Button>
        )}
        <Button look="quiet" onClick={onBack}>
          Back
        </Button>
      </BottomBar>
    </>
  );
}
