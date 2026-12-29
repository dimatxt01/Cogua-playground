"use client";
import { useState } from "react";
import type { Item } from "@/intake/draft";
import { formatAmount, formatMeasure, parseAmount, stepAmount } from "@/intake/format";
import { toUnit, UNITS } from "@/reader/units";
import { Button, Chevron, Minus, Plus, Sheet } from "./ui";

type Fields = Pick<Item, "name" | "amount" | "unit" | "note">;
type Props = {
  item: Item | "new" | null;
  onClose: () => void;
  onSave: (fields: Fields) => void;
  onRemove: () => void;
  onSwap: () => void;
};

export function EditSheet({ item, ...props }: Props) {
  return (
    <Sheet
      open={item !== null}
      onClose={props.onClose}
      title={item === "new" ? "Add an ingredient" : "Edit ingredient"}
      hideTitle
    >
      {item && (
        <EditForm
          key={item === "new" ? "new" : item.id}
          item={item === "new" ? null : item}
          {...props}
        />
      )}
    </Sheet>
  );
}

const ROW = "flex min-h-14 items-center justify-between gap-4 border-t border-line";
const ROUND =
  "grid size-15 shrink-0 place-items-center rounded-full border border-edge hover:border-lemon hover:text-lemon active:border-lemon active:text-lemon";

function EditForm({
  item,
  onSave,
  onRemove,
  onSwap,
}: Omit<Props, "item" | "onClose"> & { item: Item | null }) {
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item?.amount ? formatAmount(item.amount) : "");
  const [unit, setUnit] = useState((item?.unit && toUnit(item.unit)) || "");
  const [note, setNote] = useState(item?.note ?? "");
  const [tried, setTried] = useState(false);

  const value = parseAmount(amount);
  const badAmount = value === undefined;
  const badName = !name.trim();
  const nudge = (by: 1 | -1) => {
    const next = stepAmount(value ?? null, unit || null, by);
    setAmount(next === null ? "" : formatAmount(next));
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!badName && !badAmount)
          onSave({
            name: name.trim(),
            amount: value,
            unit: unit || null,
            note: note.trim() || null,
          });
      }}
    >
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="Ingredient"
        aria-invalid={tried && badName}
        placeholder="Ingredient"
        autoCapitalize="none"
        className="headline h-12 w-full bg-transparent text-[2rem]"
      />
      {tried && badName && (
        <p role="alert" className="text-tomato">
          Give it a name.
        </p>
      )}
      {item?.quote && (
        <p className="mt-2 max-h-36 overflow-y-auto rounded-control bg-night px-4.5 py-4 text-button leading-7">
          “{item.quote}”
        </p>
      )}

      <div className="my-4 flex items-center justify-between gap-2">
        <button type="button" className={ROUND} aria-label="Less" onClick={() => nudge(-1)}>
          <Minus className="size-6" />
        </button>
        <input
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          aria-label="Amount"
          aria-invalid={tried && badAmount}
          placeholder="–"
          autoComplete="off"
          className="headline h-21 w-full min-w-0 bg-transparent text-center text-[4rem] leading-none"
        />
        <button type="button" className={ROUND} aria-label="More" onClick={() => nudge(1)}>
          <Plus className="size-6" />
        </button>
      </div>
      {tried && badAmount && (
        <p role="alert" className="mb-4 text-center text-tomato">
          Use a number, like 2 or 1 1/2. Leave it empty if there isn’t one.
        </p>
      )}

      <label className={ROW}>
        Unit
        <span className="relative">
          <select
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
            className="h-12 appearance-none bg-transparent pr-8 pl-4 text-right text-soft [text-align-last:right]"
          >
            <option value="">None</option>
            {UNITS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <Chevron className="pointer-events-none absolute top-3.5 right-0 size-5 text-soft" />
        </span>
      </label>
      <label className={ROW}>
        Note
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Diced, to taste…"
          autoCapitalize="none"
          className="h-12 w-full min-w-0 bg-transparent text-right text-soft"
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-line pt-1">
        {item?.alternative && (
          <Button look="link" onClick={onSwap}>
            Use {[formatMeasure(item.alternative), item.alternative.name].filter(Boolean).join(" ")}
          </Button>
        )}
        {item && (
          <Button look="link" className="text-tomato" onClick={onRemove}>
            Remove ingredient
          </Button>
        )}
      </div>
      <div className="sticky bottom-0 bg-panel pt-3">
        <Button type="submit" className="w-full">
          {item ? "Save changes" : "Add ingredient"}
        </Button>
      </div>
    </form>
  );
}
