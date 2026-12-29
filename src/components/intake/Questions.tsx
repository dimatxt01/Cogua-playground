"use client";
import { type ReactNode, useState } from "react";
import { type Item, type Question, type ServingRange, vagueWord } from "@/intake/draft";
import { capitalise, formatMeasure } from "@/intake/format";
import { REASONS } from "@/intake/reasons";
import { Button, Minus, Plus } from "./ui";

export type Answers = {
  keep: (id: string) => void;
  edit: (id: string) => void;
  choose: (id: string, pick: "original" | "alternative") => void;
  dropAlternative: (id: string) => void;
  addMissed: (id: string) => void;
  skipMissed: (id: string) => void;
  servings: (servings: ServingRange | null) => void;
};

const inWords = (measure: Pick<Item, "name" | "amount" | "unit">) =>
  [formatMeasure(measure), measure.name].filter(Boolean).join(" ");

/** One line for a question that is waiting its turn. The dot says it still needs a look. */
export function WaitingQuestion({ question, onOpen }: { question: Question; onOpen: () => void }) {
  const [name, why] = waitingLine(question);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-15 w-full items-center justify-between gap-4 py-2 text-left"
    >
      <span className="min-w-0 truncate text-xl font-medium">{capitalise(name)}</span>
      <span className="flex shrink-0 items-center gap-3 text-faint">
        {why}
        <span aria-hidden className="size-2 rounded-full bg-lemon" />
      </span>
    </button>
  );
}

function waitingLine(question: Question): [name: string, why: string] {
  switch (question.kind) {
    case "amount":
      return [question.item.name, "No amount given"];
    case "confirm":
      return [question.item.name, "Not sure"];
    case "choice":
      return [question.item.name, "Two options"];
    case "missed":
      return [question.quote, "Not in the list"];
    case "servings":
      return ["Serves", "Not in the recipe"];
  }
}

/** One question, answered with one tap. Lemon marks the likely answer. When we doubt it, or it is a matter of taste, both buttons look the same. */
export function OpenQuestion({ question, answers }: { question: Question; answers: Answers }) {
  switch (question.kind) {
    case "amount": {
      const { item } = question;
      const word = vagueWord(item);
      return (
        <Asked title={`How much ${item.name}?`} quote={item.quote}>
          <Button onClick={() => answers.keep(item.id)}>
            {word ? `Keep “${word}”` : "Leave it open"}
          </Button>
          <Button look="outline" onClick={() => answers.edit(item.id)}>
            Set an amount
          </Button>
        </Asked>
      );
    }
    case "confirm": {
      const { item } = question;
      const { doubt, alternative } = item;
      const why = doubt ? `We’re not sure: ${REASONS[doubt.rule]}.` : undefined;
      if (doubt?.about === "alternative" && alternative) {
        return (
          <Asked title={`Is “or ${inWords(alternative)}” right?`} quote={item.quote} why={why}>
            <Button look="outline" onClick={() => answers.keep(item.id)}>
              That’s right
            </Button>
            <Button look="outline" onClick={() => answers.dropAlternative(item.id)}>
              Drop it
            </Button>
          </Asked>
        );
      }
      return (
        <Asked title={`Is it ${inWords(item)}?`} quote={item.quote} why={why}>
          <Button look="outline" onClick={() => answers.keep(item.id)}>
            That’s right
          </Button>
          <Button look="outline" onClick={() => answers.edit(item.id)}>
            Fix it
          </Button>
        </Asked>
      );
    }
    case "missed":
      return (
        <Asked title="Is this an ingredient?" quote={question.quote}>
          <Button onClick={() => answers.addMissed(question.id)}>Add it</Button>
          <Button look="outline" onClick={() => answers.skipMissed(question.id)}>
            Skip it
          </Button>
        </Asked>
      );
    case "servings":
      return <ServingsQuestion makes={question.makes} onAnswer={answers.servings} />;
    case "choice": {
      const { item } = question;
      const other = item.alternative!;
      const sameName = other.name === item.name;
      const label = sameName ? formatMeasure : inWords;
      return (
        <Asked
          title={
            sameName ? `How much ${item.name}?` : `Which ${sharedName(item.name, other.name)}?`
          }
          quote={item.quote}
        >
          <Button look="outline" onClick={() => answers.choose(item.id, "original")}>
            {label(item)}
          </Button>
          <Button look="outline" onClick={() => answers.choose(item.id, "alternative")}>
            {label(other)}
          </Button>
        </Asked>
      );
    }
  }
}

/** "garlic" and "jarred garlic" are both garlic. Two unrelated names are just "one". */
function sharedName(a: string, b: string): string {
  const second = new Set(b.toLowerCase().split(/\s+/));
  return (
    a
      .split(/\s+/)
      .filter((word) => second.has(word.toLowerCase()))
      .join(" ") || "one"
  );
}

function ServingsQuestion({
  makes,
  onAnswer,
}: {
  makes: string | null;
  onAnswer: (servings: ServingRange | null) => void;
}) {
  const [count, setCount] = useState(4);
  const step =
    "grid h-14 w-13 place-items-center text-cream hover:text-lemon active:text-lemon disabled:text-edge";
  return (
    <Asked
      title="How many people does it serve?"
      why={
        makes
          ? `The recipe only says it makes ${makes.replace(/^makes\s+/i, "")}.`
          : "The recipe doesn’t say."
      }
    >
      <div className="col-span-2 -my-1 flex items-center justify-between">
        <div className="-ml-3.5 flex items-center" role="group" aria-label="Number of people">
          <button
            type="button"
            className={step}
            aria-label="Fewer people"
            disabled={count <= 1}
            onClick={() => setCount(count - 1)}
          >
            <Minus className="size-6" />
          </button>
          <span
            aria-live="polite"
            className="headline min-w-16 text-center text-6xl leading-[1.2] tabular-nums"
          >
            {count}
          </span>
          <button
            type="button"
            className={step}
            aria-label="More people"
            disabled={count >= 100}
            onClick={() => setCount(count + 1)}
          >
            <Plus className="size-6" />
          </button>
        </div>
        <Button onClick={() => onAnswer({ min: count, max: count })}>Confirm</Button>
      </div>
      <Button look="link" className="justify-self-start" onClick={() => onAnswer(null)}>
        Not sure, skip
      </Button>
    </Asked>
  );
}

function Asked({
  title,
  quote,
  why,
  children,
}: {
  title: string;
  quote?: string | null;
  why?: string;
  children: ReactNode;
}) {
  return (
    <div className="animate-rise pt-4 pb-5">
      <h2 className="headline text-[1.75rem] leading-[1.2]">{title}</h2>
      {why && <p className="mt-1.5 leading-snug text-pretty text-soft">{why}</p>}
      {quote && (
        <p className="mt-3.5 rounded-control bg-panel px-4.5 py-4 text-button leading-7">
          “{quote}”
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">{children}</div>
    </div>
  );
}
