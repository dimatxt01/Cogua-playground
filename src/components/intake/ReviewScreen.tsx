"use client";
import { AnimatePresence, motion } from "motion/react";
import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import {
  addItem,
  addMissed,
  choose,
  type Draft,
  dropAlternative,
  editItem,
  keepAsWritten,
  questionsFor,
  removeItem,
  setServings,
  settledItems,
  skipMissed,
} from "@/intake/draft";
import { EditSheet } from "./EditSheet";
import { HowItWasRead } from "./HowItWasRead";
import { IngredientRow } from "./IngredientRow";
import { type Answers, OpenQuestion, WaitingQuestion } from "./Questions";
import { ServingsRow } from "./ServingsRow";
import { BottomBar, Button, Chevron, PastedText, Plus, Sheet } from "./ui";

type Props = {
  draft: Draft;
  isSavedResult: boolean;
  setDraft: Dispatch<SetStateAction<Draft>>;
  onSave: () => void;
  onStartOver: () => void;
};

const ROW = "flex min-h-15 w-full items-center justify-between gap-4 py-2 text-left";
const MOVE = { type: "spring", duration: 0.4, bounce: 0 } as const;

export function ReviewScreen({ draft, isSavedResult, setDraft, onSave, onStartOver }: Props) {
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"source" | "log" | null>(null);
  const [triedWithoutTitle, setTriedWithoutTitle] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const questionsRef = useRef<HTMLElement>(null);

  const questions = questionsFor(draft);
  const open = questions.find((question) => question.id === pickedId) ?? questions[0];
  const editing =
    editingId === "new" ? "new" : (draft.items.find((item) => item.id === editingId) ?? null);
  const needsTitle = triedWithoutTitle && !draft.title.trim();

  const answers: Answers = {
    keep: (id) => setDraft((draft) => keepAsWritten(draft, id)),
    edit: setEditingId,
    choose: (id, pick) => setDraft((draft) => choose(draft, id, pick)),
    dropAlternative: (id) => setDraft((draft) => dropAlternative(draft, id)),
    addMissed: (id) => setDraft((draft) => addMissed(draft, id)),
    skipMissed: (id) => setDraft((draft) => skipMissed(draft, id)),
    servings: (servings) => setDraft((draft) => setServings(draft, servings)),
  };

  function save() {
    if (questions.length > 0) {
      questionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (draft.items.length === 0) {
      setEditingId("new");
    } else if (!draft.title.trim()) {
      setTriedWithoutTitle(true);
      titleRef.current?.focus();
    } else {
      onSave();
    }
  }

  let saveLabel = "Save recipe";
  if (questions.length > 0) saveLabel = `${questions.length} left to check`;
  else if (draft.items.length === 0) saveLabel = "Add an ingredient";

  return (
    <>
      <button
        type="button"
        onClick={() => setSheet("source")}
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
        aria-invalid={needsTitle}
        onChange={(event) => {
          const title = event.target.value.replace(/\n/g, "");
          setDraft((draft) => ({ ...draft, title }));
        }}
        className="headline relative field-sizing-content w-full resize-none bg-transparent text-[2.5rem] leading-[1.15]"
      />
      {needsTitle && (
        <p role="alert" className="mt-2 mb-1 text-tomato">
          Give it a name so you can find it later.
        </p>
      )}
      {draft.run && (
        <p role="status" className="text-soft">
          {statusLine(questions.length)}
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
              transition={MOVE}
              className="border-t border-line"
            >
              {question === open ? (
                <OpenQuestion question={question} answers={answers} />
              ) : (
                <WaitingQuestion question={question} onOpen={() => setPickedId(question.id)} />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </section>

      <motion.div
        layout="position"
        transition={MOVE}
        className={`border-b border-line ${questions.length === 0 ? "mt-4" : ""}`}
      >
        {draft.servingsAnswered && (
          <ServingsRow servings={draft.servings} onChange={answers.servings} />
        )}
        <SettledItems draft={draft} onEdit={setEditingId} />
        {draft.leftOut.length > 0 && <LeftOut leftOut={draft.leftOut} />}
        {draft.run && (
          <button
            type="button"
            className={`${ROW} border-t border-line`}
            onClick={() => setSheet("log")}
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
          {saveLabel}
        </Button>
      </BottomBar>

      <EditSheet
        item={editing}
        onClose={() => setEditingId(null)}
        onSave={(fields) => {
          setDraft((draft) =>
            editing === "new" ? addItem(draft, fields) : editItem(draft, editingId!, fields),
          );
          setEditingId(null);
        }}
        onRemove={() => {
          setDraft((draft) => removeItem(draft, editingId!));
          setEditingId(null);
        }}
        onSwap={() => {
          setDraft((draft) => choose(draft, editingId!, "alternative"));
          setEditingId(null);
        }}
      />
      <Sheet open={sheet === "source"} onClose={() => setSheet(null)} title="Original text">
        <p className="break-words whitespace-pre-wrap text-soft">{draft.source}</p>
      </Sheet>
      <Sheet open={sheet === "log"} onClose={() => setSheet(null)} title="How this was read">
        {draft.run && <HowItWasRead run={draft.run} />}
      </Sheet>
    </>
  );
}

function statusLine(left: number): string {
  if (left === 0) return "Every line checked";
  return left === 1 ? "1 thing needs a look" : `${left} things need a look`;
}

/** The ingredients that need nothing more, folded up. */
function SettledItems({ draft, onEdit }: { draft: Draft; onEdit: (id: string) => void }) {
  const [isOpen, setIsOpen] = useState(draft.items.length === 0);
  const settled = settledItems(draft);

  let title = `${settled.length} ${settled.length === 1 ? "ingredient" : "ingredients"}`;
  if (settled.length === 0) title = "No ingredients yet";
  else if (draft.run) title += settled.length === 1 ? " looks good" : " look good";

  return (
    <section className="border-t border-line">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`${ROW} text-xl font-medium`}
      >
        {title}
        <Chevron className={`size-5 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && (
        <ul className="animate-rise pb-3 text-button">
          {settled.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onEdit(item.id)}
                className="flex min-h-12 w-full items-center justify-between gap-6 py-1.5 text-left leading-snug"
              >
                <IngredientRow item={item} editable />
              </button>
            </li>
          ))}
          <li>
            <Button look="link" className="flex items-center gap-2" onClick={() => onEdit("new")}>
              <Plus />
              Add an ingredient
            </Button>
          </li>
        </ul>
      )}
    </section>
  );
}

function LeftOut({ leftOut }: { leftOut: Draft["leftOut"] }) {
  return (
    <details className="group border-t border-line">
      <summary className={`${ROW} list-none [&::-webkit-details-marker]:hidden`}>
        <span className="truncate">Left out: {leftOut.map((item) => item.name).join(", ")}</span>
        <Chevron className="size-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="pb-4 text-soft">
        {leftOut.map((item) => (
          <li key={item.quote}>Your recipe says “{item.quote}”</li>
        ))}
      </ul>
    </details>
  );
}
