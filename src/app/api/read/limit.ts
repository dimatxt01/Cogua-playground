const WINDOW_MS = 60_000;
const READS_PER_WINDOW = 10;
const MAX_TRACKED = 5_000;

const recent = new Map<string, number[]>();

/**
 * Slows down one visitor hammering the shared key. It lives in memory, so each server instance counts
 * separately. The hard stop is the spend limit on the Anthropic workspace, not this.
 */
export function allowRead(visitor: string, now = Date.now()): boolean {
  const reads = (recent.get(visitor) ?? []).filter((at) => now - at < WINDOW_MS);
  if (reads.length >= READS_PER_WINDOW) return false;
  if (recent.size >= MAX_TRACKED) recent.clear();
  recent.set(visitor, [...reads, now]);
  return true;
}
