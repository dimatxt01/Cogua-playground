import type { Attempt } from "./run";

export type ReadErrorCode =
  | "empty"
  | "too_long"
  | "no_key"
  | "bad_key"
  | "limit"
  | "busy"
  | "refused"
  | "unreadable"
  | "down";

export class ReadError extends Error {
  readonly code: ReadErrorCode;
  /** The calls made before this failed, so their cost still gets logged. */
  attempts: Attempt[] = [];
  constructor(code: ReadErrorCode, detail?: string, options?: ErrorOptions) {
    super(detail ?? code, options);
    this.name = "ReadError";
    this.code = code;
  }
}

/** Anything we did not expect counts as "down". The original error is kept as the cause. */
export function asReadError(error: unknown): ReadError {
  if (error instanceof ReadError) return error;
  const detail = error instanceof Error ? error.message : String(error);
  return new ReadError("down", detail, { cause: error });
}
