import { formatCost } from "@/reader/cost";
import type { Rule } from "@/reader/check";
import type { Attempt, Failure, RunLog } from "@/reader/run";
import { capitalise } from "@/intake/format";

const PLAIN: Record<Rule | "unreadable_answer", string> = {
  amount_is_number: "the amount wasn’t a number",
  amount_in_quote: "the amount didn’t match your text",
  amount_is_vague: "your recipe gives no real amount",
  unit_is_real: "the unit isn’t a real one",
  unit_matches: "the unit didn’t match your text",
  quote_in_recipe: "the quoted words aren’t in your recipe",
  quote_names_it: "the quoted words were about something else",
  ruled_out: "your recipe says not to use it",
  exact_amount_given: "your recipe gives a more exact amount",
  alternative_is_offered: "your recipe doesn’t offer a choice",
  alternative_names_it: "the second option lost part of its name",
  left_out_has_reason: "nothing says to leave it out",
  servings_are_people: "that was how much it makes, not who it serves",
  servings_in_recipe: "the servings didn’t match your text",
  servings_skipped: "the servings were skipped",
  text_skipped: "this was skipped",
  unreadable_answer: "the answer came back unusable",
};

/** The run log in plain words: what failed, what was tried and what it cost. */
export function HowItWasRead({ run }: { run: RunLog }) {
  return (
    <div>
      <p className="text-soft">Every amount, unit and quote is checked against your text by code. Anything that fails goes back to the AI, twice at most.</p>
      <ol className="mt-5 space-y-5">
        {run.attempts.map((attempt, i) => (
          <li key={i}>
            <h3 className="flex items-baseline justify-between gap-3 font-bold">
              {heading(attempt, i)}
              <span className="font-normal text-soft tabular-nums">{attempt.planted ? "No cost" : formatCost(attempt.costUsd)}</span>
            </h3>
            {attempt.failed.length === 0 ? (
              <p className="mt-1 text-herb">Everything checked out.</p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">{attempt.failed.map((failure, j) => <FailureLine key={j} failure={failure} />)}</ul>
            )}
          </li>
        ))}
      </ol>
      <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-line pt-4 text-soft tabular-nums">
        <dt>Total cost</dt><dd className="text-right font-bold text-ink">{formatCost(run.costUsd)}</dd>
        <dt>Time</dt><dd className="text-right">{(run.ms / 1000).toFixed(1)} s</dd>
        <dt>Tokens in and out</dt><dd className="text-right">{sum(run, "inputTokens")} and {sum(run, "outputTokens")}</dd>
        <dt>Model</dt><dd className="text-right">{run.model}</dd>
        <dt>Prompt version</dt><dd className="text-right">{run.promptVersion}</dd>
      </dl>
    </div>
  );
}

const sum = (run: RunLog, field: "inputTokens" | "outputTokens") => run.attempts.reduce((total, attempt) => total + attempt[field], 0).toLocaleString("en");

function heading(attempt: Attempt, i: number): string {
  if (attempt.planted) return "First answer, with planted mistakes";
  return attempt.kind === "read" ? (i === 0 ? "First answer" : "Asked again") : `Retry ${i}`;
}

function FailureLine({ failure }: { failure: Failure }) {
  const forPerson = failure.rule === "amount_is_vague";
  return (
    <li className="flex gap-2.5">
      <span aria-hidden className={`mt-[0.5em] size-2 shrink-0 rounded-full ${forPerson ? "bg-butter" : "bg-tomato"}`} />
      <span><strong className="font-semibold">{capitalise(failure.item)}</strong>: {PLAIN[failure.rule]}{forPerson && ", so we ask you"}</span>
    </li>
  );
}
