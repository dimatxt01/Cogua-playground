import { formatCost } from "@/reader/cost";
import type { Attempt, Failure, RunLog } from "@/reader/run";
import { capitalise, formatItem, formatServings } from "@/intake/format";
import { REASONS } from "@/intake/reasons";

/** The log of a read, for people: what failed at each step, what the AI had answered and the cost. */
export function HowItWasRead({ run }: { run: RunLog }) {
  return (
    <div>
      <p className="text-soft">
        Every amount, unit and quote is checked against your text by code. Anything that fails goes
        back to the AI, twice at most.
      </p>
      {run.attempts[0]?.planted && (
        <p className="mt-3 text-soft">
          This is the demo. The first answer is written by hand, and the spaghetti mistake is put
          back after every retry. The retries and their cost are real.
        </p>
      )}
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
                  <FailureLine
                    key={j}
                    failure={failure}
                    isLastTry={i === run.attempts.length - 1}
                  />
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

type FailureProps = { failure: Failure; isLastTry: boolean };

function FailureLine({ failure, isLastTry }: FailureProps) {
  const { item, rule, tried } = failure;
  const isAboutCall = rule === "no_answer" || rule === "unreadable_answer";
  const goesToPerson = rule === "amount_is_vague" || (isLastTry && !isAboutCall);
  const answered = answerInWords(rule, tried);
  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden
        className={`mt-[0.5em] size-2 shrink-0 rounded-full ${goesToPerson ? "bg-lemon" : "bg-tomato"}`}
      />
      <span>
        <strong className="font-medium">{capitalise(item)}</strong>: {REASONS[rule]}
        {goesToPerson && ", so we ask you"}
        {answered && <span className="block text-soft">The AI said {answered}</span>}
      </span>
    </li>
  );
}

/** "8 boxes spaghetti", or the quote when that is what was wrong. */
function answerInWords(rule: Failure["rule"], tried: Failure["tried"]): string | null {
  if (!tried || rule === "amount_is_vague" || rule === "ruled_out") return null;
  if ("leftOut" in tried) return `“${tried.leftOut.quote}”`;
  if ("servings" in tried) return tried.servings && `it serves ${formatServings(tried.servings)}`;
  if (rule === "quote_in_recipe" || rule === "quote_names_it") return `“${tried.quote}”`;
  if (tried.amount === null) return `${tried.name}, with no amount`;
  const { alternative } = tried;
  return formatItem(tried) + (alternative ? ` or ${formatItem(alternative)}` : "");
}
