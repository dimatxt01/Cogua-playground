/**
 * Reads recipes with the real AI and compares the results with the answers in evals/expected.
 *
 *   npm run eval                       the 3 recipes from the brief
 *   npm run eval -- --all              all 6
 *   npm run eval -- --runs 5           repeat each one, since AI answers vary
 *   npm run eval -- --model <id>       try another model
 *   npm run eval -- --plant            start from a wrong answer and watch the checker fix it
 *   npm run eval -- --save-baseline    save this run as the one to compare with
 *   npm run eval -- --save-samples     save these results for the app to show without a key
 *
 * Exits with an error if a must-pass check fails.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { askClaude } from "../src/reader/claude";
import { knownModels } from "../src/reader/cost";
import { asReadError } from "../src/reader/errors";
import { modelFromEnv } from "../src/reader/model";
import { PROMPT_VERSION } from "../src/reader/prompt";
import { readRecipe } from "../src/reader/run";
import { PLANTED_ANSWER, PLANTED_SAMPLE_ID } from "../src/samples/planted";
import {
  averages,
  type Baseline,
  printComparison,
  printRead,
  printSummary,
  type Scored,
} from "./report";
import { type Expected, score } from "./score";

const BRIEF = ["1-chili", "2-pancakes", "3-pasta"];
const EXTRA = ["4-cornbread", "5-not-a-recipe", "6-injection"];
const AT_ONCE = 6;
const BASELINE = "evals/baseline.json";
const SAVED_SAMPLES = "src/samples/saved.json";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const { values: flags } = parseArgs({
  options: {
    model: { type: "string", default: modelFromEnv() },
    runs: { type: "string", default: "1" },
    all: { type: "boolean", default: false },
    plant: { type: "boolean", default: false },
    "save-baseline": { type: "boolean", default: false },
    "save-samples": { type: "boolean", default: false },
  },
});
const { model } = flags;
const runs = Number(flags.runs);
if (!Number.isInteger(runs) || runs < 1) fail(`--runs must be a whole number, got "${flags.runs}"`);
if (!knownModels.includes(model))
  fail(`Unknown model "${model}". Known: ${knownModels.join(", ")}`);
if (!process.env.ANTHROPIC_API_KEY) fail("Add ANTHROPIC_API_KEY to .env.local. See .env.example.");

const started = performance.now();
const ask = askClaude(process.env.ANTHROPIC_API_KEY, model);
const ids = flags.plant ? [PLANTED_SAMPLE_ID] : flags.all ? [...BRIEF, ...EXTRA] : BRIEF;
const jobs = ids.flatMap((id) => Array.from({ length: runs }, (_, i) => ({ id, run: i + 1 })));

console.log(`\nModel ${model}, prompt ${PROMPT_VERSION}, ${runs} run${runs > 1 ? "s" : ""} each`);
mkdirSync("logs", { recursive: true });
const reads = await runAll(jobs, AT_ONCE, readAndScore);
const scored = reads.filter((read) => read !== null);
if (scored.length === 0) fail("\nNo recipe could be read.\n");

for (const read of scored) printRead(read, runs);
const passed = printSummary(scored, performance.now() - started);
const recipes = averages(scored);
if (!flags.plant && existsSync(BASELINE)) {
  printComparison(recipes, JSON.parse(readFileSync(BASELINE, "utf8")) as Baseline);
}

if (scored.length < reads.length)
  fail(`\nFailed: ${reads.length - scored.length} reads gave no result.\n`);
if (!passed) fail("\nFailed: a must-pass check is wrong. Don't ship this model or prompt.\n");
if (flags["save-baseline"]) {
  const at = new Date().toISOString();
  save(BASELINE, { model, promptVersion: PROMPT_VERSION, at, runs, recipes } satisfies Baseline);
}
if (flags["save-samples"]) {
  const samples = scored.filter(({ id }) => BRIEF.includes(id));
  save(SAVED_SAMPLES, Object.fromEntries(samples.map(({ id, result }) => [id, result])));
}

/** null when the read failed. It is still logged, because it may have cost something. */
async function readAndScore({ id, run }: { id: string; run: number }): Promise<Scored | null> {
  const text = readFileSync(`evals/recipes/${id}.txt`, "utf8").trim();
  const expected = JSON.parse(readFileSync(`evals/expected/${id}.json`, "utf8")) as Expected;
  const plantedAnswer = flags.plant ? PLANTED_ANSWER : undefined;
  try {
    const result = await readRecipe(text, { ask, model, plantedAnswer });
    log({ recipe: id, ...result.run });
    return { id, run, result, checks: score(expected, result) };
  } catch (error) {
    const { message, attempts } = asReadError(error);
    log({ recipe: id, model, error: message, attempts });
    console.error(`${id}  run ${run}: no result, ${message}`);
    return null;
  }
}

function log(entry: object): void {
  appendFileSync("logs/runs.jsonl", `${JSON.stringify(entry)}\n`);
}

/** Runs a few jobs at a time and returns the results in the original order. */
async function runAll<T, R>(jobs: T[], limit: number, work: (job: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const queue = jobs.entries();
  const worker = async () => {
    for (const [i, job] of queue) results[i] = await work(job);
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

function save(path: string, content: unknown): void {
  writeFileSync(path, `${JSON.stringify(content, null, 2)}\n`);
  console.log(`\nSaved ${path}`);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
