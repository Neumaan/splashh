import {
  AppError,
  ERROR_CODES,
  type ErrorCode,
  type QuotaDetails,
} from "@saas/errors";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import {
  createWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "./i18n";

type ErrorMessageTranslator = Pick<WebTranslator, "format">;

export interface FieldErrorItem {
  readonly path: string;
  readonly code: string;
}

export interface ParsedApiError {
  readonly code: ErrorCode | null;
  readonly message: string;
  readonly fieldErrors: readonly FieldErrorItem[];
  readonly retryAfter: number | null;
  readonly quota: QuotaDetails | null;
}

const ERROR_CODE_KEYS: Record<ErrorCode, WebMessageKey> = {
  VALIDATION_FAILED: "errors.VALIDATION_FAILED",
  UNAUTHENTICATED: "errors.UNAUTHENTICATED",
  FORBIDDEN: "errors.FORBIDDEN",
  NOT_FOUND: "errors.NOT_FOUND",
  CONFLICT: "errors.CONFLICT",
  RATE_LIMITED: "errors.RATE_LIMITED",
  QUOTA_EXCEEDED: "errors.QUOTA_EXCEEDED",
  UPSTREAM_UNAVAILABLE: "errors.UPSTREAM_UNAVAILABLE",
  PAYLOAD_TOO_LARGE: "errors.PAYLOAD_TOO_LARGE",
  UNSUPPORTED_MEDIA_TYPE: "errors.UNSUPPORTED_MEDIA_TYPE",
  INTERNAL: "errors.INTERNAL",
};

const AUTH_CODE_MAP: Readonly<Record<string, ErrorCode>> = {
  INVALID_EMAIL_OR_PASSWORD: "UNAUTHENTICATED",
  INVALID_PASSWORD: "UNAUTHENTICATED",
  INVALID_TOKEN: "UNAUTHENTICATED",
  SESSION_EXPIRED: "UNAUTHENTICATED",
  UNAUTHORIZED: "UNAUTHENTICATED",
  USER_ALREADY_EXISTS: "CONFLICT",
  EMAIL_ALREADY_EXISTS: "CONFLICT",
  TOO_MANY_REQUESTS: "RATE_LIMITED",
  BAD_REQUEST: "VALIDATION_FAILED",
  INVALID_TWO_FACTOR_CODE: "VALIDATION_FAILED",
  TWO_FACTOR_NOT_ENABLED: "VALIDATION_FAILED",
};

function isErrorCode(value: string): value is ErrorCode {
  return Object.hasOwn(ERROR_CODE_KEYS, value);
}

function isFormFieldPath<TFieldValues extends FieldValues>(
  path: string,
): path is Path<TFieldValues> {
  return path.length > 0;
}

const STATUS_TO_ERROR_CODE: ReadonlyMap<number, ErrorCode> = (() => {
  const map = new Map<number, ErrorCode>();
  for (const [code, definition] of Object.entries(ERROR_CODES)) {
    if (isErrorCode(code) && !map.has(definition.status)) {
      map.set(definition.status, code);
    }
  }
  return map;
})();

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toErrorCode(rawCode: unknown, rawStatus: unknown): ErrorCode | null {
  if (typeof rawCode === "string") {
    if (isErrorCode(rawCode)) {
      return rawCode;
    }
    const mapped = AUTH_CODE_MAP[rawCode];
    if (mapped !== undefined) {
      return mapped;
    }
  }
  if (typeof rawStatus === "number") {
    return STATUS_TO_ERROR_CODE.get(rawStatus) ?? null;
  }
  return null;
}

function extractRawPayload(error: unknown): {
  readonly rawCode: unknown;
  readonly rawStatus: unknown;
  readonly rawDetails: unknown;
} {
  if (error instanceof AppError) {
    return {
      rawCode: error.code,
      rawStatus: error.status,
      rawDetails: error.details,
    };
  }
  if (!isRecord(error)) {
    return { rawCode: undefined, rawStatus: undefined, rawDetails: undefined };
  }
  const data = error["data"];
  if (isRecord(data) && isRecord(data["error"])) {
    const envelopeError = data["error"];
    return {
      rawCode: envelopeError["code"] ?? error["code"],
      rawStatus: error["status"],
      rawDetails: envelopeError["details"] ?? error["details"],
    };
  }
  const nestedError = error["error"];
  if (isRecord(nestedError)) {
    return {
      rawCode: nestedError["code"] ?? error["code"],
      rawStatus: nestedError["status"] ?? error["status"],
      rawDetails: nestedError["details"] ?? error["details"],
    };
  }
  return {
    rawCode: error["code"],
    rawStatus: error["status"],
    rawDetails: error["details"],
  };
}

function extractFieldErrors(rawDetails: unknown): readonly FieldErrorItem[] {
  if (!isRecord(rawDetails) || !Array.isArray(rawDetails["fields"])) {
    return [];
  }
  const items: FieldErrorItem[] = [];
  for (const entry of rawDetails["fields"]) {
    if (
      isRecord(entry) &&
      typeof entry["path"] === "string" &&
      typeof entry["code"] === "string"
    ) {
      items.push({ path: entry["path"], code: entry["code"] });
    }
  }
  return items;
}

function extractRetryAfter(rawDetails: unknown): number | null {
  if (!isRecord(rawDetails)) {
    return null;
  }
  const value = rawDetails["retryAfter"];
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return null;
}

function extractQuota(rawDetails: unknown): QuotaDetails | null {
  if (!isRecord(rawDetails)) {
    return null;
  }
  const dimension = rawDetails["dimension"];
  const limit = rawDetails["limit"];
  const used = rawDetails["used"];
  const resetsAt = rawDetails["resetsAt"];
  if (
    typeof dimension === "string" &&
    typeof limit === "number" &&
    typeof used === "number" &&
    typeof resetsAt === "string"
  ) {
    return { dimension, limit, used, resetsAt };
  }
  return null;
}

/**
 * Resolves a localized message for a known `ErrorCode`.
 */
export function localizeErrorCode(
  code: ErrorCode,
  translator: ErrorMessageTranslator = createWebTranslator(),
): string {
  return translator.format(ERROR_CODE_KEYS[code]);
}

function localizeParsedError(
  code: ErrorCode | null,
  retryAfter: number | null,
  quota: QuotaDetails | null,
  translator: ErrorMessageTranslator,
): string {
  if (code === "RATE_LIMITED" && retryAfter !== null) {
    return translator.format("errors.rateLimitedWithRetry", {
      seconds: retryAfter,
    });
  }
  if (code === "QUOTA_EXCEEDED" && quota !== null) {
    return translator.format("errors.quotaExceededDetails", {
      limit: quota.limit,
      used: quota.used,
    });
  }
  if (code !== null) {
    return localizeErrorCode(code, translator);
  }
  return translator.format("errors.unknown");
}

/**
 * Parses oRPC errors, `AppError`, and Better Auth / HTTP error payloads into a
 * localized error structure without exposing raw server or driver prose.
 */
export function parseApiError(
  error: unknown,
  translator: ErrorMessageTranslator = createWebTranslator(),
): ParsedApiError {
  const { rawCode, rawStatus, rawDetails } = extractRawPayload(error);
  const code = toErrorCode(rawCode, rawStatus);
  const fieldErrors = extractFieldErrors(rawDetails);
  const retryAfter = extractRetryAfter(rawDetails);
  const quota = extractQuota(rawDetails);
  const message = localizeParsedError(code, retryAfter, quota, translator);

  return {
    code,
    message,
    fieldErrors,
    retryAfter,
    quota,
  };
}

export { isFormFieldPath };

/**
 * Maps `VALIDATION_FAILED` `details.fields` onto React Hook Form `setError`
 * and returns a localized form-level alert message.
 */
export function applyServerErrorsToForm<TFieldValues extends FieldValues>(
  parsedError: ParsedApiError,
  setError: UseFormSetError<TFieldValues>,
  translator: ErrorMessageTranslator = createWebTranslator(),
): string {
  for (const field of parsedError.fieldErrors) {
    if (isFormFieldPath<TFieldValues>(field.path)) {
      setError(field.path, {
        type: "server",
        message: translator.format("errors.fieldInvalid"),
      });
    }
  }
  if (parsedError.fieldErrors.length > 0) {
    return translator.format("errors.validationSummary");
  }
  return parsedError.message;
}
