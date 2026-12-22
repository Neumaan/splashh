import {
  collectBlockPublishReadinessIssues,
  collectPublishReviewIssues,
  linkDestinationSchema,
  normalizeEmailDestination,
  normalizePhoneDestination,
  pageDocumentV1PublishSchema,
  socialItemSchema,
  type BlockDraft,
  type BlockPublish,
  type BlockType,
  type LinkDestination,
  type PageDocumentV1Draft,
  type PageDocumentV1Publish,
  type PublishReviewIssue,
  type PublishReviewIssueKind,
  type SocialNetwork,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

import type { PendingInputEntry } from "./working-copy";

/**
 * Content-block editor model and readiness helpers (T06.06, T06.12, D229,
 * D232–D235, D238): Header, Text, Divider, Image and Social icons share
 * creation, social destination normalization and publish-readiness checks with
 * the inspector forms. The readiness checks delegate to the shared
 * publish-review contract, so the editor's early feedback and the server's
 * binding validation use one vocabulary and can never drift. Every bound
 * comes from `@saas/config` or the shared contract.
 */

export type PublishReadinessIssueKind = PublishReviewIssueKind;
export type PublishReadinessIssue = PublishReviewIssue;

export const CONTENT_BLOCK_TYPES = [
  "header",
  "text",
  "divider",
  "image",
  "social-icons",
] as const;

export type ContentBlockType = (typeof CONTENT_BLOCK_TYPES)[number];

export type ContentBlockDraft = Extract<BlockDraft, { type: ContentBlockType }>;
export type HeaderBlockDraft = Extract<BlockDraft, { type: "header" }>;
export type TextBlockDraft = Extract<BlockDraft, { type: "text" }>;
export type DividerBlockDraft = Extract<BlockDraft, { type: "divider" }>;
export type ImageBlockDraft = Extract<BlockDraft, { type: "image" }>;
export type SocialIconsBlockDraft = Extract<
  BlockDraft,
  { type: "social-icons" }
>;
export type SocialItemDraft = NonNullable<
  SocialIconsBlockDraft["data"]["items"]
>[number];

export function isContentBlockType(type: BlockType): type is ContentBlockType {
  return (CONTENT_BLOCK_TYPES as readonly BlockType[]).includes(type);
}

/**
 * Creates an empty but contract-valid draft block for a content type. The
 * draft schema allows missing required values, so a newly added block autosaves
 * immediately and only fails publish readiness until completed.
 */
export function createContentBlockDraft(
  type: ContentBlockType,
  id: string = globalThis.crypto.randomUUID(),
): ContentBlockDraft {
  const envelope = {
    id,
    placement: {},
    visibility: { hidden: false, pinned: false },
  };
  switch (type) {
    case "header":
      return { ...envelope, type: "header", data: {} };
    case "text":
      return { ...envelope, type: "text", data: {} };
    case "divider":
      return { ...envelope, type: "divider", data: {} };
    case "image":
      return { ...envelope, type: "image", data: {} };
    case "social-icons":
      return { ...envelope, type: "social-icons", data: {} };
    default:
      throw new TypeError("unreachable content block type");
  }
}

/**
 * True when a social/contact network accepts explicit email or phone input and
 * therefore needs the public-contact disclosure (D235).
 */
export function isPublicContactNetwork(network: SocialNetwork): boolean {
  return network === "email" || network === "phone";
}

/**
 * Converts explicit editor input into the canonical `LinkDestination`:
 * email and phone input is normalized from tolerated human formatting; named
 * networks and Website require a complete web URL that satisfies the network
 * host policy. Empty or invalid input returns `undefined`.
 */
export function normalizeSocialDestination(
  network: SocialNetwork,
  raw: string,
): LinkDestination | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (network === "email") {
    return normalizeEmailDestination(trimmed);
  }
  if (network === "phone") {
    return normalizePhoneDestination(trimmed);
  }
  if (trimmed.length > limits.content.destinationChars) {
    return undefined;
  }
  const parsed = socialItemSchema.safeParse({ network, url: trimmed });
  return parsed.success ? parsed.data.url : undefined;
}

/**
 * The editor-friendly view of a stored social destination. Email shows the
 * address without `mailto:` and Phone shows the normalized `+` number so the
 * creator edits the same explicit value they typed.
 */
export function socialInputValue(
  network: SocialNetwork,
  destination: string | undefined,
): string {
  if (destination === undefined) {
    return "";
  }
  if (network === "email" && destination.startsWith("mailto:")) {
    return destination.slice("mailto:".length);
  }
  if (network === "phone" && destination.startsWith("tel:")) {
    return destination.slice("tel:".length);
  }
  return destination;
}

/** The destination validation for an optional linked image (D235). */
export function normalizeImageDestination(
  raw: string,
): LinkDestination | undefined | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const parsed = linkDestinationSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : null;
}

export interface PublishReadiness {
  readonly ready: boolean;
  readonly issues: readonly PublishReviewIssue[];
}

function pendingIssues(
  pending: readonly PendingInputEntry[],
): readonly PublishReviewIssue[] {
  return pending.map((entry) => ({
    blockId: entry.blockId,
    field: entry.field,
    kind: "pending-input" as const,
  }));
}

/**
 * D232/D238: invalid pending field input always blocks Publish; a block whose
 * data is incomplete or invalid for the strict publish schema (for example a
 * meaningful Image with missing alt) fails readiness while remaining a safe
 * draft. Issues are collected and classified by the shared contract.
 */
export function evaluateBlockPublishReadiness(
  block: BlockDraft | BlockPublish,
  pending: readonly PendingInputEntry[],
): PublishReadiness {
  const issues = [
    ...collectBlockPublishReadinessIssues(block),
    ...pendingIssues(pending.filter((entry) => entry.blockId === block.id)),
  ];
  return { ready: issues.length === 0, issues };
}

/** Document-level readiness across profile, blocks and pending field input. */
export function evaluateDocumentPublishReadiness(
  document: PageDocumentV1Draft,
  pending: readonly PendingInputEntry[],
): PublishReadiness {
  const issues = [
    ...collectPublishReviewIssues(document),
    ...pendingIssues(pending),
  ];
  return { ready: issues.length === 0, issues };
}

/** True when the document could be published without pending or schema errors. */
export function isDocumentPublishReady(
  document: PageDocumentV1Draft,
  pending: readonly PendingInputEntry[],
): boolean {
  return evaluateDocumentPublishReadiness(document, pending).ready;
}

/**
 * Returns the publish-valid document if ready, so callers guard the Publish
 * action without duplicating schema checks.
 */
export function publishableDocument(
  document: PageDocumentV1Draft,
  pending: readonly PendingInputEntry[],
): PageDocumentV1Publish | undefined {
  if (!isDocumentPublishReady(document, pending)) {
    return undefined;
  }
  const parsed = pageDocumentV1PublishSchema.safeParse(document);
  return parsed.success ? parsed.data : undefined;
}
