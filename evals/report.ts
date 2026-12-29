import { formatCost } from "../src/reader/cost";
import type { ReadResult } from "../src/reader/run";
import type { Check } from "./score";

export type Scored = { id: string; run: number; result: ReadResult; checks: Check[] };
export type Baseline = {
  model: string;
  promptVersion: string;
  at: string;
  runs: number;
  recipes: Record<string, { costUsd: number; wording: number | null }>;
};

const mark = (pass: boolean) => (pass ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m");
const dim = (text: string) => `\x1b[2m${text}\x1b[0m`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
/** null when there is no wording to compare, as in a text that is not a recipe. */
function wordingShare(checks: Check[]): number | null {
  const wording = checks.filter((check) => check.level === "wording");
  return wording.length > 0 ? mean(wording.map((check) => Number(check.pass))) : null;
}

/** Prints one read. With several runs, items that passed are left out to keep it short. */
export function printRead({ id, run, result, checks }: Scored, runs: number): void {
  console.log(`\n${id}${runs > 1 ? `  run ${run}` : ""}`);

  for (const [item, itemChecks] of Map.groupBy(checks, (check) => check.item)) {
    const wrong = itemChecks.filter((check) => !check.pass);
    const passed = !wrong.some((check) => check.level === "must");
    if (runs > 1 && passed) continue;
    const flag = itemChecks.some((check) => check.flagged) ? "  (needs a look)" : "";
    console.log(`  ${mark(passed)} ${item}${flag}`);
    for (const check of wrong) {
      console.log(
        `      ${label(check)}: ${check.field}, got "${check.got}", want "${check.want}"`,
      );
    }
  }

  result.run.attempts.forEach((attempt, i) => {
    const { inputTokens, outputTokens, costUsd, ms, failed } = attempt;
    const kind = attempt.planted ? "planted answer" : attempt.kind;
    const tokens = `${inputTokens} in, ${outputTokens} out`;
    console.log(dim(`    ${i + 1}. ${kind}: ${tokens}, ${formatCost(costUsd)}, ${seconds(ms)}`));
    for (const { item, rule, message } of failed) {
      console.log(dim(`       checker: ${item}, ${rule}. ${message}`));
    }
  });
  console.log(`    cost ${formatCost(result.run.costUsd)}`);
}

function label(check: Check): string {
  if (check.level === "wording") return "wording";
  return check.flagged ? "wrong, flagged" : "WRONG, NOT FLAGGED";
}

/** Prints the totals. Returns true when every must-pass check passed. */
export function printSummary(scored: Scored[], ms: number): boolean {
  const checks = scored.flatMap((entry) => entry.checks);
  const must = checks.filter((check) => check.level === "must");
  const wrong = must.filter((check) => !check.pass);
  const notFlagged = wrong.filter((check) => !check.flagged).length;
  const attempts = scored.flatMap((entry) => entry.result.run.attempts);
  const calls = attempts.filter((attempt) => !attempt.planted).length;
  const total = attempts.reduce((sum, attempt) => sum + attempt.costUsd, 0);
  const perRecipe = formatCost(total / scored.length);

  console.log("\nSummary");
  console.log(
    `  ${mark(wrong.length === 0)} must pass    ${must.length - wrong.length} of ${must.length}`,
  );
  console.log(`  ${mark(notFlagged === 0)} wrong and not flagged  ${notFlagged}`);
  const wording = wordingShare(checks);
  if (wording !== null) console.log(`    wording      ${Math.round(wording * 100)}% match`);
  console.log(
    `    cost         ${formatCost(total)} total, ${perRecipe} per recipe, ${calls} AI calls for ${scored.length} reads`,
  );
  console.log(`    time         ${seconds(ms)}`);
  return wrong.length === 0;
}

/** Average cost and wording score per recipe, to save as a baseline or compare with one. */
export function averages(scored: Scored[]): Baseline["recipes"] {
  const byRecipe = [...Map.groupBy(scored, (entry) => entry.id)];
  return Object.fromEntries(
    byRecipe.map(([id, reads]) => [
      id,
      {
        costUsd: mean(reads.map((read) => read.result.run.costUsd)),
        wording: wordingShare(reads.flatMap((read) => read.checks)),
      },
    ]),
  );
}

export function printComparison(recipes: Baseline["recipes"], baseline: Baseline): void {
  const shared = Object.keys(recipes).filter((id) => baseline.recipes[id]);
  if (shared.length === 0) return;
  const average = (from: Baseline["recipes"], field: "costUsd" | "wording") =>
    mean(shared.map((id) => from[id]![field]).filter((value) => value !== null));
  const cost = average(recipes, "costUsd") / average(baseline.recipes, "costUsd");
  const points = Math.round(
    (average(recipes, "wording") - average(baseline.recipes, "wording")) * 100,
  );
  const change = `cost x${cost.toFixed(2)}, wording ${points >= 0 ? "+" : ""}${points} points`;
  console.log(`    vs baseline  ${baseline.model}, prompt ${baseline.promptVersion}: ${change}`);
}
