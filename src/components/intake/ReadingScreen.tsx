"use client";
import { capitalise } from "@/intake/format";
import type { Progress } from "@/reader/run";
import { BottomBar, Button, PastedText } from "./ui";

const count = (n: number) => `${n} ${n === 1 ? "ingredient" : "ingredients"}`;

/** Only what has really happened. The line moves when a step is done, not on a timer. */
function describe(progress: Progress): {
  doing: string;
  what: string;
  done: number;
  again: string[];
} {
  if (progress.step === "reading")
    return { doing: "Reading", what: "your recipe", done: 0.3, again: [] };
  if (progress.step === "checking")
    return { doing: "Checking", what: count(progress.found), done: 0.7, again: [] };
  return {
    doing: "Double-checking",
    what: progress.items.length === 1 ? "one thing" : `${progress.items.length} things`,
    done: 0.7 + 0.1 * progress.attempt,
    again: progress.items,
  };
}

const SHOWN = 3;

export function ReadingScreen({
  text,
  progress,
  onCancel,
}: {
  text: string;
  progress: Progress;
  onCancel: () => void;
}) {
  const { doing, what, done, again } = describe(progress);
  const more = again.length - SHOWN;
  return (
    <>
      <div aria-hidden>
        <PastedText
          text={text}
          className="beam-room h-[46dvh] text-[1.375rem] leading-9 text-cream/30"
        >
          <div className="beam absolute inset-x-0 top-0 overflow-hidden motion-reduce:hidden">
            <p className="beam-text px-7 pt-10 break-words whitespace-pre-wrap text-cream">
              {text}
            </p>
          </div>
        </PastedText>
      </div>
      <div role="status" className="relative -mt-6 mb-4">
        <h1 className="headline text-[2.875rem] leading-[1.09]">
          {doing}
          <br />
          {what}
        </h1>
        <div aria-hidden className="mt-5 h-0.5 bg-line">
          <div
            className="h-full origin-left bg-lemon transition-transform duration-700"
            style={{ transform: `scaleX(${done})` }}
          />
        </div>
        <ul className="mt-3 text-button">
          {again.slice(0, SHOWN).map((item, i) => (
            <li key={i} className="flex min-h-10 animate-rise items-center justify-between gap-4">
              <span className="truncate">{capitalise(item)}</span>
              <span className="shrink-0 text-faint">Asking again</span>
            </li>
          ))}
          {more > 0 && <li className="min-h-10 text-faint">and {more} more</li>}
        </ul>
      </div>
      <BottomBar>
        <Button look="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </BottomBar>
    </>
  );
}
