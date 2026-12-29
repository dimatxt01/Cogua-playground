"use client";
import { useState } from "react";
import type { Item } from "@/intake/draft";
import { formatAmount, formatMeasure, parseAmount } from "@/intake/format";
import { toUnit, UNITS } from "@/reader/units";
import { Button, Chevron, Sheet, SourceText } from "./ui";

type Fields = Pick<Item, "name" | "amount" | "unit" | "note">;
type Props = { item: Item | "new" | null; source: string; onClose: () => void; onSave: (fields: Fields) => void; onRemove: () => void; onSwap: () => void };

export function EditSheet({ item, ...props }: Props) {
  return (
    <Sheet open={item !== null} onClose={props.onClose} title={item === "new" ? "Add an ingredient" : "Edit ingredient"}>
      {item && <EditForm key={item === "new" ? "new" : item.id} item={item === "new" ? null : item} {...props} />}
    </Sheet>
  );
}

const FIELD = "mt-1.5 min-h-12 w-full rounded-control border-[1.5px] border-line bg-white px-3.5 aria-invalid:border-tomato";

function EditForm({ item, source, onSave, onRemove, onSwap }: Omit<Props, "item" | "onClose"> & { item: Item | null }) {
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item?.amount ? formatAmount(item.amount) : "");
  const [unit, setUnit] = useState((item?.unit && toUnit(item.unit)) || "");
  const [note, setNote] = useState(item?.note ?? "");
  const [tried, setTried] = useState(false);

  const value = parseAmount(amount);
  const badAmount = value === undefined;
  const badName = !name.trim();

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!badName && !badAmount) onSave({ name: name.trim(), amount: value, unit: unit || null, note: note.trim() || null });
      }}
    >
      <label className="block font-semibold">
        Ingredient
        <input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={tried && badName} autoCapitalize="none" className={`${FIELD} font-normal`} />
      </label>
      {tried && badName && <p role="alert" className="mt-1 text-tomato">Give it a name.</p>}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="block font-semibold">
          Amount
          <input value={amount} onChange={(event) => setAmount(event.target.value)} aria-invalid={tried && badAmount} autoFocus={item?.ask === "amount"} placeholder="None" className={`${FIELD} font-normal tabular-nums`} />
        </label>
        <label className="block font-semibold">
          Unit
          <span className="relative block">
            <select value={unit} onChange={(event) => setUnit(event.target.value)} className={`${FIELD} appearance-none pr-10 font-normal`}>
              <option value="">None</option>
              {UNITS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
            <Chevron className="pointer-events-none absolute right-3 bottom-3.5 size-5 text-soft" />
          </span>
        </label>
      </div>
      {tried && badAmount && <p role="alert" className="mt-1 text-tomato">Use a number, like 2 or 1 1/2. Leave it empty if there isn’t one.</p>}

      <label className="mt-4 block font-semibold">
        Note
        <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Diced, to taste…" autoCapitalize="none" className={`${FIELD} font-normal`} />
      </label>

      {item?.alternative && (
        <Button look="quiet" className="mt-3 -ml-4" onClick={onSwap}>
          Use {[formatMeasure(item.alternative), item.alternative.name].filter(Boolean).join(" ")} instead
        </Button>
      )}
      {item?.quote && (
        <div className="mt-4 max-h-40 overflow-y-auto rounded-control bg-enamel p-3.5">
          <SourceText source={source} quote={item.quote} />
        </div>
      )}
      {item && <Button look="danger" className="mt-2 w-full" onClick={onRemove}>Remove ingredient</Button>}
      <div className="sticky bottom-0 -mx-5 bg-linear-to-t from-white from-75% to-transparent px-5 pt-5">
        <Button type="submit" className="w-full text-lg">{item ? "Save changes" : "Add ingredient"}</Button>
      </div>
    </form>
  );
}
