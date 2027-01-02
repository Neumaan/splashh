import { limits } from "@saas/config/limits";
import { AppError, type ErrorCode } from "@saas/errors";
import { Worker } from "node:worker_threads";

import type {
  FontSanitizeFailureCode,
  FontSanitizeResult,
} from "./font-worker";

/**
 * Font pipeline (T08.03, CUS-03): static-WOFF2-only upload validation and
 * sanitization. The format is verified from magic bytes (never the file
 * name); collections, variable and color fonts are refused; the decoded size
 * is measured against an absolute cap and never inferred from the compressed
 * upload size; and only the server-rebuilt container is ever stored or
 * delivered — the original upload is discarded at confirmation.
 *
 * Parsing and rebuilding run inside an isolated worker thread with a capped
 * heap and a hard wall-clock deadline (10 seconds / 256 MiB from config), so
 * a malformed font can crash neither the API process nor its budget: a bomb
 * that expands past the decoded cap is cut off mid-stream and a hanging
 * input is terminated.
 */

/** The static-WOFF2 upload cap in bytes, from config. */
export function maxFontUploadBytes(): number {
  return (
    limits.fonts.uploadMib * limits.budgets.kibBytes * limits.budgets.kibBytes
  );
}

/** The measured decoded-data cap in bytes, from config. */
export function maxFontDecodedBytes(): number {
  return (
    limits.fonts.decodedMib * limits.budgets.kibBytes * limits.budgets.kibBytes
  );
}

/** The accepted upload content type, from config. */
export const FONT_UPLOAD_CONTENT_TYPE = limits.fonts.uploadContentType;

/** The magic bytes every WOFF2 file starts with: ASCII "wOF2". */
const WOFF2_MAGIC_TEXT = "wOF2";
const WOFF2_MAGIC_BYTES = Uint8Array.from(
  // oxlint-disable-next-line typescript/no-misused-spread -- pure-ASCII signature text
  [...WOFF2_MAGIC_TEXT].map((character) => character.charCodeAt(0)),
);

export function detectFontFormat(bytes: Uint8Array): "woff2" | undefined {
  if (bytes.length < WOFF2_MAGIC_BYTES.length) {
    return undefined;
  }
  for (let index = 0; index < WOFF2_MAGIC_BYTES.length; index += 1) {
    if (bytes[index] !== WOFF2_MAGIC_BYTES[index]) {
      return undefined;
    }
  }
  return "woff2";
}

export function assertWithinFontUploadLimit(byteLength: number): void {
  const maxBytes = maxFontUploadBytes();
  if (byteLength <= 0 || byteLength > maxBytes) {
    throw new AppError(
      byteLength > maxBytes ? "PAYLOAD_TOO_LARGE" : "VALIDATION_FAILED",
      byteLength > maxBytes
        ? "Font exceeds the upload size limit"
        : "Font is empty",
    );
  }
}

const FAILURE_MESSAGES: Readonly<
  Record<
    FontSanitizeFailureCode,
    { readonly code: ErrorCode; readonly message: string }
  >
> = {
  "not-woff2": {
    code: "UNSUPPORTED_MEDIA_TYPE",
    message: "Only static WOFF2 font files are supported",
  },
  collection: {
    code: "UNSUPPORTED_MEDIA_TYPE",
    message: "Font collections are not supported",
  },
  variable: {
    code: "UNSUPPORTED_MEDIA_TYPE",
    message: "Variable fonts are not supported",
  },
  color: {
    code: "UNSUPPORTED_MEDIA_TYPE",
    message: "Color fonts are not supported",
  },
  "unknown-table": {
    code: "UNSUPPORTED_MEDIA_TYPE",
    message: "The font contains an unsupported table",
  },
  malformed: {
    code: "VALIDATION_FAILED",
    message: "The font file is malformed or truncated",
  },
  "declared-too-large": {
    code: "PAYLOAD_TOO_LARGE",
    message: "The font expands beyond the decoded size limit",
  },
  "decoded-too-large": {
    code: "PAYLOAD_TOO_LARGE",
    message: "The font expands beyond the decoded size limit",
  },
};

function failureError(reason: FontSanitizeFailureCode): AppError {
  const failure = FAILURE_MESSAGES[reason];
  return new AppError(failure.code, failure.message);
}

/** One sanitized font: the rebuilt WOFF2 and the measured decoded bytes. */
export interface SanitizedFont {
  readonly bytes: Uint8Array;
  readonly measuredDecodedByteLength: number;
  readonly inputByteLength: number;
}

export interface FontProcessingLimits {
  readonly timeoutMs: number;
  readonly memoryMib: number;
}

/**
 * Runs the sanitizer in an isolated worker thread under the processing
 * bounds (10 seconds, 256 MiB heap), transferring the upload in and the
 * rebuilt file out. The internal seam takes its bounds as parameters so the
 * mechanism is testable; production always passes the config values.
 */
async function runFontSanitizer(
  bytes: Uint8Array,
  options: FontProcessingLimits,
): Promise<SanitizedFont> {
  const inputByteLength = bytes.byteLength;
  // A copy keeps the caller's buffer intact and gives the transfer a plain
  // ArrayBuffer to move into the worker without a second clone.
  const transfer = new Uint8Array(inputByteLength);
  transfer.set(bytes);
  // Only the old-generation cap is set: a young-generation cap can fall
  // below V8's minimum isolate configuration and trap the process instead of
  // terminating the worker cleanly.
  // The worker resolves to the plain-TS source in dev/tests (Node 26 runs
  // it directly) and to the bundled dist/font-worker.ts in production,
  // which the package build emits as its own entry.
  const worker = new Worker(new URL("./font-worker.ts", import.meta.url), {
    resourceLimits: { maxOldGenerationSizeMb: options.memoryMib },
  });
  return new Promise<SanitizedFont>((resolve, reject) => {
    const guard = createOnceGuard();
    const timer = setTimeout(() => {
      void worker.terminate();
      guard(() => reject(processingRefusal()));
    }, options.timeoutMs);
    worker.on("message", (result: FontSanitizeResult) => {
      void worker.terminate();
      guard(() => {
        clearTimeout(timer);
        if (result.ok) {
          resolve({
            bytes: result.bytes,
            measuredDecodedByteLength: result.measuredDecodedByteLength,
            inputByteLength,
          });
        } else {
          reject(failureError(result.reason));
        }
      });
    });
    worker.on("error", () => {
      void worker.terminate();
      guard(() => {
        clearTimeout(timer);
        reject(processingRefusal());
      });
    });
    worker.postMessage(
      { bytes: transfer, decodedMaxBytes: maxFontDecodedBytes() },
      [transfer.buffer],
    );
  });
}

/** A wall-clock or isolate failure the caller sees as the same safe refusal. */
function processingRefusal(): AppError {
  return new AppError(
    "VALIDATION_FAILED",
    "The font could not be processed safely",
  );
}

/** Settles the worker promise exactly once and always clears its timer. */
function createOnceGuard() {
  let settled = false;
  return (settle: () => void): void => {
    if (!settled) {
      settled = true;
      settle();
    }
  };
}

/** Sanitizes one static WOFF2 upload under the configured processing bounds. */
export async function sanitizeFontUpload(
  bytes: Uint8Array,
): Promise<SanitizedFont> {
  assertWithinFontUploadLimit(bytes.byteLength);
  if (detectFontFormat(bytes) === undefined) {
    throw failureError("not-woff2");
  }
  return runFontSanitizer(bytes, {
    timeoutMs: limits.fonts.processingTimeoutMs,
    memoryMib: limits.fonts.processingMemoryMib,
  });
}

export { runFontSanitizer as runFontSanitizerForTests };
