/** Dollars per million tokens, from Anthropic's price list, checked 2026-12-29. Thinking is billed as output. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-6": { input: 4, output: 20 },
};

export type Usage = { inputTokens: number; outputTokens: number };

export const knownModels = Object.keys(PRICES);

export function costOf(model: string, usage: Usage): number {
  const price = PRICES[model];
  if (!price)
    throw new Error(
      `No price for "${model}". Add it to src/reader/cost.ts so the cost stays honest.`,
    );
  return (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1_000_000;
}

export function formatCost(usd: number): string {
  return usd === 0 ? "$0" : `$${usd.toFixed(usd < 0.01 ? 5 : 3)}`;
}
