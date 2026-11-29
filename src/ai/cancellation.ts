export class DraftCancelledError extends Error {
  constructor() { super("Draft cancelled."); this.name = "AbortError"; }
}
export function isDraftCancellation(error: unknown): boolean {
  return error instanceof DraftCancelledError;
}
