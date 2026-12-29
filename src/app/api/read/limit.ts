const WINDOW_MS = 60_000;
const READS_PER_WINDOW = 10;
const MAX_TRACKED = 5_000;

const recent = new Map<string, number[]>();

/**
 * Up to 10 reads a minute per visitor. The counts are in memory, so each server instance has its own.
 * What really caps spending is the limit on the Anthropic workspace.
 */
export function allowRead(visitor: string, now = Date.now()): boolean {
  const reads = (recent.get(visitor) ?? []).filter((at) => now - at < WINDOW_MS);
  if (reads.length >= READS_PER_WINDOW) return false;
  if (recent.size >= MAX_TRACKED) recent.clear();
  recent.set(visitor, [...reads, now]);
  return true;
}
