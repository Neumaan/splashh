import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { site } from "@saas/config/site";
import type { ExportBundleData } from "@saas/db";
import { AppError } from "@saas/errors";
import { strToU8, zipSync } from "fflate";

export interface R2Env {
  readonly R2_ACCOUNT_ID?: string | undefined;
  readonly R2_ACCESS_KEY_ID?: string | undefined;
  readonly R2_SECRET_ACCESS_KEY?: string | undefined;
  readonly R2_BUCKET?: string | undefined;
  readonly R2_ENDPOINT?: string | undefined;
}

export interface R2ClientPort {
  putObject(input: {
    readonly bucket: string;
    readonly key: string;
    readonly body: Uint8Array;
  }): Promise<void>;
  signGetObject(input: {
    readonly bucket: string;
    readonly key: string;
    readonly expiresInSeconds: number;
  }): Promise<string>;
}

export interface ExportStorage {
  isConfigured(): boolean;
  uploadAndSign(input: {
    readonly userId: string;
    readonly exportId: string;
    readonly zipBytes: Uint8Array;
    readonly expiresInSeconds: number;
  }): Promise<{ readonly r2Key: string; readonly downloadUrl: string }>;
}

const JSON_INDENT = 2;

function csvCell(value: string | null): string {
  const raw = value ?? "";
  return /[,"\n\r]/u.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
}

function buildPagesCsv(pages: ExportBundleData["pages"]): string {
  const header = "id,slug,publishedAt,createdAt";
  const lines = pages.map((page) =>
    [
      csvCell(page.id),
      csvCell(page.slug),
      csvCell(page.publishedAt),
      csvCell(page.createdAt),
    ].join(","),
  );
  return [header, ...lines].join("\n");
}

export function buildExportZipBytes(bundle: ExportBundleData): Uint8Array {
  return zipSync({
    "profile.json": strToU8(JSON.stringify(bundle.user, null, JSON_INDENT)),
    "pages.json": strToU8(JSON.stringify(bundle.pages, null, JSON_INDENT)),
    "pages.csv": strToU8(buildPagesCsv(bundle.pages)),
    "accounts.json": strToU8(
      JSON.stringify(bundle.accounts, null, JSON_INDENT),
    ),
  });
}

function buildS3Port(config: {
  readonly endpoint: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}): R2ClientPort {
  const client = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  return {
    async putObject({ bucket, key, body }) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: "application/zip",
        }),
      );
    },
    signGetObject({ bucket, key, expiresInSeconds }) {
      return getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: expiresInSeconds },
      );
    },
  };
}

function resolveR2Config(env: R2Env):
  | {
      readonly bucket: string;
      readonly endpoint: string;
      readonly accessKeyId: string;
      readonly secretAccessKey: string;
    }
  | undefined {
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  const bucket = env.R2_BUCKET;
  if (
    accountId === undefined ||
    accessKeyId === undefined ||
    secretAccessKey === undefined ||
    bucket === undefined
  ) {
    return undefined;
  }
  return {
    bucket,
    endpoint: env.R2_ENDPOINT ?? site.endpoints.r2Endpoint(accountId),
    accessKeyId,
    secretAccessKey,
  };
}

/**
 * Narrow private R2 adapter for creator data exports (D193, D202b, D203).
 * Throws `UPSTREAM_UNAVAILABLE` if R2 credentials are absent at runtime.
 */
export function createR2ExportStorage(
  env: R2Env,
  injectedPort?: R2ClientPort,
): ExportStorage {
  const resolved = resolveR2Config(env);
  const port =
    resolved === undefined
      ? undefined
      : (injectedPort ?? buildS3Port(resolved));

  return {
    isConfigured: () => resolved !== undefined && port !== undefined,
    async uploadAndSign({ userId, exportId, zipBytes, expiresInSeconds }) {
      if (resolved === undefined || port === undefined) {
        throw new AppError(
          "UPSTREAM_UNAVAILABLE",
          "Export storage unconfigured",
        );
      }
      const r2Key = `exports/${userId}/${exportId}.zip`;
      await port.putObject({
        bucket: resolved.bucket,
        key: r2Key,
        body: zipBytes,
      });
      const downloadUrl = await port.signGetObject({
        bucket: resolved.bucket,
        key: r2Key,
        expiresInSeconds,
      });
      return { r2Key, downloadUrl };
    },
  };
}
