import type { ServingRange } from "@/intake/draft";
import { formatServings } from "@/intake/format";
import { Button, StepButton } from "./ui";

type Props = { servings: ServingRange | null; onChange: (servings: ServingRange) => void };

export function ServingsRow({ servings, onChange }: Props) {
  const row = "flex min-h-15 items-center justify-between gap-4 border-t border-line py-2";
  const set = (count: number) => onChange({ min: count, max: count });

  if (!servings) {
    return (
      <div className={`${row} text-xl font-medium`}>
        Serves
        <Button look="link" onClick={() => set(4)}>
          Add servings
        </Button>
      </div>
    );
  }

  // The first tap on a range like 6–8 picks one end of it.
  const { min, max } = servings;
  const isRange = min !== max;
  return (
    <div className={row} role="group" aria-label="Servings">
      <span aria-live="polite" className="text-xl font-medium tabular-nums">
        Serves {formatServings(servings)}
      </span>
      <span className="-mr-3.5 flex">
        <StepButton
          by={-1}
          label="Fewer servings"
          className="size-12"
          disabled={max <= 1}
          onClick={() => set(isRange ? min : min - 1)}
        />
        <StepButton
          by={1}
          label="More servings"
          className="size-12"
          disabled={min >= 100}
          onClick={() => set(isRange ? max : max + 1)}
        />
      </span>
    </div>
  );
}
