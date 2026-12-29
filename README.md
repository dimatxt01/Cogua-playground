# Recipe reader

Turns a messy recipe into a clean list of ingredients. Claude Haiku reads the text, then normal code checks every amount and unit against it. If something is still unclear, the app asks you.

Live: https://recipe-reader-lovat.vercel.app

To see the checker work, add `?demo=checker` to the link and tap the extra button. It starts from an answer with mistakes I planted. Claude fixes most of them, but I put one back after every retry, so you also see it give up and ask you.

It happens without planting too. Paste `Omelette. baker's dozen eggs, 1 tbsp butter, salt to taste. Serves 6.` The AI usually says 13, but the text never does, so after two retries the app asks.

## Run it

Needs Node 22 or newer.

```bash
npm install
cp .env.example .env.local   # put your Anthropic key in it
npm run dev
```

You can also paste a key in the app (key icon). Without a key a read ends in an error, but the three sample recipes then let you open a saved result.

```bash
npm run eval                                # the 3 recipes from the brief against the expected answers
npm run eval -- --all --runs 5              # all 6 recipes, 5 times each, about 1.5 cents
npm run eval -- --model claude-sonnet-5-6   # try another model
npm run eval -- --plant                     # start from a wrong answer, watch it get fixed
npm test                                    # no AI, free
scripts/check.sh                            # tests, types and build
npm run format                              # Prettier
```

`RECIPE_MODEL` sets the model. If it's empty, or a model I have no price for, it uses Haiku. On Vercel, set `ANTHROPIC_API_KEY` and `RECIPE_MODEL` in the project settings.

## How it works

1. Claude returns every ingredient with a name, an amount, a unit, an alternative if there is one, and the exact words it came from.
2. The checker compares that with the recipe. The words have to be there, and the number has to be in those words with the right unit next to it. An amount that no ingredient uses counts as skipped.
3. Only what failed goes back to Claude, together with the error. Two retries max. If it's still wrong, it goes to "needs a look".

On the review screen those come first, one question at a time. Everything that's fine is folded up.

Every run logs what failed, what the AI had answered, tokens and cost. In the app it's under "How this was read". It also goes to the server log, or to `logs/runs.jsonl` for evals.

## Where things are

```
src/reader               reading and checking, no UI
  run.ts                 start here: read, check, retry, flag
  claude.ts              the only file that calls the AI
  prompt.ts              what we tell it
  check.ts, missed.ts    the rules
  fixes.ts               puts the fixes from a retry into the answer
  cost.ts                price per model
src/app/api/read         the endpoint, streams progress to the screen
src/intake               what the review screen keeps track of, saving, formatting
src/components/intake    the screens
evals                    recipes, expected answers, scoring
```

To add a rule, add its name and its check in `check.ts`, and its wording for the user in `src/intake/reasons.ts`. TypeScript complains if you forget the wording.

To add a recipe to the eval, put the text in `evals/recipes/<name>.txt`, the right answer in `evals/expected/<name>.json`, and the name in `EXTRA` in `evals/run.ts`.

## Cost

About $0.0006 per recipe with Haiku. With both retries the most I saw was $0.0016. Sonnet got the same answers right for about $0.009, so I stayed with Haiku.

To cap the spend:

- max 6,000 characters in, 6,000 tokens out and 3 answers per recipe. With Haiku that's under 2 cents even if everything goes wrong. Sonnet costs 20 times more, so there it could reach about 30 cents
- 10 reads a minute per visitor
- a monthly limit on the Anthropic workspace. This is the one that really stops it, because the per-visitor count is in memory and every server has its own

Next I'd add a daily limit per user and a daily budget for the whole app. When it runs out, you can still type the recipe in yourself.

## What I was thinking

- Checking that the quote is real is not enough. The AI can copy the right words and still give a wrong number, so the number and unit have to be in the quote too.
- "parmesan?? lots" has no right answer. A retry would only pay the AI to guess, so I ask the person.
- A retry can only touch the rows that failed. Otherwise fixing one thing can break another.
- "Makes 12 pancakes" doesn't say how many people it's for, so the app asks.
- The number I watch is how many mistakes were not flagged. A flagged one takes a tap to fix, but nobody goes looking for the others.
- The eval found bugs in my checker as well. It once flagged the parmesan because the next sentence said "but i cut it".

## What's missing

- 6 recipes is a small eval. I'd grow it from what people correct in the app.
- If the AI misses a choice but quotes the whole line ("3 cloves garlic or 1 1/2 tsp jarred"), the checker lets it through. It only notices when the quote stops before the second option.
- The checker can't tell which number is whose if the AI puts two ingredients in one quote. And if a recipe says "1 tsp salt" twice, for the dough and the sauce, it takes the second one for a repeat.
- No photos or screenshots. I'd turn them into text first and let you fix that text, because the checker needs something to compare with.
- Recipes are saved in your browser, the last 20. No accounts yet.

I built this with Claude Code. The launch plan is in [LAUNCH.md](LAUNCH.md).
