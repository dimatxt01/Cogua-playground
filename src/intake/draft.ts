import { checkIngredient, type Rule } from "@/reader/check";
import { quantitiesIn } from "@/reader/quantities";
import { findQuote } from "@/reader/quote";
import type { ReadResult, Row, RunLog } from "@/reader/run";
import type { LeftOut, Measure } from "@/reader/schema";

/** The recipe while someone reviews it. Functions that change it return a new draft. */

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
    items: result.ingredients.map((row) => toItem(source, row)),
    missed: result.missed,
    leftOut: result.leftOut,
    run: result.run,
  };
}

function toItem(source: string, row: Row): Item {
  const { id, name, amount, unit, note, alternative, why } = row;
  const isVague = why === "amount_is_vague";
  const doubt = why && !isVague ? { rule: why, about: doubtfulPart(source, row) } : null;
  return {
    id,
    name,
    amount,
    unit,
    note,
    alternative,
    quote: findQuote(source, row.quote) ? row.quote : null,
    ask: isVague ? "amount" : doubt && "confirm",
    doubt,
    choiceOpen: alternative !== null,
  };
}

/** If the row passes without its second option, that option is the doubtful part. */
function doubtfulPart(source: string, row: Row): "item" | "alternative" {
  if (!row.alternative) return "item";
  const withoutOption = checkIngredient(source, { ...row, alternative: null });
  return withoutOption.length === 0 ? "alternative" : "item";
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

/** Flagged items first, then missing servings, then choices. */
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

const changeItem = (draft: Draft, id: string, change: (item: Item) => Item): Draft => ({
  ...draft,
  items: draft.items.map((item) => (item.id === id ? change(item) : item)),
});

/** How the recipe put it: "parmesan?? lots" gives "lots". */
export function vagueWord(item: Item): string | null {
  if (item.note) return item.note;
  const name = new Set(item.name.toLowerCase().split(/\s+/));
  const rest = (item.quote ?? "")
    .split(/[^\p{L}'-]+/u)
    .filter((word) => word && !name.has(word.toLowerCase()));
  return rest.join(" ") || null;
}

export const keepAsWritten = (draft: Draft, id: string) =>
  changeItem(draft, id, (item) => ({
    ...item,
    note: item.ask === "amount" ? vagueWord(item) : item.note,
    ask: null,
    doubt: null,
  }));

export const choose = (draft: Draft, id: string, pick: "original" | "alternative") =>
  changeItem(draft, id, (item) => {
    if (pick === "original" || !item.alternative) return { ...item, choiceOpen: false };
    const { name, amount, unit } = item;
    return { ...item, ...item.alternative, alternative: { name, amount, unit }, choiceOpen: false };
  });

export const dropAlternative = (draft: Draft, id: string) =>
  changeItem(draft, id, (item) => ({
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
) => changeItem(draft, id, (item) => ({ ...item, ...change, ask: null, doubt: null }));

export const removeItem = (draft: Draft, id: string): Draft => ({
  ...draft,
  items: draft.items.filter((item) => item.id !== id),
});

/** Not crypto.randomUUID, which is missing when a phone opens the dev server over plain http. */
export const newId = () => `${Date.now()}-${Math.random()}`;

const newItem = (fields: Partial<Item>): Item => ({
  id: newId(),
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
