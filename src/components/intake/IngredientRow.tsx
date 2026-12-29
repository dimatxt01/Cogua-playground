import type { Item } from "@/intake/draft";
import { capitalise, formatMeasure } from "@/intake/format";

type Props = { item: Pick<Item, "name" | "amount" | "unit" | "note">; editable?: boolean };

/** Name and note on the left, amount on the right. Without an amount, the note goes there instead. */
export function IngredientRow({ item, editable = false }: Props) {
  const amount = formatMeasure(item) || capitalise(item.note ?? "any amount");
  const underline = editable ? "underline decoration-edge underline-offset-[0.3em]" : "";
  return (
    <>
      <span>
        {capitalise(item.name)}
        {item.note && item.amount !== null && (
          <span className="block text-base text-faint">{item.note}</span>
        )}
      </span>
      <span className={`shrink-0 text-right text-soft tabular-nums ${underline}`}>{amount}</span>
    </>
  );
}
