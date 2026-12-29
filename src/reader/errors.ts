export type ReadErrorCode = "empty" | "too_long" | "no_key" | "bad_key" | "limit" | "busy" | "refused" | "unreadable" | "down";

export class ReadError extends Error {
  readonly code: ReadErrorCode;
  constructor(code: ReadErrorCode, detail?: string) {
    super(detail ?? code);
    this.name = "ReadError";
    this.code = code;
  }
}
