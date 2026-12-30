import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";

import type { R2Env } from "./r2-client";

/**
 * Private R2 media storage seam (T06.11, D228/D238/D239). Real deployments use
 * the S3-compatible adapter; tests inject a port. Missing bucket/credentials
 * return explicit `not-configured` outcomes, never a silent success.
 */

export interface MediaEnv extends R2Env {
  readonly R2_MEDIA_BUCKET?: string | undefined;
}

export interface MediaUploadAccess {
  readonly uploadKey: string;
  readonly uploadUrl: string;
  readonly uploadHeaders: Readonly<Record<string, string>>;
  readonly expiresAt: Date;
}

export interface MediaPreviewAccess {
  readonly url: string;
  readonly expiresAt: Date;
}

export type MediaStorageOutcome<T> =
  | { readonly status: "ok"; readonly value: T }
  | { readonly status: "not-configured" }
  | { readonly status: "absent" }
  | { readonly status: "failed" };

export interface MediaObjectPort {
  readonly signPut: (input: {
    readonly bucket: string;
    readonly key: string;
    readonly contentType: string;
    readonly expiresInSeconds: number;
  }) => Promise<string>;
  readonly signGet: (input: {
    readonly bucket: string;
    readonly key: string;
    readonly expiresInSeconds: number;
  }) => Promise<string>;
  readonly getBytes: (input: {
    readonly bucket: string;
    readonly key: string;
  }) => Promise<
    | { readonly status: "present"; readonly bytes: Uint8Array }
    | { readonly status: "absent" }
    | { readonly status: "failed" }
  >;
  readonly putBytes: (input: {
    readonly bucket: string;
    readonly key: string;
    readonly bytes: Uint8Array;
    readonly contentType: string;
  }) => Promise<{ readonly status: "stored" } | { readonly status: "failed" }>;
  readonly deleteBytes: (input: {
    readonly bucket: string;
    readonly key: string;
  }) => Promise<{ readonly status: "deleted" } | { readonly status: "failed" }>;
}

export interface MediaStorage {
  readonly isConfigured: () => boolean;
  readonly createUploadAccess: (input: {
    readonly ownerId: string;
    readonly assetId: string;
    readonly contentType: string;
  }) => Promise<MediaStorageOutcome<MediaUploadAccess>>;
  readonly readObject: (
    key: string,
  ) => Promise<
    | { readonly status: "present"; readonly bytes: Uint8Array }
    | { readonly status: "absent" }
    | { readonly status: "not-configured" }
    | { readonly status: "failed" }
  >;
  readonly putObject: (input: {
    readonly key: string;
    readonly bytes: Uint8Array;
    readonly contentType: string;
  }) => Promise<
    | { readonly status: "stored" }
    | { readonly status: "not-configured" }
    | { readonly status: "failed" }
  >;
  readonly deleteObject: (
    key: string,
  ) => Promise<
    | { readonly status: "deleted" }
    | { readonly status: "not-configured" }
    | { readonly status: "failed" }
  >;
  readonly createPreviewAccess: (input: {
    readonly key: string;
  }) => Promise<MediaStorageOutcome<MediaPreviewAccess>>;
}

const MEDIA_KEY_PREFIX = "media";
const MS_PER_SECOND = 1000;
const NOT_FOUND_STATUS = 404;
const AUTO_REGION = "auto";

export function mediaUploadKey(ownerId: string, assetId: string): string {
  return `${MEDIA_KEY_PREFIX}/${ownerId}/${assetId}/upload`;
}

export function mediaOriginalKey(ownerId: string, assetId: string): string {
  return `${MEDIA_KEY_PREFIX}/${ownerId}/${assetId}/original`;
}

export function mediaVariantKey(
  ownerId: string,
  assetId: string,
  width: number,
): string {
  return `${MEDIA_KEY_PREFIX}/${ownerId}/${assetId}/w-${String(width)}.webp`;
}

/** The sanitized rebuilt WOFF2 deliverable of a font asset (T08.03). */
export function mediaSanitizedFontKey(
  ownerId: string,
  assetId: string,
): string {
  return `${MEDIA_KEY_PREFIX}/${ownerId}/${assetId}/font.woff2`;
}

export function mediaAssetStorageKeys(
  entry: {
    readonly uploadKey: string;
    readonly originalKey: string | null;
    readonly sanitizedKey?: string | null;
  },
  variantKeys: readonly string[],
): readonly string[] {
  return [
    entry.uploadKey,
    ...(entry.originalKey === null ? [] : [entry.originalKey]),
    ...(entry.sanitizedKey === null || entry.sanitizedKey === undefined
      ? []
      : [entry.sanitizedKey]),
    ...variantKeys,
  ];
}

function errorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("$metadata" in error)) {
    return undefined;
  }
  const metadata: unknown = error.$metadata;
  if (
    typeof metadata !== "object" ||
    metadata === null ||
    !("httpStatusCode" in metadata)
  ) {
    return undefined;
  }
  const status: unknown = metadata.httpStatusCode;
  return typeof status === "number" ? status : undefined;
}

function createS3Port(client: S3Client): MediaObjectPort {
  return {
    signPut: ({ bucket, key, contentType, expiresInSeconds }) =>
      getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
        }),
        { expiresIn: expiresInSeconds },
      ),
    signGet: ({ bucket, key, expiresInSeconds }) =>
      getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
        expiresIn: expiresInSeconds,
      }),
    async getBytes({ bucket, key }) {
      try {
        const response = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
        );
        if (response.Body === undefined) {
          return { status: "failed" };
        }
        const bytes = await response.Body.transformToByteArray();
        return { status: "present", bytes };
      } catch (error) {
        return errorStatus(error) === NOT_FOUND_STATUS
          ? { status: "absent" }
          : { status: "failed" };
      }
    },
    async putBytes({ bucket, key, bytes, contentType }) {
      try {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: bytes,
            ContentType: contentType,
          }),
        );
        return { status: "stored" };
      } catch {
        return { status: "failed" };
      }
    },
    async deleteBytes({ bucket, key }) {
      try {
        await client.send(
          new DeleteObjectCommand({ Bucket: bucket, Key: key }),
        );
        return { status: "deleted" };
      } catch {
        return { status: "failed" };
      }
    },
  };
}

function resolvePort(
  env: MediaEnv,
  injected: MediaObjectPort | undefined,
): { readonly bucket: string; readonly port: MediaObjectPort } | undefined {
  const bucket = env.R2_MEDIA_BUCKET;
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  if (bucket === undefined) {
    return undefined;
  }
  if (injected !== undefined) {
    return { bucket, port: injected };
  }
  if (
    accountId === undefined ||
    accessKeyId === undefined ||
    secretAccessKey === undefined
  ) {
    return undefined;
  }
  const client = new S3Client({
    region: AUTO_REGION,
    endpoint: env.R2_ENDPOINT ?? site.endpoints.r2Endpoint(accountId),
    credentials: { accessKeyId, secretAccessKey },
  });
  return { bucket, port: createS3Port(client) };
}

function unconfiguredStorage(): MediaStorage {
  return {
    isConfigured: () => false,
    createUploadAccess: () => Promise.resolve({ status: "not-configured" }),
    readObject: () => Promise.resolve({ status: "not-configured" }),
    putObject: () => Promise.resolve({ status: "not-configured" }),
    deleteObject: () => Promise.resolve({ status: "not-configured" }),
    createPreviewAccess: () => Promise.resolve({ status: "not-configured" }),
  };
}

/**
 * Builds the media storage adapter. With no bucket/credentials every outcome
 * is explicitly `not-configured`; an injected port is used for tests with the
 * configured bucket name.
 */
function configuredStorage(
  bucket: string,
  port: MediaObjectPort,
): MediaStorage {
  return {
    isConfigured: () => true,
    createUploadAccess: (input) => createUploadAccessFor(bucket, port, input),
    readObject: async (key) => {
      try {
        return await port.getBytes({ bucket, key });
      } catch {
        return { status: "failed" };
      }
    },
    putObject: async ({ key, bytes, contentType }) => {
      try {
        return await port.putBytes({ bucket, key, bytes, contentType });
      } catch {
        return { status: "failed" };
      }
    },
    deleteObject: async (key) => {
      try {
        return await port.deleteBytes({ bucket, key });
      } catch {
        return { status: "failed" };
      }
    },
    createPreviewAccess: (input) => createPreviewAccessFor(bucket, port, input),
  };
}

async function createUploadAccessFor(
  bucket: string,
  port: MediaObjectPort,
  input: {
    readonly ownerId: string;
    readonly assetId: string;
    readonly contentType: string;
  },
): Promise<MediaStorageOutcome<MediaUploadAccess>> {
  const uploadKey = mediaUploadKey(input.ownerId, input.assetId);
  try {
    const url = await port.signPut({
      bucket,
      key: uploadKey,
      contentType: input.contentType,
      expiresInSeconds: limits.media.uploadAccessTtlSeconds,
    });
    return {
      status: "ok",
      value: {
        uploadKey,
        uploadUrl: url,
        uploadHeaders: { "content-type": input.contentType },
        expiresAt: new Date(
          Date.now() + limits.media.uploadAccessTtlSeconds * MS_PER_SECOND,
        ),
      },
    };
  } catch {
    return { status: "failed" };
  }
}

async function createPreviewAccessFor(
  bucket: string,
  port: MediaObjectPort,
  input: { readonly key: string },
): Promise<MediaStorageOutcome<MediaPreviewAccess>> {
  try {
    const url = await port.signGet({
      bucket,
      key: input.key,
      expiresInSeconds: limits.media.previewAccessTtlSeconds,
    });
    return {
      status: "ok",
      value: {
        url,
        expiresAt: new Date(
          Date.now() + limits.media.previewAccessTtlSeconds * MS_PER_SECOND,
        ),
      },
    };
  } catch {
    return { status: "failed" };
  }
}

export function createMediaStorage(
  env: MediaEnv,
  injectedPort?: MediaObjectPort,
): MediaStorage {
  const resolved = resolvePort(env, injectedPort);
  return resolved === undefined
    ? unconfiguredStorage()
    : configuredStorage(resolved.bucket, resolved.port);
}

/** Production wiring. */
export function mediaStorageFromEnv(env: MediaEnv): MediaStorage {
  return createMediaStorage(env);
}
