import type { ReadErrorCode } from "@/reader/errors";
import type { Progress, ReadResult } from "@/reader/run";

/** What /api/read streams back, one JSON object per line. */
export type ReadEvent =
  | { type: "progress"; progress: Progress }
  | { type: "result"; result: ReadResult }
  | { type: "error"; code: ReadErrorCode };

export const MAX_RECIPE_LENGTH = 6000;
export const KEY_HEADER = "x-anthropic-key";
