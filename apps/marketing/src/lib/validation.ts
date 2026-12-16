/**
 * Shared non-empty check for caller-supplied marketing template inputs
 * (T05.11/T05.12, D219, D226). Callers own the subject so failures name the
 * exact prop.
 */
export function assertNonEmpty(value: string, subject: string): void {
  if (value.trim().length === 0) {
    throw new Error(`${subject} must not be empty.`);
  }
}
