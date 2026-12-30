import { limits } from "@saas/config/limits";
import { z } from "zod";

import {
  blockPublishSchema,
  futurePageDocumentSchema,
  pageDocumentV1DraftSchema,
  pageDocumentV1PublishSchema,
} from "./page-document";

/**
 * The shared publish-review contract (T06.12, D233, D231–D233, D237–D238): one
 * collector turns any working-state document into field-linked readiness
 * issues, and one procedure exposes it as the server-side check creators run
 * before handing content to the real Publish workflow (T08.09, D241). The same
 * function serves the editor's early feedback and the server's binding
 * validation, so the two can never drift. Public link safety stays with Spec 7
 * and entitlement stays with T13.01; this contract owns content readiness only.
 */

/** The issue vocabulary the editor and the server share. */
export const publishReviewIssueKindSchema = z.enum([
  "structural",
  "incomplete-input",
  "destination",
  "asset",
  "schedule",
  "pending-input",
]);
export type PublishReviewIssueKind = z.infer<
  typeof publishReviewIssueKindSchema
>;

/** One readiness issue linked to the field it belongs to (T06.12). */
export const publishReviewIssueSchema = z.strictObject({
  kind: publishReviewIssueKindSchema,
  /** The block the issue belongs to, or `null` for page-profile/document fields. */
  blockId: z.uuid().nullable(),
  /** Field key relative to the block (`data.alt`) or the document (`profile.displayName`). */
  field: z.string().min(1).max(limits.content.reviewFieldMaxChars),
  /** Optional server explanation, e.g. why a destination is unresolved. */
  reason: z.string().min(1).max(limits.content.reviewFieldMaxChars).optional(),
});
export type PublishReviewIssue = z.infer<typeof publishReviewIssueSchema>;

/** The field reported for document-level issues such as the byte cap. */
const DOCUMENT_FIELD = "document";

/** `blocks.<index>.<field>` paths begin their block-relative field at index 2. */
const BLOCK_PATH_FIELD_START = 2;

interface ZodIssueLike {
  readonly path: readonly PropertyKey[];
  readonly code: string | number | undefined;
  readonly input?: unknown;
}

function fieldFromPath(path: readonly PropertyKey[]): string {
  const joined =
    path[0] === "blocks" && typeof path[1] === "number"
      ? path
          .slice(BLOCK_PATH_FIELD_START)
          .map((part) => String(part))
          .join(".")
      : path.map((part) => String(part)).join(".");
  const raw = joined.length > 0 ? joined : DOCUMENT_FIELD;
  return raw.slice(0, limits.content.reviewFieldMaxChars);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const uuidSchema = z.uuid();

function blockIndexFromPath(path: readonly PropertyKey[]): number | null {
  if (path[0] !== "blocks" || typeof path[1] !== "number") {
    return null;
  }
  return path[1];
}

function validBlockIdOrNull(value: unknown): string | null {
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function blockIdFromDocument(
  document: unknown,
  path: readonly PropertyKey[],
): string | null {
  const index = blockIndexFromPath(path);
  if (index === null || !isRecord(document)) {
    return null;
  }
  const blocks = document["blocks"];
  if (!Array.isArray(blocks) || index >= blocks.length) {
    return null;
  }
  const block = blocks[index];
  return isRecord(block) ? validBlockIdOrNull(block["id"]) : null;
}

function toReviewIssue(
  issue: ZodIssueLike,
  blockId: string | null,
): PublishReviewIssue {
  const field = fieldFromPath(issue.path);
  return {
    kind: classifyIssue(issue, field),
    blockId,
    field,
  };
}

/**
 * D233: a publish-required value that is simply absent is incomplete input the
 * draft legitimately holds, while a present value that fails its validator is a
 * different, specific error. Only creator-facing fields (the profile and every
 * block's `data`) count as incomplete input; a missing envelope key or a
 * malformed document shape is structural.
 */
function isMissingValueIssue(issue: ZodIssueLike): boolean {
  return issue.code === "invalid_type" && issue.input === undefined;
}

/** True for the creator-facing fields a draft may legitimately leave unset. */
function isCreatorFieldPath(path: readonly PropertyKey[]): boolean {
  if (path.length === 0) {
    return false;
  }
  const first = path[0];
  if (first === "profile" || first === "data") {
    return true;
  }
  // A `blocks.<index>.data...` path needs its three leading segments present.
  const BLOCK_DATA_PREFIX = 3;
  return (
    first === "blocks" && path.length >= BLOCK_DATA_PREFIX && path[2] === "data"
  );
}

function lastFieldKey(field: string): string {
  const parts = field.split(".");
  return parts[parts.length - 1] ?? field;
}

/**
 * Classifies one publish-schema issue by the ticket's vocabulary: missing
 * values are incomplete input; destination fields (D235) and schedule windows
 * (D237) name their own kinds; everything else is structural.
 */
function classifyIssue(
  issue: ZodIssueLike,
  field: string,
): PublishReviewIssueKind {
  if (isMissingValueIssue(issue)) {
    return isCreatorFieldPath(issue.path) ? "incomplete-input" : "structural";
  }
  const lastKey = lastFieldKey(field);
  if (lastKey === "destination" || lastKey === "url") {
    return "destination";
  }
  if (
    lastKey === "startsAt" ||
    lastKey === "endsAt" ||
    lastKey === "timeZone"
  ) {
    return "schedule";
  }
  return "structural";
}

/** The readiness issue a preserved future-version document reports (D233). */
const FUTURE_VERSION_ISSUE: PublishReviewIssue = {
  kind: "structural",
  blockId: null,
  field: "schemaVersion",
};

/**
 * Collects every field-level publish-readiness issue in the current working
 * state (T06.12): structural schema violations, publish-required values still
 * missing, invalid destinations and schedule windows, linked to their fields.
 * Draft and publish share their field validators (D233), so a present value
 * that violates one fails the draft schema first and is classified through the
 * same vocabulary, while only absent values are publish-completeness issues.
 * Invalid pending field input never travels with the document (D232) and is
 * the caller's local addition with the `pending-input` kind. Future-version
 * documents are preserved and reported, never edited or dropped (D233).
 */
export function collectPublishReviewIssues(
  document: unknown,
): readonly PublishReviewIssue[] {
  if (futurePageDocumentSchema.safeParse(document).success) {
    return [FUTURE_VERSION_ISSUE];
  }
  const draft = pageDocumentV1DraftSchema.safeParse(document);
  if (!draft.success) {
    return draft.error.issues.map((issue) =>
      toReviewIssue(issue, blockIdFromDocument(document, issue.path)),
    );
  }
  const publishable = pageDocumentV1PublishSchema.safeParse(draft.data);
  if (publishable.success) {
    return [];
  }
  return publishable.error.issues.map((issue) =>
    toReviewIssue(issue, blockIdFromDocument(draft.data, issue.path)),
  );
}

/** One referenced media asset with the field that references it (T06.11, T06.13 seam). */
export const publishAssetReferenceSchema = z.strictObject({
  /** Owning block `id`, or `null` for a page-profile reference such as the avatar. */
  blockId: z.uuid().nullable(),
  field: z.string().min(1).max(limits.content.reviewFieldMaxChars),
  /** Kept as a non-empty string so malformed IDs still surface as unready asset issues. */
  assetId: z.string().min(1).max(limits.content.reviewFieldMaxChars),
});
export type PublishAssetReference = z.infer<typeof publishAssetReferenceSchema>;

function blockIdFromUnknownBlock(block: unknown): string | null {
  return isRecord(block) ? validBlockIdOrNull(block["id"]) : null;
}

/**
 * Collects the readiness issues of one block against its strict publish
 * schema (D229, D233), classified through the shared vocabulary and linked to
 * the block's own fields. The editor uses this for per-block early feedback
 * while the document-level collector serves whole-page review.
 */
export function collectBlockPublishReadinessIssues(
  block: unknown,
): readonly PublishReviewIssue[] {
  const parsed = blockPublishSchema.safeParse(block);
  if (parsed.success) {
    return [];
  }
  const blockId = blockIdFromUnknownBlock(block);
  return parsed.error.issues.map((issue) => toReviewIssue(issue, blockId));
}

function collectAssetReferencesFromBlock(
  block: unknown,
  references: PublishAssetReference[],
): void {
  if (!isRecord(block)) {
    return;
  }
  const blockId = validBlockIdOrNull(block["id"]);
  const data = block["data"];
  if (blockId === null || !isRecord(data)) {
    return;
  }
  const type = block["type"];
  if (type === "image") {
    const assetId = data["assetId"];
    if (typeof assetId === "string" && assetId.length > 0) {
      references.push({ blockId, field: "data.assetId", assetId });
    }
  } else if (type === "link") {
    const assetId = data["thumbnailAssetId"];
    if (typeof assetId === "string" && assetId.length > 0) {
      references.push({ blockId, field: "data.thumbnailAssetId", assetId });
    }
  }
}

function collectProfileAssetReferences(
  document: Record<string, unknown>,
  references: PublishAssetReference[],
): void {
  const profile = document["profile"];
  if (!isRecord(profile)) {
    return;
  }
  const assetId = profile["avatarAssetId"];
  if (typeof assetId === "string" && assetId.length > 0) {
    references.push({
      blockId: null,
      field: "profile.avatarAssetId",
      assetId,
    });
  }
}

/** One ready uploaded still-image backdrop asset a theme variant references. */
function collectThemeAssetReferences(
  document: Record<string, unknown>,
  references: PublishAssetReference[],
): void {
  const theme = document["theme"];
  if (!isRecord(theme)) {
    return;
  }
  for (const variant of ["light", "dark"] as const) {
    const values = theme[variant];
    if (!isRecord(values)) {
      continue;
    }
    const backdrop = values["backdrop"];
    if (
      isRecord(backdrop) &&
      backdrop["kind"] === "image" &&
      typeof backdrop["assetId"] === "string" &&
      backdrop["assetId"].length > 0
    ) {
      references.push({
        blockId: null,
        field: `theme.${variant}.backdrop.assetId`,
        assetId: backdrop["assetId"],
      });
    }
  }
}

/**
 * Collects the media assets referenced by a draft document (T06.11, T06.12,
 * T06.13): the page-profile avatar by `profile.avatarAssetId`, Image
 * placements by `data.assetId` and Link thumbnails by `data.thumbnailAssetId`.
 * Accepts `unknown` so server review can still surface unready/unowned asset
 * issues on valid blocks even when another block or the profile fails
 * draft-schema validation; an unready or unowned avatar blocks Publish (D238).
 */
export function collectAssetReferences(
  document: unknown,
): readonly PublishAssetReference[] {
  if (!isRecord(document)) {
    return [];
  }
  const references: PublishAssetReference[] = [];
  collectProfileAssetReferences(document, references);
  collectThemeAssetReferences(document, references);
  const blocks = document["blocks"];
  if (!Array.isArray(blocks)) {
    return references;
  }
  for (const block of blocks) {
    collectAssetReferencesFromBlock(block, references);
  }
  return references;
}
