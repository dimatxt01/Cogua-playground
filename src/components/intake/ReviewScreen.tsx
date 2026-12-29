"use client";
import { AnimatePresence, motion } from "motion/react";
import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import * as d from "@/intake/draft";
import { capitalise, formatMeasure, formatServings } from "@/intake/format";
import { EditSheet } from "./EditSheet";
import { HowItWasRead } from "./HowItWasRead";
import { type Answers, OpenQuestion, WaitingQuestion } from "./Questions";
import { BottomBar, Button, Chevron, Minus, PastedText, Plus, Sheet, SourceText } from "./ui";

type Props = {
  draft: d.Draft;
  isSavedResult: boolean;
  setDraft: Dispatch<SetStateAction<d.Draft>>;
  onSave: () => void;
  onStartOver: () => void;
};

const ROW = "flex min-h-15 w-full items-center justify-between gap-4 py-2 text-left";

export function ReviewScreen({ draft, isSavedResult, setDraft, onSave, onStartOver }: Props) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(draft.items.length === 0);
  const [panel, setPanel] = useState<"source" | "log" | null>(null);
  const [needsTitle, setNeedsTitle] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const questionsRef = useRef<HTMLElement>(null);

  const questions = d.questionsFor(draft);
  const settled = d.settledItems(draft);
  // One question is open at a time: the one they tapped, or else the first that is left.
  const open = questions.find((question) => question.id === picked) ?? questions[0];
  const change = (next: (draft: d.Draft) => d.Draft) => setDraft(next);
  const answers: Answers = {
    keep: (id) => change((draft) => d.keepAsWritten(draft, id)),
    edit: setEditing,
    choose: (id, pick) => change((draft) => d.choose(draft, id, pick)),
    dropAlternative: (id) => change((draft) => d.dropAlternative(draft, id)),
    addMissed: (id) => change((draft) => d.addMissed(draft, id)),
    skipMissed: (id) => change((draft) => d.skipMissed(draft, id)),
    servings: (servings) => change((draft) => d.setServings(draft, servings)),
  };

  function save() {
    if (questions.length > 0) {
      questionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (draft.items.length === 0) {
      setEditing("new");
    } else if (!draft.title.trim()) {
      setNeedsTitle(true);
      titleRef.current?.focus();
    } else {
      onSave();
    }
  }

  const editingItem =
    editing === "new" ? "new" : (draft.items.find((item) => item.id === editing) ?? null);
  const label =
    questions.length > 0
      ? `${questions.length} left to check`
      : draft.items.length === 0
        ? "Add an ingredient"
        : "Save recipe";

  return (
    <>
      <button
        type="button"
        onClick={() => setPanel("source")}
        aria-label="See the original text"
        className="-mx-7 block px-7 text-left text-faint hover:text-soft active:text-soft"
      >
        <PastedText text={draft.source} className="h-28 leading-[1.6]" />
      </button>
      <textarea
        ref={titleRef}
        rows={1}
        value={draft.title}
        aria-label="Recipe name"
        placeholder="Name this recipe"
        aria-invalid={needsTitle && !draft.title.trim()}
        onChange={(event) => {
          const title = event.target.value.replace(/\n/g, "");
          change((draft) => ({ ...draft, title }));
        }}
        className="headline relative field-sizing-content w-full resize-none bg-transparent text-[2.5rem] leading-[1.15]"
      />
      {needsTitle && !draft.title.trim() && (
        <p role="alert" className="mt-2 mb-1 text-tomato">
          Give it a name so you can find it later.
        </p>
      )}
      {draft.run && (
        <p role="status" className="text-soft">
          {questions.length === 0
            ? "Every line checked"
            : `${questions.length} ${questions.length === 1 ? "thing needs" : "things need"} a look`}
        </p>
      )}
      {isSavedResult && (
        <p className="text-base text-faint">A saved result for this sample, not a live read.</p>
      )}

      <section
        ref={questionsRef}
        aria-label="Needs a look"
        className="mt-4 scroll-mt-4 empty:hidden"
      >
        <AnimatePresence initial={false} mode="popLayout">
          {questions.map((question) => (
            <motion.div
              key={question.id}
              layout="position"
              exit={{ opacity: 0 }}
              transition={{ type: "spring", duration: 0.4, bounce: 0 }}
              className="border-t border-line"
            >
              {question === open ? (
                <OpenQuestion question={question} answers={answers} />
              ) : (
                <WaitingQuestion question={question} onOpen={() => setPicked(question.id)} />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </section>

      <motion.div
        layout="position"
        transition={{ type: "spring", duration: 0.4, bounce: 0 }}
        className={`border-b border-line ${questions.length === 0 ? "mt-4" : ""}`}
      >
        {draft.servingsAnswered && <Servings value={draft.servings} onChange={answers.servings} />}
        <section className="border-t border-line">
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll((open) => !open)}
            className={`${ROW} text-xl font-medium`}
          >
            {summary(settled.length, draft.run !== null)}
            <Chevron
              className={`size-5 shrink-0 transition-transform ${showAll ? "rotate-180" : ""}`}
            />
          </button>
          {showAll && (
            <ul className="animate-rise pb-3 text-button">
              {settled.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(item.id)}
                    className="flex min-h-12 w-full items-center justify-between gap-6 py-1.5 text-left leading-snug"
                  >
                    <span>
                      {capitalise(item.name)}
                      {item.note && item.amount !== null && (
                        <span className="block text-base text-faint">{item.note}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-right text-soft tabular-nums underline decoration-edge underline-offset-[0.3em]">
                      {formatMeasure(item) || capitalise(item.note ?? "any amount")}
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <Button
                  look="link"
                  className="flex items-center gap-2"
                  onClick={() => setEditing("new")}
                >
                  <Plus />
                  Add an ingredient
                </Button>
              </li>
            </ul>
          )}
        </section>
        {draft.leftOut.length > 0 && (
          <details className="group border-t border-line">
            <summary className={`${ROW} list-none [&::-webkit-details-marker]:hidden`}>
              <span className="truncate">
                Left out: {draft.leftOut.map((item) => item.name).join(", ")}
              </span>
              <Chevron className="size-5 shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <ul className="pb-4 text-soft">
              {draft.leftOut.map((item) => (
                <li key={item.quote}>Your recipe says “{item.quote}”</li>
              ))}
            </ul>
          </details>
        )}
        {draft.run && (
          <button
            type="button"
            className={`${ROW} border-t border-line`}
            onClick={() => setPanel("log")}
          >
            How this was read
            <Chevron className="size-5 shrink-0 -rotate-90" />
          </button>
        )}
      </motion.div>
      <Button look="quiet" className="mx-auto mt-2 mb-4 text-soft" onClick={onStartOver}>
        Start over
      </Button>

      <BottomBar>
        <Button look={questions.length > 0 ? "waiting" : "primary"} onClick={save}>
          {label}
        </Button>
      </BottomBar>

      <EditSheet
        item={editingItem}
        onClose={() => setEditing(null)}
        onSave={(fields) => {
          change((draft) =>
            editing === "new" ? d.addItem(draft, fields) : d.editItem(draft, editing!, fields),
          );
          setEditing(null);
        }}
        onRemove={() => {
          change((draft) => d.removeItem(draft, editing!));
          setEditing(null);
        }}
        onSwap={() => {
          change((draft) => d.choose(draft, editing!, "alternative"));
          setEditing(null);
        }}
      />
      <Sheet open={panel === "source"} onClose={() => setPanel(null)} title="Original text">
        <SourceText source={draft.source} />
      </Sheet>
      <Sheet open={panel === "log"} onClose={() => setPanel(null)} title="How this was read">
        {draft.run && <HowItWasRead run={draft.run} />}
      </Sheet>
    </>
  );
}

function summary(count: number, wasRead: boolean): string {
  if (count === 0) return "No ingredients yet";
  const noun = count === 1 ? "ingredient" : "ingredients";
  return wasRead ? `${count} ${noun} ${count === 1 ? "looks" : "look"} good` : `${count} ${noun}`;
}

function Servings({
  value,
  onChange,
}: {
  value: d.ServingRange | null;
  onChange: (servings: d.ServingRange) => void;
}) {
  if (!value)
    return (
      <div className={`${ROW} border-t border-line text-xl font-medium`}>
        Serves
        <Button look="link" onClick={() => onChange({ min: 4, max: 4 })}>
          Add servings
        </Button>
      </div>
    );
  const { min, max } = value;
  const set = (count: number) => onChange({ min: count, max: count });
  const step =
    "grid size-12 place-items-center hover:text-lemon active:text-lemon disabled:text-edge";
  return (
    <div className={`${ROW} border-t border-line`} role="group" aria-label="Servings">
      <span aria-live="polite" className="text-xl font-medium tabular-nums">
        Serves {formatServings(value)}
      </span>
      <span className="-mr-3.5 flex">
        <button
          type="button"
          className={step}
          aria-label="Fewer servings"
          disabled={max <= 1}
          onClick={() => set(min === max ? min - 1 : min)}
        >
          <Minus />
        </button>
        <button
          type="button"
          className={step}
          aria-label="More servings"
          disabled={min >= 100}
          onClick={() => set(min === max ? max + 1 : max)}
        >
          <Plus />
        </button>
      </span>
    </div>
  );
}
