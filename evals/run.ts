/**
 * Runs recipes through the real AI and the real checker, then compares the result with hand-written answers.
 *
 *   npm run eval                          the 3 recipes from the brief
 *   npm run eval -- --all                 plus 3 of our own that the prompt was not written for
 *   npm run eval -- --runs 5              repeat each one, because AI answers vary
 *   npm run eval -- --model <id>          try another model against the saved baseline
 *   npm run eval -- --plant               show the checker catching planted mistakes
 *   npm run eval -- --save-baseline       keep this run as the one to beat
 *
 * Exits with an error if any must-pass check fails, so it can gate a model or prompt change.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { formatCost, knownModels } from "../src/reader/cost";
import { askClaude, DEFAULT_MODEL } from "../src/reader/extract";
import { PROMPT_VERSION } from "../src/reader/prompt";
import { type ReadResult, readRecipe } from "../src/reader/run";
import { PLANTED_ANSWER, PLANTED_SAMPLE_ID } from "../src/samples/planted";
import { type Check, type Expected, score } from "./score";

const BRIEF = ["1-chili", "2-pancakes", "3-pasta"];
const OURS = ["4-cornbread", "5-not-a-recipe", "6-injection"];
/** Reads don't depend on each other, so they run side by side. Low enough to stay clear of API rate limits. */
const AT_ONCE = 6;
const BASELINE = "evals/baseline.json";
const SAVED_SAMPLES = "src/samples/saved.json";

const { values: flags } = parseArgs({
  options: {
    model: { type: "string", default: DEFAULT_MODEL },
    runs: { type: "string", default: "1" },
    all: { type: "boolean", default: false },
    plant: { type: "boolean", default: false },
    "save-baseline": { type: "boolean", default: false },
    "save-samples": { type: "boolean", default: false },
  },
});
const runs = Number(flags.runs);
if (!Number.isInteger(runs) || runs < 1) fail(`--runs must be a whole number, got "${flags.runs}"`);
if (!knownModels.includes(flags.model))
  fail(`Unknown model "${flags.model}". Known: ${knownModels.join(", ")}`);
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.ANTHROPIC_API_KEY)
  fail("Add ANTHROPIC_API_KEY to .env.local first. See .env.example.");

type Scored = { id: string; result: ReadResult; checks: Check[] };
type Baseline = {
  model: string;
  promptVersion: string;
  at: string;
  runs: number;
  recipes: Record<string, { costUsd: number; wording: number }>;
};

const mark = (pass: boolean) => (pass ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m");
const dim = (text: string) => `\x1b[2m${text}\x1b[0m`;
const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
const share = (checks: Check[]) => mean(checks.map((check) => Number(check.pass)));

const ids = flags.plant ? [PLANTED_SAMPLE_ID] : flags.all ? [...BRIEF, ...OURS] : BRIEF;
const ask = askClaude(process.env.ANTHROPIC_API_KEY, flags.model);
const started = performance.now();

console.log(
  `\nModel ${flags.model}, prompt ${PROMPT_VERSION}, ${runs} run${runs > 1 ? "s" : ""} each`,
);
const jobs = ids.flatMap((id) => Array.from({ length: runs }, (_, i) => ({ id, run: i + 1 })));
const scored = await runAll(jobs, AT_ONCE, async ({ id }): Promise<Scored> => {
  const text = readFileSync(`evals/recipes/${id}.txt`, "utf8").trim();
  const expected = JSON.parse(readFileSync(`evals/expected/${id}.json`, "utf8")) as Expected;
  const result = await readRecipe(text, {
    ask,
    model: flags.model,
    ...(flags.plant && { plantedAnswer: PLANTED_ANSWER }),
  });
  return { id, result, checks: score(expected, result) };
});
mkdirSync("logs", { recursive: true });
appendFileSync(
  "logs/runs.jsonl",
  scored.map(({ id, result }) => `${JSON.stringify({ recipe: id, ...result.run })}\n`).join(""),
);
scored.forEach((entry, i) => print(entry, jobs[i]!.run));
summarise();

/** Runs every job, a few at a time, and returns the results in the original order. */
async function runAll<T, R>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  const queue = items.entries();
  const worker = async () => {
    for (const [i, item] of queue) results[i] = await work(item);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function print({ id, result, checks }: Scored, run: number): void {
  console.log(`\n${id}${runs > 1 ? `  run ${run}` : ""}`);
  const items = Map.groupBy(checks, (check) => check.item);
  for (const [item, fields] of items) {
    const wrong = fields.filter((check) => !check.pass);
    const mustFail = wrong.some((check) => check.level === "must");
    if (runs > 1 && !mustFail) continue;
    const row = result.ingredients.find((ingredient) => ingredient.name.toLowerCase() === item);
    console.log(
      `  ${mark(!mustFail)} ${item}${row?.state === "needs_look" ? "  (needs a look)" : ""}`,
    );
    for (const check of wrong) {
      const label =
        check.level === "wording"
          ? "wording"
          : check.flagged
            ? "wrong, flagged"
            : "WRONG, NOT FLAGGED";
      console.log(`      ${label}: ${check.field}, got "${check.got}", want "${check.want}"`);
    }
  }
  result.run.attempts.forEach((attempt, i) => {
    const title = attempt.planted ? "planted answer" : attempt.kind;
    console.log(
      dim(
        `    ${i + 1}. ${title}: ${attempt.inputTokens} in, ${attempt.outputTokens} out, ${formatCost(attempt.costUsd)}, ${(attempt.ms / 1000).toFixed(1)}s`,
      ),
    );
    for (const failure of attempt.failed)
      console.log(dim(`       checker: ${failure.item}, ${failure.rule}. ${failure.message}`));
  });
  console.log(`    cost ${formatCost(result.run.costUsd)}`);
}

function summarise(): void {
  const checks = scored.flatMap((entry) => entry.checks);
  const must = checks.filter((check) => check.level === "must");
  const wrong = must.filter((check) => !check.pass);
  const silent = wrong.filter((check) => !check.flagged);
  const wording = checks.filter((check) => check.level === "wording");
  const total = scored.reduce((sum, entry) => sum + entry.result.run.costUsd, 0);
  const calls = scored
    .flatMap((entry) => entry.result.run.attempts)
    .filter((attempt) => !attempt.planted).length;

  console.log("\nSummary");
  console.log(
    `  ${mark(wrong.length === 0)} must pass    ${must.length - wrong.length} of ${must.length}`,
  );
  console.log(`  ${mark(silent.length === 0)} wrong and not flagged  ${silent.length}`);
  console.log(`    wording      ${Math.round(share(wording) * 100)}% match`);
  console.log(
    `    cost         ${formatCost(total)} total, ${formatCost(total / scored.length)} per recipe, ${calls} AI calls for ${scored.length} reads`,
  );
  console.log(`    time         ${((performance.now() - started) / 1000).toFixed(0)}s`);

  const recipes = Object.fromEntries(
    [...Map.groupBy(scored, (entry) => entry.id)].map(([id, entries]) => [
      id,
      {
        costUsd: mean(entries.map((entry) => entry.result.run.costUsd)),
        wording: share(
          entries.flatMap((entry) => entry.checks).filter((check) => check.level === "wording"),
        ),
      },
    ]),
  );
  if (!flags.plant) compare(recipes);

  if (wrong.length > 0) {
    console.log("\nFailed: a must-pass check is wrong. Do not ship this model or prompt.\n");
    process.exitCode = 1;
    return;
  }
  if (flags["save-baseline"]) {
    const baseline: Baseline = {
      model: flags.model,
      promptVersion: PROMPT_VERSION,
      at: new Date().toISOString(),
      runs,
      recipes,
    };
    writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);
    console.log(`\nSaved ${BASELINE}`);
  }
  if (flags["save-samples"]) {
    const saved = Object.fromEntries(
      scored.filter((entry) => BRIEF.includes(entry.id)).map((entry) => [entry.id, entry.result]),
    );
    writeFileSync(SAVED_SAMPLES, `${JSON.stringify(saved, null, 2)}\n`);
    console.log(`\nSaved ${SAVED_SAMPLES}`);
  }
  console.log("");
}

function compare(recipes: Baseline["recipes"]): void {
  if (!existsSync(BASELINE)) return;
  const baseline = JSON.parse(readFileSync(BASELINE, "utf8")) as Baseline;
  const shared = Object.keys(recipes).filter((id) => baseline.recipes[id]);
  if (shared.length === 0) return;
  const cost =
    mean(shared.map((id) => recipes[id]!.costUsd)) /
    mean(shared.map((id) => baseline.recipes[id]!.costUsd));
  const wording =
    mean(shared.map((id) => recipes[id]!.wording)) -
    mean(shared.map((id) => baseline.recipes[id]!.wording));
  console.log(
    `    vs baseline  ${baseline.model}, prompt ${baseline.promptVersion}: cost x${cost.toFixed(2)}, wording ${wording >= 0 ? "+" : ""}${Math.round(wording * 100)} points`,
  );
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
