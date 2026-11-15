/**
 * Rust/Go-style result tuple, for the few places where a throw would cross a
 * boundary that cannot catch (a job step, a background flush).
 */
const FALLBACK_ERROR_MESSAGE = "Non-Error thrown value";

function asError(error: unknown): Error {
  try {
    return error instanceof Error ? error : new Error(String(error));
  } catch {
    // A null-prototype object or a throwing `Symbol.toPrimitive` makes
    // `String(error)` throw. The wrapper must not become the failure it
    // exists to contain.
    return new Error(FALLBACK_ERROR_MESSAGE);
  }
}

export async function safeTry<T>(
  promise: Promise<T>,
): Promise<[Error, null] | [null, T]> {
  try {
    return [null, await promise];
  } catch (error) {
    return [asError(error), null];
  }
}
