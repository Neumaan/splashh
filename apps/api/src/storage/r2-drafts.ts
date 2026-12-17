import type {
  ConditionalGetOutcome,
  R2ConditionalPort,
  R2Env,
} from "./r2-client";
import { createR2ConditionalPort } from "./r2-client";

/**
 * Private-R2 draft backup storage (D231, T06.04): conditional writes against
 * the last known revision, exact-bytes read-back verification after an
 * ambiguous transport result, and explicit not-configured outcomes. The
 * every-10-minute cadence and Upstash refresh live with the T06.03 editor
 * wiring that calls these seams.
 */

/** The R2 keys the draft backup adapter reads. */
export interface DraftBackupEnv extends R2Env {
  readonly R2_DRAFTS_BUCKET?: string | undefined;
}

const DRAFTS_KEY_PREFIX = "drafts";
const JSON_CONTENT_TYPE = "application/json";
const FIRST_WRITE_GUARD = "*";

/** The private key one page's draft backup lives under (owner scoped). */
export function draftKey(ownerId: string, pageId: string): string {
  return `${DRAFTS_KEY_PREFIX}/${ownerId}/${pageId}.json`;
}

/**
 * A saved revision: `verified` distinguishes an acknowledged conditional
 * write from one confirmed by exact-bytes read-back after an ambiguous
 * transport result (D231).
 */
export type DraftBackupSaveResult =
  | { readonly ok: true; readonly etag: string; readonly verified: boolean }
  | {
      readonly ok: false;
      readonly reason: "conflict" | "ambiguous" | "not-configured";
    };

/**
 * A read: present with bytes and etag, absent, or explicit failures. A
 * failed read is never an absent draft (D231: a failed R2 read must not look
 * like an empty recoverable draft).
 */
export type DraftBackupReadResult =
  | {
      readonly status: "present";
      readonly bytes: Uint8Array;
      readonly etag: string;
    }
  | { readonly status: "absent" }
  | { readonly status: "read-failed" }
  | { readonly status: "not-configured" };

export interface DraftBackupStorage {
  saveDraftBackup(input: {
    readonly ownerId: string;
    readonly pageId: string;
    readonly body: Uint8Array;
    readonly baseEtag?: string | undefined;
  }): Promise<DraftBackupSaveResult>;
  readDraftBackup(input: {
    readonly ownerId: string;
    readonly pageId: string;
  }): Promise<DraftBackupReadResult>;
}

interface ActiveBackupStore {
  readonly bucket: string;
  readonly port: R2ConditionalPort;
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  return (
    left.length === right.length &&
    left.every((byte, index) => byte === right[index])
  );
}

async function verifyByReadBack(
  store: ActiveBackupStore,
  key: string,
  body: Uint8Array,
): Promise<DraftBackupSaveResult> {
  const read: ConditionalGetOutcome = await store.port.getObjectConditional({
    bucket: store.bucket,
    key,
  });
  if (read.status === "present" && bytesEqual(read.bytes, body)) {
    return { ok: true, etag: read.etag, verified: true };
  }
  return { ok: false, reason: "ambiguous" };
}

/**
 * The draft backup adapter. Unconfigured R2 (missing bucket or credentials)
 * returns `not-configured` explicitly — never a silent success.
 */
export function createDraftBackupStorage(
  env: DraftBackupEnv,
  injectedPort?: R2ConditionalPort,
): DraftBackupStorage {
  const bucket = env.R2_DRAFTS_BUCKET;
  const port =
    bucket === undefined
      ? undefined
      : (injectedPort ?? createR2ConditionalPort(env));
  const store: ActiveBackupStore | undefined =
    bucket !== undefined && port !== undefined ? { bucket, port } : undefined;

  return {
    async saveDraftBackup(input): Promise<DraftBackupSaveResult> {
      if (store === undefined) {
        return { ok: false, reason: "not-configured" };
      }
      const key = draftKey(input.ownerId, input.pageId);
      const guard =
        input.baseEtag === undefined
          ? { ifNoneMatch: FIRST_WRITE_GUARD }
          : { ifMatch: input.baseEtag };
      const outcome = await store.port.putObjectConditional({
        bucket: store.bucket,
        key,
        body: input.body,
        contentType: JSON_CONTENT_TYPE,
        ...guard,
      });
      if (outcome.status === "written") {
        return { ok: true, etag: outcome.etag, verified: false };
      }
      if (outcome.status === "precondition-failed") {
        return { ok: false, reason: "conflict" };
      }
      return verifyByReadBack(store, key, input.body);
    },

    async readDraftBackup(input): Promise<DraftBackupReadResult> {
      if (store === undefined) {
        return { status: "not-configured" };
      }
      const read = await store.port.getObjectConditional({
        bucket: store.bucket,
        key: draftKey(input.ownerId, input.pageId),
      });
      if (read.status === "present") {
        return { status: "present", bytes: read.bytes, etag: read.etag };
      }
      if (read.status === "absent") {
        return { status: "absent" };
      }
      return { status: "read-failed" };
    },
  };
}

/** The production wiring: resolves the real port from the environment. */
export function draftBackupStorageFromEnv(
  env: DraftBackupEnv,
): DraftBackupStorage {
  return createDraftBackupStorage(env);
}
