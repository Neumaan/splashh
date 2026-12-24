import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";
import { pageDocumentV1DraftSchema } from "./page-document";
import { publishReviewIssueSchema } from "./publish-review";

/**
 * Pages management contract (T06.02, D234): the owner-scoped list with
 * search-before-pagination, create/duplicate claims that carry an explicit page
 * title with the available slug, the dashboard-only title rename, and permanent
 * deletion confirmed by typing the page's current slug (D212). Draft backup
 * endpoints carry validated draft JSON only, never unfinished field input
 * (D231, D232). Every bound comes from `@saas/config`.
 */

/** The page lifecycle statuses the dashboard can show (D234). */
export const pageStatusSchema = z.enum(["unpublished", "live"]);
export type PageStatus = z.infer<typeof pageStatusSchema>;

export const pageSummarySchema = z.strictObject({
  id: z.uuid(),
  slug: z.string(),
  title: z.string().nullable(),
  status: pageStatusSchema,
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PageSummary = z.infer<typeof pageSummarySchema>;

const pageTitleSchema = z.string().trim().min(1).max(limits.text.pageTitle);

const pageSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(limits.pages.slugInputMaxChars);

export const pagesListInputSchema = z.strictObject({
  /** Owner-scoped search over title and slug, capped by D234. */
  search: z.string().trim().max(limits.pages.searchMaxChars).optional(),
  /** Opaque keyset cursor from the previous batch; absent is the first batch. */
  cursor: z.string().min(1).max(limits.media.cursorMaxChars).optional(),
});
export type PagesListInput = z.infer<typeof pagesListInputSchema>;

export const pagesListOutputSchema = z.strictObject({
  pages: z.array(pageSummarySchema),
  nextCursor: z.string().nullable(),
});
export type PagesListOutput = z.infer<typeof pagesListOutputSchema>;

export const pagesCreateInputSchema = z.strictObject({
  title: pageTitleSchema,
  slug: pageSlugSchema,
});
export type PagesCreateInput = z.infer<typeof pagesCreateInputSchema>;

export const pagesRenameTitleInputSchema = z.strictObject({
  pageId: z.uuid(),
  title: pageTitleSchema,
});
export type PagesRenameTitleInput = z.infer<typeof pagesRenameTitleInputSchema>;

export const pagesDuplicateInputSchema = z.strictObject({
  sourcePageId: z.uuid(),
  title: pageTitleSchema,
  slug: pageSlugSchema,
});
export type PagesDuplicateInput = z.infer<typeof pagesDuplicateInputSchema>;

/** The typed deletion confirmation carries the page's current slug (D212). */
export const pagesDeleteInputSchema = z.strictObject({
  pageId: z.uuid(),
  confirmSlug: pageSlugSchema,
});
export type PagesDeleteInput = z.infer<typeof pagesDeleteInputSchema>;

export const pagesDeleteOutputSchema = z.strictObject({
  deleted: z.literal(true),
});
export type PagesDeleteOutput = z.infer<typeof pagesDeleteOutputSchema>;

/** Opaque private-R2 revision token returned by a verified commit (D231). */
const draftEtagSchema = z.string().min(1).max(limits.pages.etagMaxChars);

export const pagesGetDraftInputSchema = z.strictObject({
  pageId: z.uuid(),
});
export type PagesGetDraftInput = z.infer<typeof pagesGetDraftInputSchema>;

export const pagesGetDraftOutputSchema = z.union([
  z.strictObject({
    status: z.literal("present"),
    document: pageDocumentV1DraftSchema,
    etag: draftEtagSchema,
  }),
  z.strictObject({ status: z.literal("absent") }),
  z.strictObject({
    status: z.literal("unavailable"),
    reason: z.enum(["not-configured", "read-failed", "unreadable"]),
  }),
]);
export type PagesGetDraftOutput = z.infer<typeof pagesGetDraftOutputSchema>;

export const pagesSaveDraftInputSchema = z.strictObject({
  pageId: z.uuid(),
  /** Validated draft JSON only; pending invalid input never travels (D232). */
  document: pageDocumentV1DraftSchema,
  /** Last confirmed remote revision; absent means the first conditional write. */
  baseEtag: draftEtagSchema.optional(),
});
export type PagesSaveDraftInput = z.infer<typeof pagesSaveDraftInputSchema>;

export const pagesSaveDraftOutputSchema = z.union([
  z.strictObject({
    status: z.literal("saved"),
    etag: draftEtagSchema,
    verified: z.boolean(),
  }),
  z.strictObject({ status: z.literal("conflict") }),
  z.strictObject({
    status: z.literal("unavailable"),
    reason: z.enum(["not-configured", "ambiguous"]),
  }),
]);
export type PagesSaveDraftOutput = z.infer<typeof pagesSaveDraftOutputSchema>;

const MAX_REVIEW_DOCUMENT_JSON_BYTES =
  limits.content.documentJsonKib * limits.budgets.kibBytes;
const MAX_REVIEW_DEPTH = 32;
const MAX_REVIEW_NODES = limits.blocksPerPage * limits.content.nodesPerBlock;
const JSON_QUOTE_BYTES = 2;
const JSON_CONTAINER_BYTES = 2;
const JSON_KEY_OVERHEAD_BYTES = 3;

interface ReviewWalkFrame {
  readonly value: unknown;
  readonly depth: number;
}

function pushContainerEntries(
  value: object,
  depth: number,
  stack: ReviewWalkFrame[],
): number {
  let added = JSON_CONTAINER_BYTES;
  if (Array.isArray(value)) {
    for (const item of value) {
      stack.push({ value: item, depth: depth + 1 });
    }
    return added;
  }
  for (const [key, item] of Object.entries(value)) {
    added += key.length + JSON_KEY_OVERHEAD_BYTES;
    if (added > MAX_REVIEW_DOCUMENT_JSON_BYTES) {
      return added;
    }
    stack.push({ value: item, depth: depth + 1 });
  }
  return added;
}

function withinReviewEnvelopeBudget(root: unknown): boolean {
  const seen = new WeakSet<object>();
  let visited = 0;
  let estimatedBytes = 0;
  const stack: ReviewWalkFrame[] = [{ value: root, depth: 0 }];
  while (stack.length > 0) {
    const entry = stack.pop();
    if (entry === undefined) break;
    visited += 1;
    if (visited > MAX_REVIEW_NODES || entry.depth > MAX_REVIEW_DEPTH) {
      return false;
    }
    const { value, depth } = entry;
    if (typeof value === "string") {
      estimatedBytes += value.length + JSON_QUOTE_BYTES;
    } else if (value === null || typeof value !== "object") {
      estimatedBytes += 1;
    } else {
      if (seen.has(value)) return false;
      seen.add(value);
      estimatedBytes += pushContainerEntries(value, depth, stack);
    }
    if (estimatedBytes > MAX_REVIEW_DOCUMENT_JSON_BYTES) return false;
  }
  return true;
}

export const reviewDocumentEnvelopeSchema = z
  .record(z.string(), z.unknown())
  .refine(
    (value) =>
      typeof value["schemaVersion"] === "number" &&
      Number.isInteger(value["schemaVersion"]) &&
      value["schemaVersion"] > 0,
    { message: "document must carry a positive integer schemaVersion" },
  )
  .refine(
    (value) => {
      if (!withinReviewEnvelopeBudget(value)) {
        return false;
      }
      try {
        return (
          new TextEncoder().encode(JSON.stringify(value)).byteLength <=
          MAX_REVIEW_DOCUMENT_JSON_BYTES
        );
      } catch {
        return false;
      }
    },
    { message: "document exceeds the maximum JSON byte budget" },
  );

export const pagesReviewPublishInputSchema = z.strictObject({
  pageId: z.uuid(),
  /**
   * The current full working state, which may still be ahead of its next
   * backup (D231): publishing uses the valid last local edit, so review must
   * validate the submitted state rather than the last confirmed backup.
   * Accepts any bounded versioned document envelope so invalid fields
   * (`destination`, `schedule`, etc.) are classified into field-linked
   * `blocked` issues rather than rejected generically at the RPC boundary.
   */
  document: reviewDocumentEnvelopeSchema,
});
export type PagesReviewPublishInput = z.infer<
  typeof pagesReviewPublishInputSchema
>;

/** Strict server-side readiness: `ready`, or field-linked issues (T06.12). */
export const pagesReviewPublishOutputSchema = z.strictObject({
  status: z.enum(["ready", "blocked"]),
  issues: z.array(publishReviewIssueSchema),
});
export type PagesReviewPublishOutput = z.infer<
  typeof pagesReviewPublishOutputSchema
>;

// --- Spec 7 publication pipeline (T07.02) -----------------------------------

/** Publication operation states exposed to the dashboard (T07.02). */
export const pagePublicationStatusSchema = z.enum([
  "queued",
  "publishing",
  "published",
  "failed",
  "superseded",
]);
export type PagePublicationStatus = z.infer<typeof pagePublicationStatusSchema>;

export const pagePublicationStepKindSchema = z.enum([
  "short_links",
  "origin_activation",
  "cache_purge",
  "share_image",
  "sitemap",
]);
export type PagePublicationStepKind = z.infer<
  typeof pagePublicationStepKindSchema
>;

export const pagePublicationStepStatusSchema = z.enum([
  "pending",
  "completed",
  "failed",
]);
export type PagePublicationStepStatus = z.infer<
  typeof pagePublicationStepStatusSchema
>;

export const pagePublicationStepViewSchema = z.strictObject({
  kind: pagePublicationStepKindSchema,
  required: z.boolean(),
  status: pagePublicationStepStatusSchema,
  attempts: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
  startedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
});
export type PagePublicationStepView = z.infer<
  typeof pagePublicationStepViewSchema
>;

export const pagePublicationViewSchema = z.strictObject({
  id: z.uuid(),
  pageId: z.uuid(),
  revisionId: z.uuid(),
  revisionNumber: z.number().int().positive(),
  status: pagePublicationStatusSchema,
  attemptStartedAt: z.iso.datetime().nullable(),
  attemptDeadlineAt: z.iso.datetime().nullable(),
  lastAttemptAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  failureReason: z.string().nullable(),
  steps: z.array(pagePublicationStepViewSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PagePublicationView = z.infer<typeof pagePublicationViewSchema>;

/** Purge confirmation vocabulary: disabled/failed can never report success. */
export const cachePurgeOutcomeSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("sent") }),
  z.strictObject({ status: z.literal("disabled"), reason: z.string() }),
  z.strictObject({ status: z.literal("failed"), code: z.string() }),
]);
export type CachePurgeOutcome = z.infer<typeof cachePurgeOutcomeSchema>;

export const pagesPublishInputSchema = z.strictObject({
  pageId: z.uuid(),
  /** Full current working state; validated server-side before any write. */
  document: reviewDocumentEnvelopeSchema,
});
export type PagesPublishInput = z.infer<typeof pagesPublishInputSchema>;

export const pagesPublishOutcomeSchema = z.enum([
  "noop",
  "publishing",
  "published",
  "queued",
  "blocked",
  "failed",
  "stale",
  "already_published",
]);
export type PagesPublishOutcome = z.infer<typeof pagesPublishOutcomeSchema>;

export const pagesPublishOutputSchema = z.strictObject({
  outcome: pagesPublishOutcomeSchema,
  issues: z.array(publishReviewIssueSchema),
  publication: pagePublicationViewSchema.nullable(),
});
export type PagesPublishOutput = z.infer<typeof pagesPublishOutputSchema>;

export const pagesPublicationInputSchema = z.strictObject({
  pageId: z.uuid(),
});
export type PagesPublicationInput = z.infer<typeof pagesPublicationInputSchema>;

export const pagesPublicationOutputSchema = z.strictObject({
  pageId: z.uuid(),
  pageStatus: pageStatusSchema,
  publishedVersionId: z.uuid().nullable(),
  publishedAt: z.iso.datetime().nullable(),
  publication: pagePublicationViewSchema.nullable(),
});
export type PagesPublicationOutput = z.infer<
  typeof pagesPublicationOutputSchema
>;

export const pagesRetryPublishInputSchema = z.strictObject({
  pageId: z.uuid(),
  publicationId: z.uuid().optional(),
});
export type PagesRetryPublishInput = z.infer<
  typeof pagesRetryPublishInputSchema
>;

export const pagesRetryPublishOutputSchema = pagesPublishOutputSchema;
export type PagesRetryPublishOutput = z.infer<
  typeof pagesRetryPublishOutputSchema
>;

export const pagesUnpublishInputSchema = z.strictObject({
  pageId: z.uuid(),
});
export type PagesUnpublishInput = z.infer<typeof pagesUnpublishInputSchema>;

export const pagesUnpublishOutputSchema = z.strictObject({
  pageId: z.uuid(),
  status: z.literal("unpublished"),
  purged: cachePurgeOutcomeSchema,
});
export type PagesUnpublishOutput = z.infer<typeof pagesUnpublishOutputSchema>;

export const pagesContract = {
  list: oc
    .route({
      method: "POST",
      path: "/pages/list",
      summary: "Owner-scoped page list with search and cursor batches",
    })
    .input(pagesListInputSchema)
    .output(pagesListOutputSchema)
    .errors(declaredErrors),
  create: oc
    .route({
      method: "POST",
      path: "/pages/create",
      summary: "Create a page claiming title and slug atomically",
    })
    .input(pagesCreateInputSchema)
    .output(pageSummarySchema)
    .errors(declaredErrors),
  renameTitle: oc
    .route({
      method: "POST",
      path: "/pages/rename-title",
      summary: "Rename the dashboard management title",
    })
    .input(pagesRenameTitleInputSchema)
    .output(pageSummarySchema)
    .errors(declaredErrors),
  duplicate: oc
    .route({
      method: "POST",
      path: "/pages/duplicate",
      summary: "Duplicate a page with new identity and claimed slug",
    })
    .input(pagesDuplicateInputSchema)
    .output(pageSummarySchema)
    .errors(declaredErrors),
  delete: oc
    .route({
      method: "POST",
      path: "/pages/delete",
      summary: "Permanently delete a page after typed slug confirmation",
    })
    .input(pagesDeleteInputSchema)
    .output(pagesDeleteOutputSchema)
    .errors(declaredErrors),
  getDraft: oc
    .route({
      method: "POST",
      path: "/pages/get-draft",
      summary: "Read the owner-scoped confirmed draft backup",
    })
    .input(pagesGetDraftInputSchema)
    .output(pagesGetDraftOutputSchema)
    .errors(declaredErrors),
  saveDraft: oc
    .route({
      method: "POST",
      path: "/pages/save-draft",
      summary: "Conditionally back up validated draft JSON",
    })
    .input(pagesSaveDraftInputSchema)
    .output(pagesSaveDraftOutputSchema)
    .errors(declaredErrors),
  reviewPublish: oc
    .route({
      method: "POST",
      path: "/pages/review-publish",
      summary: "Strict server-side publish validation of the current state",
    })
    .input(pagesReviewPublishInputSchema)
    .output(pagesReviewPublishOutputSchema)
    .errors(declaredErrors),
  publish: oc
    .route({
      method: "POST",
      path: "/pages/publish",
      summary: "Validate, snapshot and publish a page revision atomically",
    })
    .input(pagesPublishInputSchema)
    .output(pagesPublishOutputSchema)
    .errors(declaredErrors),
  publication: oc
    .route({
      method: "POST",
      path: "/pages/publication",
      summary: "Read the current publication operation for a page",
    })
    .input(pagesPublicationInputSchema)
    .output(pagesPublicationOutputSchema)
    .errors(declaredErrors),
  retryPublish: oc
    .route({
      method: "POST",
      path: "/pages/retry-publish",
      summary: "Resume incomplete publish steps for the original revision",
    })
    .input(pagesRetryPublishInputSchema)
    .output(pagesRetryPublishOutputSchema)
    .errors(declaredErrors),
  unpublish: oc
    .route({
      method: "POST",
      path: "/pages/unpublish",
      summary: "Take the page offline and purge the public URL",
    })
    .input(pagesUnpublishInputSchema)
    .output(pagesUnpublishOutputSchema)
    .errors(declaredErrors),
};
