# Recipe reader

Paste a messy recipe, get clean data back. AI reads it, plain code checks every amount, unit and quote against the original text, and the screen asks only about what is still in doubt.

## Run it

```bash
npm install
cp .env.example .env.local   # add your Anthropic key, or paste one in the app (key icon)
npm run dev                  # http://localhost:3000, add ?demo=checker for planted mistakes
```

| Command | What it does |
|---|---|
| `npm run eval` | Runs the 3 recipes against my hand-written answers: right, wrong, cost |
| `npm run eval -- --all --runs 5` | Adds 3 recipes of my own and repeats each, since AI answers vary |
| `npm run eval -- --model claude-sonnet-5-6` | Tries another model against the saved baseline |
| `npm run eval -- --plant` | Plants a wrong first answer so you can watch the checker catch it |
| `scripts/check.sh` | Types, unit tests and build. Free, no AI |

The eval exits with an error on any must-pass miss, so it can block a model or prompt change.

## How it works

1. **Read** (`src/reader/extract.ts`): one call to Claude Haiku 5.5 with a fixed output shape.
2. **Check** (`src/reader/check.ts`): code, no AI. Is the quote in the recipe word for word? Is the amount written in that quote? Is the unit real, and the one next to that number? Was anything skipped?
3. **Retry** (`src/reader/run.ts`): only the failed items go back, with the error. Two retries at most, then "needs a look".
4. **Log**: what failed, what was tried, tokens, cost, model and prompt version. In `logs/runs.jsonl`, the server log, and "How this was read" in the app.

## Cost

| Model | Per recipe | Must-pass misses |
|---|---|---|
| **Haiku 5.5** (used) | **$0.0006** average, $0.0011 highest of 60 reads | 0 in the final 30-read run |
| Sonnet 5.6 | $0.009 average | 0 in 12 reads |

Same result for about a fifteenth of the price. 100,000 recipes would cost about $60.

**Capping spend, built:** 6,000 characters in, 6,000 tokens out, 3 calls per recipe (about 2 cents at the very worst), 10 reads a minute per visitor, and a hard monthly limit on the Anthropic workspace.
**Next:** a daily limit per user and a daily budget in a shared store. When it runs out, the app falls back to typing by hand.

## How I thought about it

- **Checking that the quote exists isn't enough.** A real quote can sit next to a wrong number, so the amount and unit must be in the quote too.
- **Vague is not wrong.** "Parmesan?? lots" goes straight to the user. Retrying would pay the AI to guess.
- **A retry can't break what passed.** Accepted rows are frozen, and a fix has to be about the row it fixes. If the retry itself fails, the first read is kept and the open items are flagged.
- **The number I watch is "wrong and not flagged".** A flagged mistake costs one tap. A silent one ruins dinner.
- **The prompt doesn't quote the test recipes,** but its examples do cover the same patterns. So a perfect score here is a floor, not proof, and real recipes come next.
- **"Makes 12 pancakes" is not servings,** so the app asks.
- The eval earned its place: it caught my own checker blaming the parmesan for the next sentence ("but i cut it").

## Limits, and what I'd do next

- Six recipes is a small eval. I'd grow it from real corrections: every edit a user makes is a labelled mistake.
- The checker can't catch a wrong reading that agrees with the text, such as a choice the AI didn't notice.
- The per-visitor limit is per server instance. The workspace limit is the real stop.
- Screenshots are next. I'd turn the picture into text and have the user confirm it first, because the checker needs real text to check against.
- Recipes are saved in the browser. No accounts or links yet.

**AI tools:** Claude Code to plan, build and test. Claude Haiku 5.5 inside the app.

The 10,000-user plan is in [LAUNCH.md](LAUNCH.md).
