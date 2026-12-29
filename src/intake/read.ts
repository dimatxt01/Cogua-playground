import type { ReadErrorCode } from "@/reader/errors";
import type { Progress, ReadResult } from "@/reader/run";
import { KEY_HEADER, type ReadEvent } from "./protocol";

export type ReadOutcome =
  { ok: true; result: ReadResult } | { ok: false; code: ReadErrorCode | "offline" };

type Options = {
  text: string;
  planted: boolean;
  ownKey: string | null;
  signal: AbortSignal;
  onProgress: (progress: Progress) => void;
};

/** Calls the reader and reports real progress as it streams in. Throws only when cancelled. */
export async function readRecipeText({
  text,
  planted,
  ownKey,
  signal,
  onProgress,
}: Options): Promise<ReadOutcome> {
  try {
    const response = await fetch("/api/read", {
      method: "POST",
      headers: { "content-type": "application/json", ...(ownKey && { [KEY_HEADER]: ownKey }) },
      body: JSON.stringify({ text, planted }),
      signal,
    });
    if (!response.body) return { ok: false, code: "down" };

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      buffer += value ?? "";
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as ReadEvent;
        if (event.type === "progress") onProgress(event.progress);
        if (event.type === "result") return { ok: true, result: event.result };
        if (event.type === "error") return { ok: false, code: event.code };
      }
      if (done) return { ok: false, code: "down" };
    }
  } catch (error) {
    if (signal.aborted) throw error;
    return { ok: false, code: navigator.onLine ? "down" : "offline" };
  }
}
