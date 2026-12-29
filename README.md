# Recipe reader

Paste a messy recipe, get it back clean. Claude Haiku reads it, normal code checks what it read, and the app only asks you about the parts it isn't sure of.

Live: https://recipe-reader-lovat.vercel.app. Add `?demo=checker` to watch the checker catch mistakes I planted.

## Run it

Needs Node 22 or newer.

```bash
npm install
cp .env.example .env.local   # put your Anthropic key in it
npm run dev
```

You can also paste a key in the app (key icon). Without any key the samples still open, with saved results.

```bash
npm run eval                                # the 3 recipes against the expected answers
npm run eval -- --all --runs 5              # 6 recipes, 5 times each
npm run eval -- --model claude-sonnet-5-6   # try another model
npm run eval -- --plant                     # start from a wrong answer, watch it get fixed
scripts/check.sh                            # tests and build, no AI, free
```

`RECIPE_MODEL` sets the model, in `.env.local` or in Vercel. If it's empty, or a model I have no price for, it uses Haiku.

## How it works

The reader is in `src/reader`:

1. `extract.ts` sends the recipe to Claude. Every ingredient comes back with a name, amount, unit, an alternative if there is one, and the exact words it came from.
2. `check.ts` checks the answer, no AI. Are those words really in the recipe? Is the number in them? Is it the right unit? Did it skip something?
3. `run.ts` sends back only what failed, with the error. Two retries max. If it's still wrong, it goes to "needs a look".

Every run logs what failed, what the AI answered, tokens and cost. It's in the app under "How this was read", in the server log, and in `logs/runs.jsonl` for evals.

The screens are in `src/components/intake`. Flagged items come first, one question at a time, and everything that's fine is folded up.

## Cost

About $0.0006 per recipe with Haiku. The most expensive one I saw was $0.0011. Sonnet got the same answers right for about $0.009, so I stayed with Haiku.

To cap the spend:

- max 6,000 characters in, 6,000 tokens out and 3 calls per recipe, so under 2 cents even if everything goes wrong
- 10 reads a minute per visitor
- a monthly limit on the Anthropic workspace. This is the one that really stops it, because the per-visitor count is in memory and every server has its own

Next I'd add a daily limit per user and a daily budget for the whole app. When it runs out, you can still type the recipe in yourself.

## What I was thinking

- It's not enough to check that the quote is real. The AI can copy the right words and still give a wrong number, so the number and unit have to be in the quote too.
- "parmesan?? lots" has no right answer. Retrying just pays the AI to guess, so I ask the person.
- A retry can only touch the rows that failed. Otherwise fixing one thing can break another.
- "Makes 12 pancakes" doesn't say how many people it's for, so the app asks.
- The number I care about most is wrong and not flagged. If it's flagged, it's one tap to fix. If it's not, you find out while cooking.
- The eval found bugs in my checker too, not only in the AI. It once flagged the parmesan because the next sentence said "but i cut it".

## What's missing

- 6 recipes is a small eval. I'd grow it from what people correct in the app.
- If the AI doesn't notice there was a choice ("or 1 1/2 tsp jarred"), the checker doesn't either.
- No photos or screenshots. I'd turn them into text first and let you fix that text, because the checker needs something to compare with.
- Recipes are saved in your browser. No accounts yet.

I built this with Claude Code. The launch plan is in [LAUNCH.md](LAUNCH.md).
