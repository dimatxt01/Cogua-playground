import { formatCost } from "@/reader/cost";
import type { Attempt, Failure, RunLog } from "@/reader/run";
import { capitalise } from "@/intake/format";
import { REASONS } from "@/intake/reasons";

/** The run log in plain words: what failed, what was tried and what it cost. */
export function HowItWasRead({ run }: { run: RunLog }) {
  return (
    <div>
      <p className="text-soft">
        Every amount, unit and quote is checked against your text by code. Anything that fails goes
        back to the AI, twice at most.
      </p>
      <ol className="mt-5 space-y-5 border-t border-line pt-5">
        {run.attempts.map((attempt, i) => (
          <li key={i}>
            <h3 className="flex items-baseline justify-between gap-3 font-medium">
              {heading(attempt, i)}
              <span className="shrink-0 font-normal text-soft tabular-nums">
                {attempt.planted ? "No cost" : formatCost(attempt.costUsd)}
              </span>
            </h3>
            {attempt.failed.length === 0 ? (
              <p className="mt-1 text-soft">Everything checked out.</p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {attempt.failed.map((failure, j) => (
                  <FailureLine key={j} failure={failure} />
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-line pt-4 text-soft tabular-nums">
        <dt>Total cost</dt>
        <dd className="text-right font-medium text-cream">{formatCost(run.costUsd)}</dd>
        <dt>Time</dt>
        <dd className="text-right">{(run.ms / 1000).toFixed(1)} s</dd>
        <dt>Tokens in and out</dt>
        <dd className="text-right">
          {sum(run, "inputTokens")} and {sum(run, "outputTokens")}
        </dd>
        <dt>Model</dt>
        <dd className="text-right">{run.model}</dd>
        <dt>Prompt version</dt>
        <dd className="text-right">{run.promptVersion}</dd>
      </dl>
    </div>
  );
}

const sum = (run: RunLog, field: "inputTokens" | "outputTokens") =>
  run.attempts.reduce((total, attempt) => total + attempt[field], 0).toLocaleString("en");

function heading(attempt: Attempt, i: number): string {
  if (attempt.planted) return "First answer, with planted mistakes";
  return attempt.kind === "read" ? (i === 0 ? "First answer" : "Asked again") : `Retry ${i}`;
}

function FailureLine({ failure }: { failure: Failure }) {
  const forPerson = failure.rule === "amount_is_vague";
  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden
        className={`mt-[0.5em] size-2 shrink-0 rounded-full ${forPerson ? "bg-lemon" : "bg-tomato"}`}
      />
      <span>
        <strong className="font-medium">{capitalise(failure.item)}</strong>: {REASONS[failure.rule]}
        {forPerson && ", so we ask you"}
      </span>
    </li>
  );
}
