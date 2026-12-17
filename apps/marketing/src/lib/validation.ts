import { BadRequestError } from "@saas/errors";

/**
 * Shared non-empty and bounded-text checks for caller-supplied marketing
 * template inputs (T05.11/T05.12/T05.14, D219, D226). Callers own the subject
 * so failures name the exact prop; every failure is a shared BadRequestError.
 */
export function assertNonEmpty(value: string, subject: string): void {
  if (value.trim().length === 0) {
    throw new BadRequestError(`${subject} must not be empty.`);
  }
}

export function assertMaxLength(
  value: string,
  maxLength: number,
  subject: string,
): void {
  if (value.length > maxLength) {
    throw new BadRequestError(
      `${subject} must be at most ${String(maxLength)} characters.`,
    );
  }
}

export function assertBoundedText(
  value: string,
  maxLength: number,
  subject: string,
): void {
  assertNonEmpty(value, subject);
  assertMaxLength(value, maxLength, subject);
}
