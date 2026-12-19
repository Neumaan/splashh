import { limits } from "@saas/config/limits";
import { linkIconKeys } from "@saas/config/link-visuals";
import { z } from "zod";

/**
 * The versioned page document contract (D233, D234, T06.01): a strict draft
 * schema, a strict publish schema sharing the same field validators, a
 * future-version schema that round-trips unknown documents verbatim, and the
 * union that is the persistence and transport entry point. Every bound comes
 * from `@saas/config`; no working-draft content is stored in Postgres (D231).
 */
export const PAGE_DOCUMENT_SCHEMA_VERSION = 1;

/** D233: the outer list is level one; two more levels may nest inside it. */
const LIST_NESTING_LEVELS = 3;
const TEL_MIN_DIGITS = 7;
const TEL_MAX_DIGITS = 15;
const TEL_PREFIX = "tel:+";
const MAILTO_PREFIX = "mailto:";
const MAX_DOCUMENT_JSON_BYTES =
  limits.content.documentJsonKib * limits.budgets.kibBytes;

// --- shared destinations (D235) ----------------------------------------------

const emailAddressSchema = z.email();

function parseAbsoluteUrl(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

/** Absolute https/http URL without embedded credentials (D235). */
function isWebDestinationUrl(value: string): boolean {
  if (!value.startsWith("https://") && !value.startsWith("http://")) {
    return false;
  }
  const url = parseAbsoluteUrl(value);
  return (
    url !== undefined &&
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.hostname.length > 0 &&
    url.username === "" &&
    url.password === ""
  );
}

/** One recipient, no headers and no query parameters (D235). */
function isSingleRecipientMailto(value: string): boolean {
  if (!value.startsWith(MAILTO_PREFIX)) {
    return false;
  }
  const address = value.slice(MAILTO_PREFIX.length);
  const carriesHeaders = address.includes("?") || address.includes("#");
  const carriesMoreRecipients = address.includes(",") || address.includes(";");
  return (
    !carriesHeaders &&
    !carriesMoreRecipients &&
    emailAddressSchema.safeParse(address).success
  );
}

/** A leading plus followed by 7 to 15 digits and nothing else (D235). */
function isNormalizedTelDestination(value: string): boolean {
  if (!value.startsWith(TEL_PREFIX)) {
    return false;
  }
  const digits = value.slice(TEL_PREFIX.length);
  const digitCountFits =
    digits.length >= TEL_MIN_DIGITS && digits.length <= TEL_MAX_DIGITS;
  return digitCountFits && /^[0-9]+$/u.test(digits);
}

/**
 * The shared LinkDestination: an absolute https/http URL without embedded
 * credentials, a single-recipient `mailto:`, or a normalized `tel:` number.
 */
export const linkDestinationSchema = z
  .string()
  .max(limits.content.destinationChars)
  .refine(
    (value) =>
      isWebDestinationUrl(value) ||
      isSingleRecipientMailto(value) ||
      isNormalizedTelDestination(value),
    {
      message:
        "destination must be an absolute http(s) URL without embedded credentials, a single-recipient mailto, or a tel number with a leading plus and 7 to 15 digits",
    },
  );
export type LinkDestination = z.infer<typeof linkDestinationSchema>;

/** The D235 destination kind: web links get tracked, contact links stay direct. */
export const linkTargetKindSchema = z.enum(["web", "email", "phone"]);
export type LinkTargetKind = z.infer<typeof linkTargetKindSchema>;

/**
 * Classifies a destination using the same four-scheme rules as
 * `linkDestinationSchema` (D235). Returns `null` for anything invalid so
 * callers can branch on the validated kind instead of re-deriving schemes.
 */
export function linkDestinationKind(
  destination: string,
): LinkTargetKind | null {
  if (isWebDestinationUrl(destination)) {
    return "web";
  }
  if (isSingleRecipientMailto(destination)) {
    return "email";
  }
  if (isNormalizedTelDestination(destination)) {
    return "phone";
  }
  return null;
}

/** Curated Phosphor visuals for a Link block (D235, T06.05). */
export const linkIconSchema = z.enum(linkIconKeys);
export type LinkIcon = z.infer<typeof linkIconSchema>;

// --- social networks and share URLs (D235, D236) -----------------------------

export const socialNetworkSchema = z.enum([
  "instagram",
  "youtube",
  "tiktok",
  "linkedin",
  "x",
  "facebook",
  "threads",
  "github",
  "spotify",
  "website",
  "email",
  "phone",
]);
export type SocialNetwork = z.infer<typeof socialNetworkSchema>;

/** Provider share URLs are https only (D236); parsing arrives with T06.07. */
const shareUrlSchema = z
  .string()
  .max(limits.content.destinationChars)
  .refine(isHttpsShareUrl, {
    message: "share url must be an absolute https URL",
  });

function isHttpsShareUrl(value: string): boolean {
  const url = parseAbsoluteUrl(value);
  return (
    url !== undefined &&
    url.protocol === "https:" &&
    url.hostname.length > 0 &&
    url.username === "" &&
    url.password === ""
  );
}

// --- block placement and visibility (D237) -----------------------------------

export const blockPlacementSchema = z.strictObject({
  alignment: z.enum(["left", "center", "right"]).optional(),
});
export type BlockPlacement = z.infer<typeof blockPlacementSchema>;

export const blockVisibilitySchema = z.strictObject({
  hidden: z.boolean().default(false),
  pinned: z.boolean().default(false),
  startsAt: z.iso.datetime().optional(),
  endsAt: z.iso.datetime().optional(),
});
export type BlockVisibility = z.infer<typeof blockVisibilitySchema>;

// --- structured text (D233) ---------------------------------------------------

const textRunNodeSchema = z.strictObject({
  type: z.literal("text"),
  value: z.string().min(1).max(limits.content.textBlock),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
});
export type TextRunNode = z.infer<typeof textRunNodeSchema>;

const textLinkRunNodeSchema = z.strictObject({
  type: z.literal("link"),
  destination: linkDestinationSchema,
  label: z.string().min(1).max(limits.text.linkTitle),
});
export type TextLinkRunNode = z.infer<typeof textLinkRunNodeSchema>;

const inlineRunNodeSchema = z.discriminatedUnion("type", [
  textRunNodeSchema,
  textLinkRunNodeSchema,
]);
export type InlineRunNode = z.infer<typeof inlineRunNodeSchema>;

const textParagraphNodeSchema = z.strictObject({
  type: z.literal("paragraph"),
  children: z.array(inlineRunNodeSchema),
});
export type TextParagraphNode = z.infer<typeof textParagraphNodeSchema>;

export interface TextListNode {
  type: "list";
  ordered: boolean;
  items: TextListItemNode[];
}
export interface TextListItemNode {
  children: InlineRunNode[];
  sublist?: TextListNode | undefined;
}

const textListNodeSchema: z.ZodType<TextListNode> = z.lazy(() =>
  z.strictObject({
    type: z.literal("list"),
    ordered: z.boolean(),
    items: z.array(textListItemNodeSchema),
  }),
);
const textListItemNodeSchema: z.ZodType<TextListItemNode> = z.lazy(() =>
  z.strictObject({
    children: z.array(inlineRunNodeSchema),
    sublist: textListNodeSchema.optional(),
  }),
);

const textNodeSchema = z.union([textParagraphNodeSchema, textListNodeSchema]);
export type TextNode = TextParagraphNode | TextListNode;

interface TextTreeStats {
  nodeCount: number;
  listDepth: number;
}

function paragraphNodeCount(paragraph: TextParagraphNode): number {
  return 1 + paragraph.children.length;
}

function listNodeStats(list: TextListNode, depth: number): TextTreeStats {
  let nodeCount = 1;
  let listDepth = depth;
  for (const item of list.items) {
    nodeCount += 1 + item.children.length;
    if (item.sublist !== undefined) {
      const nested = listNodeStats(item.sublist, depth + 1);
      nodeCount += nested.nodeCount;
      listDepth = Math.max(listDepth, nested.listDepth);
    }
  }
  return { nodeCount, listDepth };
}

function textTreeStats(nodes: readonly TextNode[]): TextTreeStats {
  let nodeCount = 0;
  let listDepth = 0;
  for (const node of nodes) {
    if (node.type === "paragraph") {
      nodeCount += paragraphNodeCount(node);
    } else {
      const stats = listNodeStats(node, 1);
      nodeCount += stats.nodeCount;
      listDepth = Math.max(listDepth, stats.listDepth);
    }
  }
  return { nodeCount, listDepth };
}

/**
 * Every node in the tree counts toward the per-block cap, and the outer list
 * is nesting level one (D233).
 */
function checkTextNodes(
  nodes: readonly TextNode[],
  ctx: z.RefinementCtx,
): void {
  const stats = textTreeStats(nodes);
  if (stats.nodeCount > limits.content.nodesPerBlock) {
    ctx.addIssue({
      code: "custom",
      message: `text nodes exceed the recursively counted per-block cap (${limits.content.nodesPerBlock})`,
    });
  }
  if (stats.listDepth > LIST_NESTING_LEVELS) {
    ctx.addIssue({
      code: "custom",
      message: `lists nest deeper than the allowed ${LIST_NESTING_LEVELS} levels`,
    });
  }
}

export const textNodesSchema = z
  .array(textNodeSchema)
  .superRefine(checkTextNodes);

// --- per-type block data (D229: the eight M1 types) --------------------------

interface LinkBlockDataShape {
  readonly title?: string | undefined;
  readonly destination?: string | undefined;
  readonly icon?: LinkIcon | undefined;
  readonly thumbnailAssetId?: string | undefined;
  readonly highlight?: boolean | undefined;
  readonly openInNewTab?: boolean | undefined;
}

/**
 * D235 cross-field rules shared by draft and publish: one visual only (a
 * curated icon or a ready thumbnail), and Open in new tab only for web
 * destinations. Highlight and Open in new tab default off.
 */
function refineLinkBlockData(
  data: LinkBlockDataShape,
  ctx: z.RefinementCtx,
): void {
  if (data.icon !== undefined && data.thumbnailAssetId !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["thumbnailAssetId"],
      message:
        "a Link block shows either an icon or a ready thumbnail, not both",
    });
  }
  if (
    data.openInNewTab === true &&
    data.destination !== undefined &&
    !isWebDestinationUrl(data.destination)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["openInNewTab"],
      message: "open in new tab is only available for http(s) web destinations",
    });
  }
}

// Link block has payload fields next to the envelope, so it is defined with a
// separate object for draft and publish.
const linkBlockDataFields = z.strictObject({
  title: z.string().trim().min(1).max(limits.text.linkTitle),
  destination: linkDestinationSchema,
  icon: linkIconSchema.optional(),
  thumbnailAssetId: z.uuid().optional(),
  highlight: z.boolean().default(false),
  openInNewTab: z.boolean().default(false),
});

const linkBlockDataSchema =
  linkBlockDataFields.superRefine(refineLinkBlockData);
const linkBlockDraftDataSchema = linkBlockDataFields
  .partial()
  .superRefine(refineLinkBlockData);

const headerBlockDataSchema = z.strictObject({
  text: z.string().trim().min(1).max(limits.content.header),
});

const textBlockDataSchema = z.strictObject({
  nodes: textNodesSchema.min(1),
});

const dividerBlockDataSchema = z.strictObject({});

const imageBlockDataSchema = z.strictObject({
  assetId: z.uuid(),
  alt: z.string().trim().min(1).max(limits.content.imageAlt),
  caption: z.string().trim().max(limits.content.imageCaption).optional(),
  // D235: a linked image accepts the same four-scheme destination form.
  destination: linkDestinationSchema.optional(),
});

const socialIconsBlockDataSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        network: socialNetworkSchema,
        url: linkDestinationSchema,
      }),
    )
    .min(1)
    .max(limits.content.linksPerPlacement),
});

const videoBlockDataSchema = z.strictObject({
  url: shareUrlSchema,
});

const musicBlockDataSchema = z.strictObject({
  url: shareUrlSchema,
});

// --- block envelopes: draft data is partial, publish data complete ----------

const blockEnvelopeSchema = z.strictObject({
  id: z.uuid(),
  placement: blockPlacementSchema,
  visibility: blockVisibilitySchema,
});

const linkBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("link"),
  data: linkBlockDataSchema,
});
const headerBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("header"),
  data: headerBlockDataSchema,
});
const textBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("text"),
  data: textBlockDataSchema,
});
const dividerBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("divider"),
  data: dividerBlockDataSchema,
});
const imageBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("image"),
  data: imageBlockDataSchema,
});
const socialIconsBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("social-icons"),
  data: socialIconsBlockDataSchema,
});
const videoBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("video"),
  data: videoBlockDataSchema,
});
const musicBlockPublishSchema = blockEnvelopeSchema.extend({
  type: z.literal("music"),
  data: musicBlockDataSchema,
});

export const blockPublishSchema = z.discriminatedUnion("type", [
  linkBlockPublishSchema,
  headerBlockPublishSchema,
  textBlockPublishSchema,
  dividerBlockPublishSchema,
  imageBlockPublishSchema,
  socialIconsBlockPublishSchema,
  videoBlockPublishSchema,
  musicBlockPublishSchema,
]);
export type BlockPublish = z.infer<typeof blockPublishSchema>;
export type BlockType = BlockPublish["type"];

const linkBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("link"),
  data: linkBlockDraftDataSchema,
});
const headerBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("header"),
  data: headerBlockDataSchema.partial(),
});
const textBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("text"),
  data: textBlockDataSchema.partial(),
});
const dividerBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("divider"),
  data: dividerBlockDataSchema.partial(),
});
const imageBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("image"),
  data: imageBlockDataSchema.partial(),
});
const socialIconsBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("social-icons"),
  data: socialIconsBlockDataSchema.partial(),
});
const videoBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("video"),
  data: videoBlockDataSchema.partial(),
});
const musicBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("music"),
  data: musicBlockDataSchema.partial(),
});

export const blockDraftSchema = z.discriminatedUnion("type", [
  linkBlockDraftSchema,
  headerBlockDraftSchema,
  textBlockDraftSchema,
  dividerBlockDraftSchema,
  imageBlockDraftSchema,
  socialIconsBlockDraftSchema,
  videoBlockDraftSchema,
  musicBlockDraftSchema,
]);
export type BlockDraft = z.infer<typeof blockDraftSchema>;

// --- page profile: public draft content in one fixed region (D234) ------------

const pageProfileSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(limits.content.displayName),
  bio: z.string().trim().max(limits.text.bio).optional(),
});

// --- documents ----------------------------------------------------------------

const documentJsonEncoder = new TextEncoder();

function documentJsonBytes(value: unknown): number {
  return documentJsonEncoder.encode(JSON.stringify(value)).length;
}

/**
 * D233: at most `limits.content.documentJsonKib` KiB of UTF-8 JSON for the
 * document itself, excluding any request envelope around it.
 */
function enforceDocumentByteCap(value: unknown, ctx: z.RefinementCtx): void {
  if (documentJsonBytes(value) > MAX_DOCUMENT_JSON_BYTES) {
    ctx.addIssue({
      code: "custom",
      message: `page document JSON exceeds ${limits.content.documentJsonKib} KiB`,
    });
  }
}

/**
 * Strict v1 draft: `profile` and `blocks` may be missing, and every block's
 * data fields may be missing, but a present value must satisfy the publish
 * field validators (D233).
 */
export const pageDocumentV1DraftSchema = z
  .strictObject({
    schemaVersion: z.literal(PAGE_DOCUMENT_SCHEMA_VERSION),
    profile: pageProfileSchema.partial().optional(),
    blocks: z.array(blockDraftSchema).max(limits.blocksPerPage).optional(),
  })
  .superRefine(enforceDocumentByteCap);
export type PageDocumentV1Draft = z.infer<typeof pageDocumentV1DraftSchema>;

/** Strict v1 publish: profile complete, blocks complete, zero blocks allowed. */
export const pageDocumentV1PublishSchema = z.strictObject({
  schemaVersion: z.literal(PAGE_DOCUMENT_SCHEMA_VERSION),
  profile: pageProfileSchema,
  blocks: z.array(blockPublishSchema).max(limits.blocksPerPage),
});
export type PageDocumentV1Publish = z.infer<typeof pageDocumentV1PublishSchema>;

export const pageDocumentPublishSchema = pageDocumentV1PublishSchema;
export type PageDocumentPublish = PageDocumentV1Publish;

/**
 * Unknown future versions: the one sanctioned loose object. Content is
 * preserved verbatim and only the byte cap still applies (D233).
 */
export const futurePageDocumentSchema = z
  .looseObject({
    schemaVersion: z.number().int().gt(PAGE_DOCUMENT_SCHEMA_VERSION),
  })
  .superRefine(enforceDocumentByteCap);
export type FuturePageDocument = z.infer<typeof futurePageDocumentSchema>;

/** The persistence and transport entry point for any page document. */
export const pageDocumentSchema = z.union([
  pageDocumentV1DraftSchema,
  futurePageDocumentSchema,
]);
export type PageDocument = z.infer<typeof pageDocumentSchema>;
