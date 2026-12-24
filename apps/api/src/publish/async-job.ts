import { pageDocumentV1PublishSchema } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  beginOwnedPublicationAsyncStep,
  completeOwnedPublicationAsyncStep,
  failOwnedPublicationAsyncStep,
  findOwnedPublicationSnapshot,
  type PlatformDb,
} from "@saas/db";
import { AppError } from "@saas/errors";
import { scrubSensitive } from "@saas/security";

import type {
  AsyncPublicationInput,
  AsyncPublicationKind,
  PublicationAsyncExecutors,
} from "./ports";

export interface PublicationAsyncDeps {
  readonly db: PlatformDb;
  readonly asyncPublication?: PublicationAsyncExecutors | undefined;
}

export interface PublicationAsyncJobInput {
  readonly userId: string;
  readonly pageId: string;
  readonly publicationId: string;
  readonly kind: AsyncPublicationKind;
  readonly now: Date;
}

function scrubbed(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return scrubSensitive(text).slice(0, limits.ops.errorMaxChars);
}

function executorFor(
  deps: PublicationAsyncDeps,
  kind: AsyncPublicationKind,
): ((input: AsyncPublicationInput) => Promise<void>) | undefined {
  if (kind === "share_image") {
    const executor = deps.asyncPublication?.shareImage;
    return executor === undefined
      ? undefined
      : (input) => executor.regenerate(input);
  }
  const executor = deps.asyncPublication?.sitemap;
  return executor === undefined ? undefined : (input) => executor.update(input);
}

async function executeAsyncStep(
  deps: PublicationAsyncDeps,
  input: PublicationAsyncJobInput,
): Promise<boolean> {
  const snapshot = await findOwnedPublicationSnapshot(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: input.publicationId,
  });
  if (snapshot === undefined) {
    throw new AppError("NOT_FOUND", "Publication not found");
  }
  const parsed = pageDocumentV1PublishSchema.safeParse(
    snapshot.revision.document,
  );
  if (!parsed.success) {
    throw new AppError("INTERNAL", "Published snapshot is invalid");
  }
  const executor = executorFor(deps, input.kind);
  if (executor === undefined) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      input.kind === "share_image"
        ? "Share image service unconfigured"
        : "Sitemap service unconfigured",
    );
  }
  await executor({
    userId: input.userId,
    pageId: input.pageId,
    publicationId: input.publicationId,
    revisionId: snapshot.revision.id,
    slug: snapshot.page.slug,
    document: parsed.data,
    now: input.now,
  });
  return completeOwnedPublicationAsyncStep(deps.db, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: input.publicationId,
    kind: input.kind,
    now: input.now,
  });
}

/**
 * Idempotent asynchronous side-effect work (share image, sitemap): runs only
 * while its exact immutable publication is the active published revision, skips
 * completed/obsolete jobs, records failure for Inngest retries and requires the
 * owning service before doing any work. Never blocks required publish steps.
 */
export async function processOwnedPublicationAsyncStep(
  deps: PublicationAsyncDeps,
  input: PublicationAsyncJobInput,
): Promise<{ readonly processed: boolean }> {
  const begun = await beginOwnedPublicationAsyncStep(deps.db, input);
  if (begun !== "started") {
    return { processed: false };
  }
  try {
    return { processed: await executeAsyncStep(deps, input) };
  } catch (error) {
    await failOwnedPublicationAsyncStep(deps.db, {
      userId: input.userId,
      pageId: input.pageId,
      publicationId: input.publicationId,
      kind: input.kind,
      now: input.now,
      error: scrubbed(error),
    });
    throw error;
  }
}

/** Terminal failure marker used by Inngest's onFailure alert path. */
export async function markOwnedPublicationAsyncFailed(
  db: PlatformDb,
  input: PublicationAsyncJobInput,
  error: unknown,
): Promise<void> {
  await failOwnedPublicationAsyncStep(db, {
    userId: input.userId,
    pageId: input.pageId,
    publicationId: input.publicationId,
    kind: input.kind,
    now: input.now,
    error: scrubbed(error),
  });
}
