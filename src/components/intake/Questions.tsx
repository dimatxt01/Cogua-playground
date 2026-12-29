"use client";
import { type ReactNode, useState } from "react";
import { type Question, type ServingRange, vagueWord } from "@/intake/draft";
import { capitalise, formatMeasure } from "@/intake/format";
import { Button } from "./ui";

export type Answers = {
  keep: (id: string) => void;
  edit: (id: string) => void;
  choose: (id: string, pick: "original" | "alternative") => void;
  addMissed: (id: string) => void;
  skipMissed: (id: string) => void;
  servings: (servings: ServingRange | null) => void;
};

/** One question, answered with one tap. Butter means "we are not sure", white means "you choose". */
export function QuestionCard({ question, answers }: { question: Question; answers: Answers }) {
  switch (question.kind) {
    case "amount": {
      const { item } = question;
      const word = vagueWord(item);
      return (
        <Card doubtful title={`How much ${item.name}?`} quote={item.quote}>
          <Button onClick={() => answers.keep(item.id)}>{word ? `Keep “${word}”` : "Leave it open"}</Button>
          <Button look="secondary" onClick={() => answers.edit(item.id)}>Set an amount</Button>
        </Card>
      );
    }
    case "confirm": {
      const { item } = question;
      return (
        <Card doubtful title={`Is it ${[formatMeasure(item), item.name].filter(Boolean).join(" ")}?`} quote={item.quote}>
          <Button onClick={() => answers.keep(item.id)}>That’s right</Button>
          <Button look="secondary" onClick={() => answers.edit(item.id)}>Fix it</Button>
        </Card>
      );
    }
    case "missed":
      return (
        <Card doubtful title="Is this an ingredient?" quote={question.quote}>
          <Button onClick={() => answers.addMissed(question.id)}>Add it</Button>
          <Button look="secondary" onClick={() => answers.skipMissed(question.id)}>Skip it</Button>
        </Card>
      );
    case "servings":
      return <ServingsCard makes={question.makes} onAnswer={answers.servings} />;
    case "choice": {
      const { item } = question;
      const other = item.alternative!;
      const sameName = other.name === item.name;
      const label = (measure: typeof other) => (sameName ? formatMeasure(measure) : [formatMeasure(measure), measure.name].filter(Boolean).join(" "));
      return (
        <Card title={sameName ? `How much ${item.name}?` : `Which ${sharedName(item.name, other.name)}?`} quote={item.quote}>
          <Button look="secondary" onClick={() => answers.choose(item.id, "original")}>{label(item)}</Button>
          <Button look="secondary" onClick={() => answers.choose(item.id, "alternative")}>{label(other)}</Button>
        </Card>
      );
    }
  }
}

/** "garlic" and "jarred garlic" are both garlic. Two unrelated names are just "one". */
function sharedName(a: string, b: string): string {
  const second = new Set(b.toLowerCase().split(/\s+/));
  return a.split(/\s+/).filter((word) => second.has(word.toLowerCase())).join(" ") || "one";
}

function ServingsCard({ makes, onAnswer }: { makes: string | null; onAnswer: (servings: ServingRange | null) => void }) {
  const [custom, setCustom] = useState(false);
  const pick = (count: number) => onAnswer({ min: count, max: count });
  return (
    <Card title="How many people does it serve?" plain={makes ? `The recipe only says it makes ${makes.replace(/^makes\s+/i, "")}.` : "The recipe doesn’t say."}>
      {custom ? (
        <form
          className="col-span-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const count = Math.round(Number(new FormData(event.currentTarget).get("count")));
            if (count >= 1 && count <= 100) pick(count);
          }}
        >
          <input name="count" type="number" inputMode="numeric" min={1} max={100} required autoFocus aria-label="Number of people" className="min-h-12 w-full rounded-control border-[1.5px] border-line bg-white px-3.5" />
          <Button type="submit">Set</Button>
        </form>
      ) : (
        <>
          <div className="col-span-2 grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.6fr)] gap-1.5 min-[360px]:gap-2">
            {[2, 4, 6, 8].map((count) => <Button key={count} look="secondary" className="px-0 tabular-nums" onClick={() => pick(count)}>{count}</Button>)}
            <Button look="secondary" className="px-0" onClick={() => setCustom(true)}>Other</Button>
          </div>
          <Button look="quiet" className="col-span-2 -my-1" onClick={() => onAnswer(null)}>Not sure, skip</Button>
        </>
      )}
    </Card>
  );
}

function Card({ title, quote, plain, doubtful = false, children }: { title: string; quote?: string | null; plain?: string; doubtful?: boolean; children: ReactNode }) {
  return (
    <div className={`rounded-[1.25rem] p-4 ${doubtful ? "bg-butter-wash shadow-[inset_0_0_0_2px_var(--color-butter)]" : "bg-white"}`}>
      <h3 className="text-xl leading-tight font-bold text-balance">{capitalise(title)}</h3>
      {quote && <p className="quoted mt-1 text-lg leading-snug text-soft">“{quote}”</p>}
      {plain && <p className="mt-1 text-soft">{plain}</p>}
      <div className="mt-3.5 grid grid-cols-2 gap-2">{children}</div>
    </div>
  );
}
