import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { site } from "@saas/config/site";

/**
 * The shared private-R2 port for conditional draft writes (D231, T06.04).
 * `apps/api` adapters inject this port so unit tests can double it; the
 * unconfigured path is an explicit result, never a silent success.
 */

/** The R2 credential keys every private R2 adapter reads. */
export interface R2Env {
  readonly R2_ACCOUNT_ID?: string | undefined;
  readonly R2_ACCESS_KEY_ID?: string | undefined;
  readonly R2_SECRET_ACCESS_KEY?: string | undefined;
  readonly R2_ENDPOINT?: string | undefined;
}

export interface ConditionalPutInput {
  readonly bucket: string;
  readonly key: string;
  readonly body: Uint8Array;
  readonly contentType?: string | undefined;
  readonly ifMatch?: string | undefined;
  readonly ifNoneMatch?: string | undefined;
}

export interface ConditionalGetInput {
  readonly bucket: string;
  readonly key: string;
}

export interface DeleteObjectInput {
  readonly bucket: string;
  readonly key: string;
}

/**
 * A conditional write outcome: written with its new etag, refused by a failed
 * precondition (HTTP 412, D231's revision conflict), or failed ambiguously —
 * the request may or may not have committed.
 */
export type ConditionalPutOutcome =
  | { readonly status: "written"; readonly etag: string }
  | { readonly status: "precondition-failed" }
  | { readonly status: "transport-failed" };

/** A conditional read outcome: present with bytes and etag, absent, or failed. */
export type ConditionalGetOutcome =
  | {
      readonly status: "present";
      readonly bytes: Uint8Array;
      readonly etag: string;
    }
  | { readonly status: "absent" }
  | { readonly status: "transport-failed" };

/** A delete outcome: removed or transport-failed (missing keys delete cleanly). */
export type DeleteObjectOutcome =
  { readonly status: "deleted" } | { readonly status: "transport-failed" };

export interface R2ConditionalPort {
  putObjectConditional(
    input: ConditionalPutInput,
  ): Promise<ConditionalPutOutcome>;
  getObjectConditional(
    input: ConditionalGetInput,
  ): Promise<ConditionalGetOutcome>;
  deleteObject(input: DeleteObjectInput): Promise<DeleteObjectOutcome>;
}

const PRECONDITION_FAILED_STATUS = 412;
const NOT_FOUND_STATUS = 404;
const AUTO_REGION = "auto";

interface SdkError {
  readonly $metadata?: { readonly httpStatusCode?: unknown };
}

function isSdkError(error: unknown): error is SdkError {
  return typeof error === "object" && error !== null && "$metadata" in error;
}

function errorStatus(error: unknown): number | undefined {
  if (!isSdkError(error)) {
    return undefined;
  }
  const status = error.$metadata?.httpStatusCode;
  return typeof status === "number" ? status : undefined;
}

function resolveClient(env: R2Env): S3Client | undefined {
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (
    accountId === undefined ||
    accessKeyId === undefined ||
    secretAccessKey === undefined
  ) {
    return undefined;
  }
  return new S3Client({
    region: AUTO_REGION,
    endpoint: env.R2_ENDPOINT ?? site.endpoints.r2Endpoint(accountId),
    credentials: { accessKeyId, secretAccessKey },
  });
}

async function putConditionally(
  client: S3Client,
  input: ConditionalPutInput,
): Promise<ConditionalPutOutcome> {
  try {
    const response = await client.send(
      new PutObjectCommand({
        Bucket: input.bucket,
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
        IfMatch: input.ifMatch,
        IfNoneMatch: input.ifNoneMatch,
      }),
    );
    const etag = response.ETag;
    if (etag === undefined || etag.length === 0) {
      return { status: "transport-failed" };
    }
    return { status: "written", etag };
  } catch (error) {
    if (errorStatus(error) === PRECONDITION_FAILED_STATUS) {
      return { status: "precondition-failed" };
    }
    return { status: "transport-failed" };
  }
}

async function getConditionally(
  client: S3Client,
  input: ConditionalGetInput,
): Promise<ConditionalGetOutcome> {
  try {
    const response = await client.send(
      new GetObjectCommand({ Bucket: input.bucket, Key: input.key }),
    );
    const body = response.Body;
    const etag = response.ETag;
    if (body === undefined || etag === undefined || etag.length === 0) {
      return { status: "transport-failed" };
    }
    const bytes = await body.transformToByteArray();
    return { status: "present", bytes, etag };
  } catch (error) {
    if (errorStatus(error) === NOT_FOUND_STATUS) {
      return { status: "absent" };
    }
    return { status: "transport-failed" };
  }
}

async function deleteUnconditionally(
  client: S3Client,
  input: DeleteObjectInput,
): Promise<DeleteObjectOutcome> {
  try {
    await client.send(
      new DeleteObjectCommand({ Bucket: input.bucket, Key: input.key }),
    );
    return { status: "deleted" };
  } catch {
    return { status: "transport-failed" };
  }
}

/** Resolves the private R2 client when every credential key is present. */
export function createR2ConditionalPort(
  env: R2Env,
): R2ConditionalPort | undefined {
  const client = resolveClient(env);
  if (client === undefined) {
    return undefined;
  }
  return {
    putObjectConditional: (input) => putConditionally(client, input),
    getObjectConditional: (input) => getConditionally(client, input),
    deleteObject: (input) => deleteUnconditionally(client, input),
  };
}
