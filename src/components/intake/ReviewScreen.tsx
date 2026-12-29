"use client";
import { AnimatePresence, motion } from "motion/react";
import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import * as d from "@/intake/draft";
import { capitalise, formatMeasure, formatServings } from "@/intake/format";
import { EditSheet } from "./EditSheet";
import { HowItWasRead } from "./HowItWasRead";
import { type Answers, QuestionCard } from "./Questions";
import { BottomBar, Button, Check, Chevron, Minus, Plus, Sheet, SourceText } from "./ui";

type Props = { draft: d.Draft; isSavedResult: boolean; setDraft: Dispatch<SetStateAction<d.Draft>>; onSave: () => void; onStartOver: () => void };

const MORE_ROW = "flex min-h-13 w-full cursor-pointer items-center justify-between gap-4 px-4 py-2 text-left";

export function ReviewScreen({ draft, isSavedResult, setDraft, onSave, onStartOver }: Props) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [showAll, setShowAll] = useState(draft.items.length === 0);
  const [panel, setPanel] = useState<"source" | "log" | null>(null);
  const [needsTitle, setNeedsTitle] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const questionsRef = useRef<HTMLElement>(null);

  const questions = d.questionsFor(draft);
  const settled = d.settledItems(draft);
  const change = (next: (draft: d.Draft) => d.Draft) => setDraft(next);
  const answers: Answers = {
    keep: (id) => change((draft) => d.keepAsWritten(draft, id)),
    edit: setEditing,
    choose: (id, pick) => change((draft) => d.choose(draft, id, pick)),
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

  const editingItem = editing === "new" ? "new" : (draft.items.find((item) => item.id === editing) ?? null);
  const label =
    questions.length > 0 ? `${questions.length} quick ${questions.length === 1 ? "question" : "questions"} left` : draft.items.length === 0 ? "Add an ingredient" : "Save recipe";

  return (
    <>
      {isSavedResult && <p className="mb-4 rounded-control bg-cobalt-wash px-3.5 py-2.5">This is a saved result for this sample, not a live read.</p>}
      <label className="sr-only" htmlFor="title">Recipe name</label>
      <textarea
        id="title"
        ref={titleRef}
        rows={1}
        value={draft.title}
        placeholder="Name this recipe"
        aria-invalid={needsTitle && !draft.title.trim()}
        onChange={(event) => { const title = event.target.value.replace(/\n/g, ""); change((draft) => ({ ...draft, title })); }}
        className="field-sizing-content -mx-2 w-[calc(100%+1rem)] resize-none rounded-control bg-transparent px-2 py-1 text-4xl leading-[1.05] font-bold tracking-tight placeholder:text-soft/70"
      />
      {needsTitle && !draft.title.trim() && <p role="alert" className="mt-2 text-tomato">Give it a name so you can find it later.</p>}
      {draft.servingsAnswered && <Servings value={draft.servings} onChange={answers.servings} />}

      <section ref={questionsRef} aria-label="Questions" className="mt-5 scroll-mt-4 empty:hidden">
        <AnimatePresence initial={false} mode="popLayout">
          {questions.map((question) => (
            <motion.div
              key={question.id}
              layout
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ type: "spring", duration: 0.4, bounce: 0.12 }}
              className="pb-3"
            >
              <QuestionCard question={question} answers={answers} />
            </motion.div>
          ))}
        </AnimatePresence>
      </section>

      <motion.section layout="position" className="rim mt-4 overflow-hidden">
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)} className="flex w-full items-center gap-3 p-4 text-left active:bg-cobalt-wash">
          <span className={`grid size-9 shrink-0 place-items-center rounded-full ${settled.length > 0 ? "bg-herb text-white" : "bg-enamel text-soft"}`}>{settled.length > 0 ? <Check /> : "0"}</span>
          <span className="min-w-0 grow">
            <span className="block text-lg leading-tight font-bold">{summary(settled.length, draft.run !== null)}</span>
            {!showAll && settled.length > 0 && <span className="block truncate text-soft">{settled.map((item) => item.name).join(", ")}</span>}
          </span>
          <Chevron className={`size-5 shrink-0 text-soft transition-transform ${showAll ? "rotate-180" : ""}`} />
        </button>
        {showAll && (
          <ul className="border-t border-line px-4">
            {settled.map((item) => (
              <li key={item.id} className="border-b border-line">
                <button type="button" onClick={() => setEditing(item.id)} className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-4 py-2.5 text-left">
                  <span>
                    <span className="block leading-tight font-semibold">{capitalise(item.name)}</span>
                    {item.note && item.amount !== null && <span className="block leading-tight text-soft">{item.note}</span>}
                  </span>
                  <span className="text-right tabular-nums">{formatMeasure(item) || <span className="quoted text-soft">{item.note ?? "any amount"}</span>}</span>
                </button>
              </li>
            ))}
            <li><Button look="quiet" className="-mx-2 my-1 flex items-center gap-2 px-2" onClick={() => setEditing("new")}><Plus />Add an ingredient</Button></li>
          </ul>
        )}
      </motion.section>

      <ul className="mt-4 divide-y divide-line">
        {draft.leftOut.length > 0 && (
          <li>
            <details className="group">
              <summary className={`${MORE_ROW} list-none [&::-webkit-details-marker]:hidden`}>
                Left out: {draft.leftOut.map((item) => item.name).join(", ")}
                <Chevron className="size-5 shrink-0 text-soft transition-transform group-open:rotate-180" />
              </summary>
              <ul className="px-4 pb-3">
                {draft.leftOut.map((item) => <li key={item.quote} className="text-soft">Your recipe says <span className="quoted">“{item.quote}”</span></li>)}
              </ul>
            </details>
          </li>
        )}
        {draft.source && <li><button type="button" className={MORE_ROW} onClick={() => setPanel("source")}>Original text<Chevron className="size-5 -rotate-90 text-soft" /></button></li>}
        {draft.run && <li><button type="button" className={MORE_ROW} onClick={() => setPanel("log")}>How this was read<Chevron className="size-5 -rotate-90 text-soft" /></button></li>}
      </ul>
      <Button look="quiet" className="mx-auto mt-1 mb-2" onClick={onStartOver}>Start over</Button>

      <BottomBar>
        <Button className="w-full text-lg" look={questions.length > 0 ? "secondary" : "primary"} onClick={save}>{label}</Button>
      </BottomBar>

      <EditSheet
        item={editingItem}
        source={draft.source}
        onClose={() => setEditing(null)}
        onSave={(fields) => {
          change((draft) => (editing === "new" ? d.addItem(draft, fields) : d.editItem(draft, editing!, fields)));
          setEditing(null);
        }}
        onRemove={() => { change((draft) => d.removeItem(draft, editing!)); setEditing(null); }}
        onSwap={() => { change((draft) => d.choose(draft, editing!, "alternative")); setEditing(null); }}
      />
      <Sheet open={panel === "source"} onClose={() => setPanel(null)} title="Original text"><SourceText source={draft.source} /></Sheet>
      <Sheet open={panel === "log"} onClose={() => setPanel(null)} title="How this was read">{draft.run && <HowItWasRead run={draft.run} />}</Sheet>
    </>
  );
}

function summary(count: number, wasRead: boolean): string {
  if (count === 0) return "No ingredients yet";
  const noun = count === 1 ? "ingredient" : "ingredients";
  return wasRead ? `${count} ${noun} ${count === 1 ? "looks" : "look"} good` : `${count} ${noun}`;
}

function Servings({ value, onChange }: { value: d.ServingRange | null; onChange: (servings: d.ServingRange) => void }) {
  if (!value) return <Button look="quiet" className="mt-1 -ml-4 self-start" onClick={() => onChange({ min: 4, max: 4 })}>Add servings</Button>;
  const { min, max } = value;
  const set = (count: number) => onChange({ min: count, max: count });
  const step = "grid size-11 place-items-center rounded-full bg-white text-cobalt active:bg-cobalt-wash disabled:text-line";
  return (
    <div className="mt-3 flex items-center gap-3" role="group" aria-label="Servings">
      <button type="button" className={step} aria-label="Fewer servings" disabled={max <= 1} onClick={() => set(min === max ? min - 1 : min)}><Minus /></button>
      <span aria-live="polite" className="min-w-24 text-center text-lg tabular-nums">Serves <strong>{formatServings(value)}</strong></span>
      <button type="button" className={step} aria-label="More servings" disabled={min >= 100} onClick={() => set(min === max ? max + 1 : max)}><Plus /></button>
    </div>
  );
}
