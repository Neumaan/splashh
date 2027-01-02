import { limits } from "@saas/config/limits";
import {
  curatedFontColdLoadBytes,
  curatedFontFamilyKeys,
  isCuratedFontFamilyDelivered,
  type CuratedFontFamilyKey,
} from "@saas/config/fonts";
import { z } from "zod";

import {
  blockPublishSchema,
  futurePageDocumentSchema,
  pageDocumentV1DraftSchema,
  pageDocumentV1PublishSchema,
} from "./page-document";

/**
 * The shared publish-review contract (T06.12, D231–D233, D235, D237, D238): one
 * collector turns any working-state document into field-linked readiness
 * issues, and one procedure exposes it as the server-side check creators run
 * before handing content to the real Publish workflow (T08.09, D241). The same
 * function serves the editor's early feedback and the server's binding
 * validation, so the two can never drift. Public link safety stays with Spec 7
 * and entitlement stays with T13.01; this contract owns content readiness only.
 * T08.06 adds the section container: issue paths may descend one extra
 * `(blocks, index)` pair into a section's children, a section's own fields
 * report under the section's id, and asset references are collected from
 * nested children.
 */

/** The issue vocabulary the editor and the server share. */
export const publishReviewIssueKindSchema = z.enum([
  "structural",
  "incomplete-input",
  "destination",
  "asset",
  "schedule",
  "pending-input",
  "font",
]);
export type PublishReviewIssueKind = z.infer<
  typeof publishReviewIssueKindSchema
>;

/** One readiness issue linked to the field it belongs to (T06.12). */
export const publishReviewIssueSchema = z.strictObject({
  kind: publishReviewIssueKindSchema,
  /** The block or section the issue belongs to, or `null` for document fields. */
  blockId: z.uuid().nullable(),
  /** Field key relative to the block (`data.alt`) or the document (`profile.displayName`). */
  field: z.string().min(1).max(limits.content.reviewFieldMaxChars),
  /** Optional server explanation, e.g. why a destination is unresolved. */
  reason: z.string().min(1).max(limits.content.reviewFieldMaxChars).optional(),
});
export type PublishReviewIssue = z.infer<typeof publishReviewIssueSchema>;

/** The field reported for document-level issues such as the byte cap. */
const DOCUMENT_FIELD = "document";

interface ZodIssueLike {
  readonly path: readonly PropertyKey[];
  readonly code: string | number | undefined;
  readonly origin?: string | undefined;
  readonly minimum?: number | bigint | undefined;
  readonly input?: unknown;
}

/** One `(blocks, index)` path segment pair consumes two path entries. */
const PATH_PAIR_LENGTH = 2;
/** The `minimum` an array-origin `too_small` reports for "at least one item". */
const MINIMUM_CONTENT_ITEMS = 1;

/**
 * Strips the leading `(blocks, index)` pairs of an issue path: one pair for a
 * top-level item, two when the item is a section and the issue belongs to one
 * of its children (T08.06). What remains is the field relative to the
 * reporting item.
 */
function stripBlocksPath(path: readonly PropertyKey[]): readonly PropertyKey[] {
  let start = 0;
  while (
    path[start] === "blocks" &&
    typeof path[start + 1] === "number" &&
    start + PATH_PAIR_LENGTH <= path.length
  ) {
    start += PATH_PAIR_LENGTH;
  }
  return path.slice(start);
}

function fieldFromPath(path: readonly PropertyKey[]): string {
  const joined = stripBlocksPath(path)
    .map((part) => String(part))
    .join(".");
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

/**
 * Follows one leading `(blocks, index)` pair into the item at that index:
 * either a top-level block or a section (T08.06).
 */
function itemAtPath(
  document: unknown,
  path: readonly PropertyKey[],
): Record<string, unknown> | undefined {
  const index = blockIndexFromPath(path);
  if (index === null || !isRecord(document)) {
    return undefined;
  }
  const blocks = document["blocks"];
  if (!Array.isArray(blocks) || index >= blocks.length) {
    return undefined;
  }
  const item = blocks[index];
  return isRecord(item) ? item : undefined;
}

/**
 * Resolves the reporting item's id for an issue path: a top-level block, a
 * section's own field, or a section child when the path descends through a
 * second `(blocks, index)` pair (T08.06).
 */
function blockIdFromDocument(
  document: unknown,
  path: readonly PropertyKey[],
): string | null {
  const item = itemAtPath(document, path);
  if (item === undefined) {
    return null;
  }
  const childIndex = path[PATH_PAIR_LENGTH + 1];
  const children = item["blocks"];
  if (
    path[PATH_PAIR_LENGTH] === "blocks" &&
    typeof childIndex === "number" &&
    Array.isArray(children) &&
    childIndex < children.length
  ) {
    const child = children[childIndex];
    return isRecord(child) ? validBlockIdOrNull(child["id"]) : null;
  }
  return validBlockIdOrNull(item["id"]);
}

function validBlockIdOrNull(value: unknown): string | null {
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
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
 * different, specific error. An empty collection where content is required
 * counts as absent (an empty section's children, T08.06). Only creator-facing
 * fields count as incomplete input; a missing envelope key or a malformed
 * document shape is structural.
 */
function isMissingValueIssue(issue: ZodIssueLike): boolean {
  if (issue.code === "invalid_type" && issue.input === undefined) {
    return true;
  }
  // An empty array where content is required counts as absent (an empty
  // section's children, T08.06): zod reports an array-origin `too_small`
  // against a minimum of one item.
  return (
    issue.code === "too_small" &&
    issue.origin === "array" &&
    issue.minimum === MINIMUM_CONTENT_ITEMS
  );
}

/** True for the creator-facing fields a draft may legitimately leave unset. */
function isCreatorFieldPath(path: readonly PropertyKey[]): boolean {
  const fieldPath = stripBlocksPath(path);
  const strippedPairs = (path.length - fieldPath.length) / PATH_PAIR_LENGTH;
  if (fieldPath.length === 0) {
    return false;
  }
  const head = fieldPath[0];
  if (head === "profile" || head === "data") {
    return true;
  }
  // A section's own creator-facing fields: its name, its navigation entry and
  // the children a draft may still hold empty (T08.06). A bare top-level
  // `blocks` (the document envelope's missing block list) stays structural.
  if (strippedPairs > 0 && head === "blocks") {
    return true;
  }
  return head === "name" || head === "navigation";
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
  const fontIssues = collectThemeFontIssues(draft.data);
  const publishable = pageDocumentV1PublishSchema.safeParse(draft.data);
  if (publishable.success) {
    return fontIssues;
  }
  return [
    ...publishable.error.issues.map((issue) =>
      toReviewIssue(issue, blockIdFromDocument(draft.data, issue.path)),
    ),
    ...fontIssues,
  ];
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

/**
 * Walks one top-level item (T08.06): a block contributes its own references,
 * a section contributes each child's, whatever the draft holds.
 */
function collectAssetReferencesFromItem(
  item: unknown,
  references: PublishAssetReference[],
): void {
  if (isRecord(item) && item["type"] === "section") {
    const children = item["blocks"];
    if (Array.isArray(children)) {
      for (const child of children) {
        collectAssetReferencesFromBlock(child, references);
      }
    }
    return;
  }
  collectAssetReferencesFromBlock(item, references);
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

/** One font selection found wherever a theme can declare fonts (T08.03). */
export interface ThemeFontSelection {
  /** The review field the selection belongs to; block overrides carry their block id. */
  readonly blockId: string | null;
  readonly field: string;
  /** The curated family key, when the slot selects a curated face. */
  readonly font: string | undefined;
  /** The uploaded font asset overriding the curated face, when the slot selects one. */
  readonly assetId: string | undefined;
}

const FONT_SLOTS = ["headingFont", "bodyFont"] as const;

/**
 * Walks every home a theme can declare fonts in (both variants, the
 * block-type defaults and the section/block overrides), because every
 * selection contributes to what a published page loads.
 */
export function collectThemeFontSelections(
  document: unknown,
): readonly ThemeFontSelection[] {
  if (!isRecord(document)) {
    return [];
  }
  const theme = document["theme"];
  if (!isRecord(theme)) {
    return [];
  }
  const selections: ThemeFontSelection[] = [];
  for (const variant of ["light", "dark"] as const) {
    readTypography(
      theme[variant],
      `theme.${variant}.typography`,
      null,
      selections,
    );
  }
  readTypeDefaultTypography(theme, selections);
  readOverrideTypography(theme, selections);
  return selections;
}

function readTypography(
  values: unknown,
  fieldPrefix: string,
  blockId: string | null,
  selections: ThemeFontSelection[],
): void {
  if (!isRecord(values)) {
    return;
  }
  const typography = values["typography"];
  if (!isRecord(typography)) {
    return;
  }
  for (const slot of FONT_SLOTS) {
    const font = typography[slot];
    if (typeof font === "string" && font.length > 0) {
      selections.push({
        blockId,
        field: `${fieldPrefix}.${slot}`,
        font,
        assetId: undefined,
      });
    }
    const assetId = typography[`${slot}AssetId`];
    if (typeof assetId === "string" && assetId.length > 0) {
      selections.push({
        blockId,
        field: `${fieldPrefix}.${slot}AssetId`,
        font: undefined,
        assetId,
      });
    }
  }
}

function readTypeDefaultTypography(
  theme: Record<string, unknown>,
  selections: ThemeFontSelection[],
): void {
  const typeDefaults = theme["typeDefaults"];
  if (!isRecord(typeDefaults)) {
    return;
  }
  for (const blockType of Object.keys(typeDefaults)) {
    readTypography(
      typeDefaults[blockType],
      `theme.typeDefaults.${blockType}.typography`,
      null,
      selections,
    );
  }
}

function readOverrideTypography(
  theme: Record<string, unknown>,
  selections: ThemeFontSelection[],
): void {
  const overrides = theme["overrides"];
  if (!isRecord(overrides)) {
    return;
  }
  const blocks = overrides["blocks"];
  if (isRecord(blocks)) {
    for (const blockId of Object.keys(blocks)) {
      readTypography(
        blocks[blockId],
        "theme.typography",
        validBlockIdOrNull(blockId),
        selections,
      );
    }
  }
  const sections = overrides["sections"];
  if (isRecord(sections)) {
    for (const sectionId of Object.keys(sections)) {
      readTypography(
        sections[sectionId],
        `theme.overrides.sections.${sectionId}.typography`,
        null,
        selections,
      );
    }
  }
}

function collectThemeFontAssetReferences(
  document: Record<string, unknown>,
  references: PublishAssetReference[],
): void {
  for (const selection of collectThemeFontSelections(document)) {
    if (selection.assetId !== undefined) {
      references.push({
        blockId: selection.blockId,
        field: selection.field,
        assetId: selection.assetId,
      });
    }
  }
}

/** Stable server reasons the editor maps to actionable copy. */
export const FONT_FAMILY_PENDING_REASON = "font_delivery.family_pending";
export const FONT_UPLOADED_REASON = "font_delivery.uploaded";
export const FONT_BUDGET_REASON = "font_budget.exceeded";

/** The font policy the classification runs against; the real values come from config. */
export interface ThemeFontPolicy {
  /** D223's initial-font ceiling in bytes. */
  readonly ceilingBytes: number;
  /** The measured cold-load bytes for the delivered families a theme uses. */
  readonly coldLoadBytes: (families: readonly CuratedFontFamilyKey[]) => number;
  /** Whether a curated family's files are shipped on the public host. */
  readonly isDelivered: (key: CuratedFontFamilyKey) => boolean;
}

/** The confirmed font policy read from `@saas/config` (T08.03). */
export const themeFontPolicy: ThemeFontPolicy = {
  ceilingBytes: limits.budgets.initialFontsKib * limits.budgets.kibBytes,
  coldLoadBytes: curatedFontColdLoadBytes,
  isDelivered: isCuratedFontFamilyDelivered,
};

/**
 * The theme font readiness rules (T08.03, CUS-03): a curated family whose
 * self-hosted files have not shipped blocks Publish instead of being silently
 * substituted (O-S8-06); an uploaded font stays private until public font
 * delivery and the entitlement gate exist (O-S6-01, T13.01); and the measured
 * cold-load bytes of every contributing family must stay inside D223's
 * initial-font ceiling. The pure classification takes the policy so callers
 * and tests can pin it; `collectThemeFontIssues` applies the confirmed one.
 */
export function fontIssuesForSelections(
  selections: readonly ThemeFontSelection[],
  policy: ThemeFontPolicy,
): readonly PublishReviewIssue[] {
  const issues: PublishReviewIssue[] = [];
  const familiesUsed = new Set<CuratedFontFamilyKey>();
  for (const selection of selections) {
    if (
      selection.font !== undefined &&
      isCuratedFontFamilyKey(selection.font) &&
      !policy.isDelivered(selection.font)
    ) {
      issues.push({
        kind: "font",
        blockId: selection.blockId,
        field: selection.field,
        reason: FONT_FAMILY_PENDING_REASON,
      });
    } else if (
      selection.font !== undefined &&
      isCuratedFontFamilyKey(selection.font)
    ) {
      familiesUsed.add(selection.font);
    }
    if (selection.assetId !== undefined) {
      issues.push({
        kind: "font",
        blockId: selection.blockId,
        field: selection.field,
        reason: FONT_UPLOADED_REASON,
      });
    }
  }
  if (policy.coldLoadBytes([...familiesUsed]) > policy.ceilingBytes) {
    issues.push({
      kind: "font",
      blockId: null,
      field: "theme.typography",
      reason: FONT_BUDGET_REASON,
    });
  }
  return issues;
}

/** Collects the font readiness issues of a draft document's theme (T08.03). */
export function collectThemeFontIssues(
  document: unknown,
): readonly PublishReviewIssue[] {
  if (!isRecord(document)) {
    return [];
  }
  return fontIssuesForSelections(
    collectThemeFontSelections(document),
    themeFontPolicy,
  );
}

function isCuratedFontFamilyKey(key: string): key is CuratedFontFamilyKey {
  for (const family of curatedFontFamilyKeys) {
    if (family === key) {
      return true;
    }
  }
  return false;
}

/**
 * Collects the media assets referenced by a draft document (T06.11, T06.12,
 * T06.13, T08.03): the page-profile avatar by `profile.avatarAssetId`, Image
 * placements by `data.assetId` and Link thumbnails by `data.thumbnailAssetId`,
 * image backdrops by `theme.<variant>.backdrop.assetId` and uploaded fonts by
 * the theme's typography asset slots (variants, type defaults and
 * section/block overrides), including blocks nested inside section containers
 * (T08.06). Accepts `unknown` so server review can still surface unready/unowned
 * asset issues on valid blocks even when another block or the profile fails
 * draft-schema validation; an unready or unowned avatar blocks Publish (D238).
 * Block references include children nested in section containers (T08.06).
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
  collectThemeFontAssetReferences(document, references);
  const blocks = document["blocks"];
  if (!Array.isArray(blocks)) {
    return references;
  }
  for (const item of blocks) {
    collectAssetReferencesFromItem(item, references);
  }
  return references;
}
