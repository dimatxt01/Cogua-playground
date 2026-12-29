import { checkIngredient, type Rule } from "@/reader/check";
import { quantitiesIn } from "@/reader/quantities";
import { findQuote } from "@/reader/quote";
import type { LeftOut } from "@/reader/schema";
import type { ReadResult, RunLog } from "@/reader/run";

/** The recipe while someone is reviewing it. Every change returns a new draft. */

export type Measure = { name: string; amount: number | null; unit: string | null };
export type Item = Measure & {
  id: string;
  note: string | null;
  alternative: Measure | null;
  quote: string | null;
  /** "amount": the recipe is vague. "confirm": a check still failed after the retries. */
  ask: "amount" | "confirm" | null;
  /** For "confirm": the rule that still fails, and which of the two options it is about. */
  doubt: { rule: Rule; about: "item" | "alternative" } | null;
  choiceOpen: boolean;
};
export type ServingRange = { min: number; max: number };
export type Draft = {
  source: string;
  title: string;
  servings: ServingRange | null;
  servingsAnswered: boolean;
  makes: string | null;
  items: Item[];
  missed: { id: string; quote: string }[];
  leftOut: LeftOut[];
  run: RunLog | null;
};
export type Question =
  | { kind: "amount" | "confirm" | "choice"; id: string; item: Item }
  | { kind: "missed"; id: string; quote: string }
  | { kind: "servings"; id: string; makes: string | null };

export function fromResult(source: string, result: ReadResult): Draft {
  return {
    source,
    title: result.title ?? "",
    servings: result.servings && { min: result.servings.min, max: result.servings.max },
    servingsAnswered: result.servings !== null,
    makes: result.makes,
    items: result.ingredients.map((row) => {
      const { id, name, amount, unit, note, alternative, why } = row;
      const ask = row.state === "ok" ? null : why === "amount_is_vague" ? "amount" : "confirm";
      // With the second option taken away nothing fails, so that option is the doubtful part.
      const about =
        alternative && checkIngredient(source, { ...row, alternative: null }).length === 0
          ? "alternative"
          : "item";
      return {
        id,
        name,
        amount,
        unit,
        note,
        alternative,
        ask,
        quote: findQuote(source, row.quote) ? row.quote : null,
        doubt: ask === "confirm" ? { rule: why as Rule, about } : null,
        choiceOpen: alternative !== null,
      };
    }),
    missed: result.missed,
    leftOut: result.leftOut,
    run: result.run,
  };
}

export const blankDraft = (source: string): Draft => ({
  source,
  title: "",
  servings: null,
  servingsAnswered: false,
  makes: null,
  items: [],
  missed: [],
  leftOut: [],
  run: null,
});

/** Flagged things first, then what the recipe never said, then choices. Nothing else is asked. */
export function questionsFor(draft: Draft): Question[] {
  return [
    ...draft.items.flatMap((item) =>
      item.ask ? [{ kind: item.ask, id: `ask-${item.id}`, item }] : [],
    ),
    ...draft.missed.map(({ id, quote }) => ({ kind: "missed" as const, id, quote })),
    ...(draft.servingsAnswered
      ? []
      : [{ kind: "servings" as const, id: "servings", makes: draft.makes }]),
    ...draft.items.flatMap((item) =>
      item.choiceOpen && !item.ask
        ? [{ kind: "choice" as const, id: `choice-${item.id}`, item }]
        : [],
    ),
  ];
}

export const settledItems = (draft: Draft) =>
  draft.items.filter((item) => !item.ask && !item.choiceOpen);

const patch = (draft: Draft, id: string, change: (item: Item) => Item): Draft => ({
  ...draft,
  items: draft.items.map((item) => (item.id === id ? change(item) : item)),
});

/** The writer's own word for the amount: "parmesan?? lots" gives "lots". */
export function vagueWord(item: Item): string | null {
  if (item.note) return item.note;
  const name = new Set(item.name.toLowerCase().split(/\s+/));
  const rest = (item.quote ?? "")
    .split(/[^\p{L}'-]+/u)
    .filter((word) => word && !name.has(word.toLowerCase()));
  return rest.join(" ") || null;
}

export const keepAsWritten = (draft: Draft, id: string) =>
  patch(draft, id, (item) => ({
    ...item,
    note: item.ask === "amount" ? vagueWord(item) : item.note,
    ask: null,
    doubt: null,
  }));

export const choose = (draft: Draft, id: string, pick: "original" | "alternative") =>
  patch(draft, id, (item) => {
    if (pick === "original" || !item.alternative) return { ...item, choiceOpen: false };
    const { name, amount, unit } = item;
    return { ...item, ...item.alternative, alternative: { name, amount, unit }, choiceOpen: false };
  });

export const dropAlternative = (draft: Draft, id: string) =>
  patch(draft, id, (item) => ({
    ...item,
    alternative: null,
    ask: null,
    doubt: null,
    choiceOpen: false,
  }));

export const setServings = (draft: Draft, servings: ServingRange | null): Draft => ({
  ...draft,
  servings,
  servingsAnswered: true,
});

export const editItem = (
  draft: Draft,
  id: string,
  change: Pick<Item, "name" | "amount" | "unit" | "note">,
) => patch(draft, id, (item) => ({ ...item, ...change, ask: null, doubt: null }));

export const removeItem = (draft: Draft, id: string): Draft => ({
  ...draft,
  items: draft.items.filter((item) => item.id !== id),
});

const newItem = (fields: Partial<Item>): Item => ({
  id: crypto.randomUUID(),
  name: "",
  amount: null,
  unit: null,
  note: null,
  alternative: null,
  quote: null,
  ask: null,
  doubt: null,
  choiceOpen: false,
  ...fields,
});

export const addItem = (
  draft: Draft,
  fields: Pick<Item, "name" | "amount" | "unit" | "note">,
): Draft => ({
  ...draft,
  items: [...draft.items, newItem(fields)],
});

export const skipMissed = (draft: Draft, id: string): Draft => ({
  ...draft,
  missed: draft.missed.filter((entry) => entry.id !== id),
});

export function addMissed(draft: Draft, id: string): Draft {
  const entry = draft.missed.find((candidate) => candidate.id === id);
  if (!entry) return draft;
  const first = quantitiesIn(entry.quote)[0];
  const name =
    entry.quote
      .slice(first?.end ?? 0)
      .replace(/^\s*(?:of\s+)?/i, "")
      .trim() || entry.quote;
  const item = newItem({
    name,
    amount: first?.value ?? null,
    unit: first?.unit ?? null,
    quote: entry.quote,
  });
  return skipMissed({ ...draft, items: [...draft.items, item] }, id);
}
