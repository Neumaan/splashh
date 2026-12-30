import { limits } from "@saas/config/limits";
import { linkIconKeys } from "@saas/config/link-visuals";
import {
  bannerBlockKinds,
  sectionColumnCounts,
  sectionLayoutBlockKinds,
  sectionLayoutKinds,
  sectionNameMaxChars,
  sectionNavLabelMaxChars,
  sectionsMax,
} from "@saas/config/sections";
import { socialNetworkPolicy } from "@saas/config/social";
import { z } from "zod";

import { musicShareUrlSchema, videoShareUrlSchema } from "./provider-embeds";
import { isValidTimeZone } from "./schedule";
import { themeCoreSchema, themeOverrideSchema } from "./theme";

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
/** The maximum list depth, exported so editor forms share the schema bound. */
export const TEXT_LIST_MAX_DEPTH = LIST_NESTING_LEVELS;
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
 * Normalizes explicit email input to a single-recipient `mailto:` destination.
 * Surrounding whitespace and a leading `mailto:` are tolerated; headers,
 * queries, fragments and multiple recipients are not.
 */
export function normalizeEmailDestination(
  value: string,
): LinkDestination | undefined {
  const trimmed = value.trim();
  const withoutScheme = trimmed.startsWith(MAILTO_PREFIX)
    ? trimmed.slice(MAILTO_PREFIX.length)
    : trimmed;
  const destination = `${MAILTO_PREFIX}${withoutScheme}`;
  return destination.length <= limits.content.destinationChars &&
    isSingleRecipientMailto(destination)
    ? destination
    : undefined;
}

/**
 * Normalizes explicit international phone input to `tel:+` plus 7 to 15
 * digits. Spaces, parentheses, dots, hyphens and slashes are tolerated; a
 * leading plus is required so the country code is explicit.
 */
export function normalizePhoneDestination(
  value: string,
): LinkDestination | undefined {
  const compact = value.trim().replace(/[\s()./-]/gu, "");
  if (!compact.startsWith("+")) {
    return undefined;
  }
  const destination = `${TEL_PREFIX}${compact.slice(1)}`;
  return destination.length <= limits.content.destinationChars &&
    isNormalizedTelDestination(destination)
    ? destination
    : undefined;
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

function matchesNetworkHost(hostname: string, hosts: readonly string[]) {
  return hosts.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  );
}

/**
 * D235: a named network takes a full web URL on that network's hosts; Website
 * takes any well-formed web URL; Email takes one `mailto:` recipient; Phone
 * takes one normalized international `tel:` number.
 */
function isSocialDestination(network: SocialNetwork, value: string): boolean {
  const policy = socialNetworkPolicy[network];
  if (policy.kind === "email") {
    return isSingleRecipientMailto(value);
  }
  if (policy.kind === "phone") {
    return isNormalizedTelDestination(value);
  }
  if (!isWebDestinationUrl(value)) {
    return false;
  }
  if (policy.hosts.length === 0) {
    return true;
  }
  const url = parseAbsoluteUrl(value);
  return url !== undefined && matchesNetworkHost(url.hostname, policy.hosts);
}

function checkSocialDestination(
  item: {
    readonly network?: SocialNetwork | undefined;
    readonly url?: LinkDestination | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  if (item.network === undefined || item.url === undefined) {
    return;
  }
  if (!isSocialDestination(item.network, item.url)) {
    ctx.addIssue({
      code: "custom",
      path: ["url"],
      message: `url must be a full ${item.network} destination for the selected network`,
    });
  }
}

export const socialItemSchema = z
  .strictObject({
    network: socialNetworkSchema,
    url: linkDestinationSchema,
  })
  .superRefine(checkSocialDestination);
export type SocialItem = z.infer<typeof socialItemSchema>;

/**
 * D233: drafts allow a missing value on a placement item while present values
 * still satisfy the publish validators, so a newly added network or a chosen
 * network whose destination is unfinished can autosave until Publish.
 */
const socialItemDraftSchema = z
  .strictObject({
    network: socialNetworkSchema.optional(),
    url: linkDestinationSchema.optional(),
  })
  .superRefine(checkSocialDestination);

/** Immutable media asset identifier (D238). */
export const blockAssetIdSchema = z.uuid();

// --- block placement and visibility (D237) -----------------------------------

export const blockPlacementSchema = z.strictObject({
  alignment: z.enum(["left", "center", "right"]).optional(),
});
export type BlockPlacement = z.infer<typeof blockPlacementSchema>;

/** D237: the creator's original IANA zone is preserved with the window. */
const scheduleTimeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(limits.schedule.timeZoneMaxChars)
  .refine(isValidTimeZone, {
    message: "timeZone must be a valid IANA time zone",
  });

/**
 * D237 visibility: hidden/pinned defaults, an optional start-inclusive and
 * end-exclusive UTC window, and the creator's original zone. A reversed or
 * zero-duration window is rejected; expired windows stay valid and editable.
 */
export const blockVisibilitySchema = z
  .strictObject({
    hidden: z.boolean().default(false),
    pinned: z.boolean().default(false),
    startsAt: z.iso.datetime().optional(),
    endsAt: z.iso.datetime().optional(),
    timeZone: scheduleTimeZoneSchema.optional(),
  })
  .superRefine((visibility, ctx) => {
    if (visibility.startsAt === undefined || visibility.endsAt === undefined) {
      return;
    }
    if (!(Date.parse(visibility.startsAt) < Date.parse(visibility.endsAt))) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "endsAt must be after startsAt",
      });
    }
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

function inlineRunChars(run: InlineRunNode): number {
  return run.type === "text" ? run.value.length : run.label.length;
}

function listVisibleChars(list: TextListNode): number {
  let chars = 0;
  for (const item of list.items) {
    for (const run of item.children) {
      chars += inlineRunChars(run);
    }
    if (item.sublist !== undefined) {
      chars += listVisibleChars(item.sublist);
    }
  }
  return chars;
}

/**
 * D233: user-visible characters are counted across prose and link labels, not
 * markup. The whole text block shares one `limits.content.textBlock` budget.
 */
export function countVisibleTextCharacters(nodes: readonly TextNode[]): number {
  let chars = 0;
  for (const node of nodes) {
    if (node.type === "paragraph") {
      for (const run of node.children) {
        chars += inlineRunChars(run);
      }
    } else {
      chars += listVisibleChars(node);
    }
  }
  return chars;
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

/** D233: all recursively counted nodes across the text block's tree. */
export function countTextNodes(nodes: readonly TextNode[]): number {
  return textTreeStats(nodes).nodeCount;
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
  if (countVisibleTextCharacters(nodes) > limits.content.textBlock) {
    ctx.addIssue({
      code: "custom",
      message: `text exceeds the per-block visible character cap (${limits.content.textBlock})`,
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

/** D238: each image placement stores its own role, alt, caption and crop. */
export const imageRoleSchema = z.enum(["meaningful", "decorative"]);
export type ImageRole = z.infer<typeof imageRoleSchema>;

export const imageCropRatioSchema = z.enum(limits.media.cropRatios);
export type ImageCropRatio = z.infer<typeof imageCropRatioSchema>;

export const imageFocalPointSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type ImageFocalPoint = z.infer<typeof imageFocalPointSchema>;

export const imageCropSchema = z.strictObject({
  ratio: imageCropRatioSchema,
  focalPoint: imageFocalPointSchema.optional(),
});
export type ImageCrop = z.infer<typeof imageCropSchema>;

const imageBlockDataBaseSchema = z.strictObject({
  assetId: blockAssetIdSchema,
  role: imageRoleSchema.optional(),
  alt: z.string().trim().max(limits.content.imageAlt),
  caption: z.string().trim().max(limits.content.imageCaption).optional(),
  crop: imageCropSchema.optional(),
  /** D235: a linked image accepts the same four-scheme destination form. */
  destination: linkDestinationSchema.optional(),
});

/**
 * D238: meaningful placements need nonblank alt at Publish; the decorative
 * option renders `alt=""` and therefore stores an empty alt. A meaningful
 * placement with no alt field stays a safe draft but fails Publish.
 */
function checkImageAlt(
  data: {
    readonly role?: ImageRole | undefined;
    readonly alt?: string | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  if (data.alt === undefined) {
    return;
  }
  const decorative = data.role === "decorative";
  if (decorative && data.alt !== "") {
    ctx.addIssue({
      code: "custom",
      path: ["alt"],
      message: "decorative images must have an empty alt",
    });
  }
  if (!decorative && data.alt.trim().length === 0) {
    ctx.addIssue({
      code: "custom",
      path: ["alt"],
      message: "meaningful images require nonblank alt text",
    });
  }
}

const imageBlockDataSchema =
  imageBlockDataBaseSchema.superRefine(checkImageAlt);
const imageBlockDataDraftSchema = imageBlockDataBaseSchema
  .partial()
  .superRefine(checkImageAlt);

const socialIconsBlockDataSchema = z.strictObject({
  items: z.array(socialItemSchema).min(1).max(limits.content.linksPerPlacement),
});

const socialIconsBlockDataDraftSchema = z.strictObject({
  items: z
    .array(socialItemDraftSchema)
    .min(1)
    .max(limits.content.linksPerPlacement),
});

const videoBlockDataSchema = z.strictObject({
  url: videoShareUrlSchema,
});

const musicBlockDataSchema = z.strictObject({
  url: musicShareUrlSchema,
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

/**
 * Per-type publish/validation schemas for the block registry (D229, T06.09).
 * A future block type joins this map only when its editor, draft/publish
 * validation, service and public renderer ship together; the strict publish
 * document union below is built from these exact complete schemas. Unknown
 * growth types are therefore rejected from v1 drafts and publishable
 * documents until an owning spec completes their registration.
 */
export const blockPublishSchemas = {
  link: linkBlockPublishSchema,
  header: headerBlockPublishSchema,
  text: textBlockPublishSchema,
  divider: dividerBlockPublishSchema,
  image: imageBlockPublishSchema,
  "social-icons": socialIconsBlockPublishSchema,
  video: videoBlockPublishSchema,
  music: musicBlockPublishSchema,
} as const;

export const blockPublishSchema = z.discriminatedUnion("type", [
  blockPublishSchemas.link,
  blockPublishSchemas.header,
  blockPublishSchemas.text,
  blockPublishSchemas.divider,
  blockPublishSchemas.image,
  blockPublishSchemas["social-icons"],
  blockPublishSchemas.video,
  blockPublishSchemas.music,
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
  data: imageBlockDataDraftSchema,
});
const socialIconsBlockDraftSchema = blockEnvelopeSchema.extend({
  type: z.literal("social-icons"),
  data: socialIconsBlockDataDraftSchema.partial(),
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

// --- section containers (T08.06, CUS-06) --------------------------------------

/**
 * The per-section layout slot (T08.06/T08.04 seam): the confirmed layout
 * vocabulary comes from `@saas/config/sections`, and an absent value means the
 * confirmed default `list`. T08.04 owns rendering the non-list kinds; this
 * contract only carries the value so the representation ships before it.
 */
export const sectionLayoutSchema = z.enum(sectionLayoutKinds);
export type SectionLayout = z.infer<typeof sectionLayoutSchema>;

/**
 * T08.04 layout-kind compatibility: each layout accepts exactly the block
 * vocabulary `@saas/config/sections` declares (list: every shipped block;
 * grid/cards/carousel: Link and Image only; banner: one Image or Text).
 * The renderer and the editor read the same config map instead of
 * re-deriving the rules here.
 */
export function isLayoutCompatibleChild(
  layout: SectionLayout,
  blockType: string,
): boolean {
  return (sectionLayoutBlockKinds[layout] as readonly string[]).includes(
    blockType,
  );
}

/**
 * The per-section column slot for grid/cards (T08.04): two default, three
 * maximum, read from `@saas/config/sections`. Only grid and cards carry it.
 */
const LAYOUTS_WITH_COLUMNS = ["grid", "cards"] as const;

const COLUMN_COUNT_MIN = Math.min(
  ...LAYOUTS_WITH_COLUMNS.map((layout) => sectionColumnCounts[layout].default),
);
const COLUMN_COUNT_MAX = Math.max(
  ...LAYOUTS_WITH_COLUMNS.map((layout) => sectionColumnCounts[layout].max),
);

export const sectionColumnsSchema = z
  .number()
  .int()
  .min(COLUMN_COUNT_MIN)
  .max(COLUMN_COUNT_MAX);

/**
 * The optional in-flow navigation entry (T08.06): present means the
 * creator-selected section appears in the page's navigation, and its label is
 * public content that exists even when the section has no visible heading.
 */
export const sectionNavigationSchema = z.strictObject({
  label: z.string().trim().min(1).max(sectionNavLabelMaxChars),
});
export type SectionNavigation = z.infer<typeof sectionNavigationSchema>;

/**
 * T08.04 layout compatibility refinement shared by draft and publish: every
 * present child must be one of the layout's accepted block kinds, a banner
 * carries exactly one child, and the column slot rides only on grid and
 * cards within the configured bounds. Refusal keeps the creator's content
 * safe: the incompatible document never validates, so the editor's last
 * valid copy is what stays saved (never deletion).
 */
function checkSectionLayout(
  section: {
    readonly layout?: SectionLayout | undefined;
    readonly columns?: number | undefined;
    readonly blocks?: readonly { readonly type: string }[] | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  const layout = section.layout;
  if (layout === undefined) {
    checkNoStrayColumns(section.columns, ctx);
    return;
  }
  checkNoStrayColumns(section.columns, ctx, layout);
  checkChildrenCompatible(section.blocks ?? [], layout, ctx);
}

/** The column slot rides only on grid and cards (T08.04). */
function checkNoStrayColumns(
  columns: number | undefined,
  ctx: z.RefinementCtx,
  layout?: SectionLayout,
): void {
  const ridesOnLayout =
    layout === undefined ||
    layout === "grid" ||
    layout === "cards";
  if (columns !== undefined && !ridesOnLayout) {
    ctx.addIssue({
      code: "custom",
      path: ["columns"],
      message: "columns ride only on the grid and cards layouts",
    });
  }
}

/**
 * Every child must be one of the layout's accepted kinds, and a banner
 * carries exactly one accepted child (T08.04).
 */
function checkChildrenCompatible(
  children: readonly { readonly type: string }[],
  layout: SectionLayout,
  ctx: z.RefinementCtx,
): void {
  if (layout === "banner") {
    checkBannerChild(children, ctx);
    return;
  }
  const allowed = sectionLayoutBlockKinds[layout] as readonly string[];
  for (const [index, child] of children.entries()) {
    if (!allowed.includes(child.type)) {
      ctx.addIssue({
        code: "custom",
        path: ["blocks", index, "type"],
        message: `the ${layout} layout does not support ${child.type} blocks`,
      });
    }
  }
}

/** A banner contains exactly one Image or Text block (T08.04). */
function checkBannerChild(
  children: readonly { readonly type: string }[],
  ctx: z.RefinementCtx,
): void {
  if (children.length !== 1) {
    ctx.addIssue({
      code: "custom",
      path: ["blocks"],
      message: "a banner contains exactly one block",
    });
    return;
  }
  const only = children[0]?.type ?? "";
  if (!(bannerBlockKinds as readonly string[]).includes(only)) {
    ctx.addIssue({
      code: "custom",
      path: ["blocks", 0, "type"],
      message: "a banner contains one Image or Text block",
    });
  }
}

/**
 * The draft section: name and children may be missing while present values
 * still satisfy the publish validators (D233). Children are blocks only — one
 * level of sections, no nesting — and a child may never be pinned because the
 * three pins are a shared top-level budget (document-level refinement).
 * The layout slot and column slot obey the T08.04 compatibility rules.
 */
export const sectionDraftSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.literal("section"),
    name: z.string().trim().min(1).max(sectionNameMaxChars).optional(),
    visibility: blockVisibilitySchema,
    layout: sectionLayoutSchema.optional(),
    columns: sectionColumnsSchema.optional(),
    navigation: sectionNavigationSchema.optional(),
    blocks: z.array(blockDraftSchema).optional(),
  })
  .superRefine(checkSectionLayout);
export type SectionDraft = z.infer<typeof sectionDraftSchema>;

/**
 * The publish section: a trimmed bounded name, the D237 visibility, the
 * optional layout slot and navigation entry, and at least one publish-complete
 * child block (an empty section is an unfinished draft state). The layout
 * slot and column slot obey the T08.04 compatibility rules.
 */
export const sectionPublishSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.literal("section"),
    name: z.string().trim().min(1).max(sectionNameMaxChars),
    visibility: blockVisibilitySchema,
    layout: sectionLayoutSchema.optional(),
    columns: sectionColumnsSchema.optional(),
    navigation: sectionNavigationSchema.optional(),
    blocks: z.array(blockPublishSchema).min(1),
  })
  .superRefine(checkSectionLayout);
export type SectionPublish = z.infer<typeof sectionPublishSchema>;

/** One document item's contribution to the shared section rules (T08.06). */
interface ItemStats {
  readonly isSection: boolean;
  readonly id: string | undefined;
  readonly children: readonly unknown[];
}

function statsOfItem(item: unknown): ItemStats {
  if (!isRecordLike(item) || item["type"] !== "section") {
    const id = isRecordLike(item) ? item["id"] : undefined;
    return {
      isSection: false,
      id: typeof id === "string" ? id : undefined,
      children: [],
    };
  }
  const id = item["id"];
  const children = item["blocks"];
  return {
    isSection: true,
    id: typeof id === "string" ? id : undefined,
    children: Array.isArray(children) ? children : [],
  };
}

/** Rejects a pinned child: the three pins are a shared top-level budget. */
function checkPinnedChildren(
  children: readonly unknown[],
  index: number,
  ctx: z.RefinementCtx,
): void {
  children.forEach((child, childIndex) => {
    if (
      isRecordLike(child) &&
      isRecordLike(child["visibility"]) &&
      child["visibility"]["pinned"] === true
    ) {
      ctx.addIssue({
        code: "custom",
        path: [index, "blocks", childIndex, "visibility", "pinned"],
        message:
          "a block inside a section cannot be pinned; pins are a shared top-level budget",
      });
    }
  });
}

/**
 * Document-level section rules shared by draft and publish (T08.06): at most
 * `sectionsMax` sections, every container and child counting toward the
 * existing `limits.blocksPerPage` block cap, section ids unique and disjoint
 * from block ids, and no pinned children (the pins are a shared top-level
 * budget of three over sections and ungrouped blocks).
 */
function checkDocumentItems(
  items: readonly unknown[],
  ctx: z.RefinementCtx,
): void {
  let sections = 0;
  let totalNodes = 0;
  const blockIds = new Set<string>();
  const sectionIds: string[] = [];
  items.forEach((item, index) => {
    totalNodes += 1;
    const stats = statsOfItem(item);
    if (!stats.isSection) {
      if (stats.id !== undefined) {
        blockIds.add(stats.id);
      }
      return;
    }
    sections += 1;
    if (stats.id !== undefined) {
      sectionIds.push(stats.id);
    }
    totalNodes += stats.children.length;
    checkPinnedChildren(stats.children, index, ctx);
  });
  if (sections > sectionsMax) {
    ctx.addIssue({
      code: "custom",
      message: `documents hold at most ${sectionsMax} sections`,
    });
  }
  if (totalNodes > limits.blocksPerPage) {
    ctx.addIssue({
      code: "custom",
      message: `sections, children and ungrouped blocks exceed the ${limits.blocksPerPage}-node cap`,
    });
  }
  const seenSectionIds = new Set<string>();
  for (const id of sectionIds) {
    if (seenSectionIds.has(id) || blockIds.has(id)) {
      ctx.addIssue({
        code: "custom",
        message:
          "section ids must be unique and must not collide with block ids",
      });
      return;
    }
    seenSectionIds.add(id);
  }
}

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * The top-level document items: the eight block types plus the section
 * container, discriminated on `type` (T08.06).
 */
const documentItemDraftSchema = z.discriminatedUnion("type", [
  linkBlockDraftSchema,
  headerBlockDraftSchema,
  textBlockDraftSchema,
  dividerBlockDraftSchema,
  imageBlockDraftSchema,
  socialIconsBlockDraftSchema,
  videoBlockDraftSchema,
  musicBlockDraftSchema,
  sectionDraftSchema,
]);
export type DocumentItemDraft = z.infer<typeof documentItemDraftSchema>;

const documentItemPublishSchema = z.discriminatedUnion("type", [
  linkBlockPublishSchema,
  headerBlockPublishSchema,
  textBlockPublishSchema,
  dividerBlockPublishSchema,
  imageBlockPublishSchema,
  socialIconsBlockPublishSchema,
  videoBlockPublishSchema,
  musicBlockPublishSchema,
  sectionPublishSchema,
]);
export type DocumentItemPublish = z.infer<typeof documentItemPublishSchema>;

/**
 * Per-type draft schemas for the editor block registry (D229): each entry
 * validates one block of that type against the shared field validators above.
 */
export const blockDraftSchemas = {
  link: linkBlockDraftSchema,
  header: headerBlockDraftSchema,
  text: textBlockDraftSchema,
  divider: dividerBlockDraftSchema,
  image: imageBlockDraftSchema,
  "social-icons": socialIconsBlockDraftSchema,
  video: videoBlockDraftSchema,
  music: musicBlockDraftSchema,
} as const;

// --- theme (T08.01) ------------------------------------------------------------

/**
 * Block-type default keys are exactly the registered draft catalog (D229):
 * `satisfies` rejects a name outside the catalog, and `tests/theme.test.ts`
 * pins that no registered type is missing, so an unregistered growth type is
 * rejected from a theme just as it is from a document's blocks.
 */
export const blockTypeNames = [
  "link",
  "header",
  "text",
  "divider",
  "image",
  "social-icons",
  "video",
  "music",
] as const satisfies readonly (keyof typeof blockDraftSchemas)[];

/** Per-block-type theme defaults keyed by the registered catalog. */
export const themeTypeDefaultsSchema = z.partialRecord(
  z.enum(blockTypeNames),
  themeOverrideSchema,
);

/**
 * The complete page theme (T08.01, CUS-01): `page-document.ts` composes the
 * theme core with the catalog-keyed type defaults, so a theme is either
 * absent or complete in both draft and publish documents (D233's shared
 * validators applied to a field with no unfinished states).
 */
export const themeSchema = themeCoreSchema.extend({
  typeDefaults: themeTypeDefaultsSchema.optional(),
});
export type PageTheme = z.infer<typeof themeSchema>;

// --- page profile: public draft content in one fixed region (D234, T06.13) ---

/**
 * Publish profile (D234, D235, D238): a public display name is required, the
 * bio is plain text, the avatar is an immutable owned asset reference and the
 * profile's social/contact links are an independent, reorderable list that
 * shares the block destination validators but never reads block data.
 */
export const pageProfileSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(limits.content.displayName),
  bio: z.string().trim().max(limits.text.bio).optional(),
  avatarAssetId: blockAssetIdSchema.optional(),
  links: z
    .array(socialItemSchema)
    .max(limits.content.linksPerPlacement)
    .optional(),
});
export type PageProfile = z.infer<typeof pageProfileSchema>;

/**
 * Draft profile (D233): every field may be missing while a present value still
 * satisfies the shared field validators; profile links may be unfinished until
 * Publish.
 */
export const pageProfileDraftSchema = z.strictObject({
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(limits.content.displayName)
    .optional(),
  bio: z.string().trim().max(limits.text.bio).optional(),
  avatarAssetId: blockAssetIdSchema.optional(),
  links: z
    .array(socialItemDraftSchema)
    .max(limits.content.linksPerPlacement)
    .optional(),
});
export type PageProfileDraft = z.infer<typeof pageProfileDraftSchema>;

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
 * Strict v1 draft: `profile` and `blocks` may be missing, every block's data
 * fields may be missing and a section may hold no name or children, but a
 * present value must satisfy the publish field validators (D233). The theme
 * (T08.01) is optional and complete when present; an absent theme renders the
 * default preset.
 */
export const pageDocumentV1DraftSchema = z
  .strictObject({
    schemaVersion: z.literal(PAGE_DOCUMENT_SCHEMA_VERSION),
    profile: pageProfileDraftSchema.optional(),
    blocks: z
      .array(documentItemDraftSchema)
      .max(limits.blocksPerPage)
      .superRefine(checkDocumentItems)
      .optional(),
    theme: themeSchema.optional(),
  })
  .superRefine(enforceDocumentByteCap);
export type PageDocumentV1Draft = z.infer<typeof pageDocumentV1DraftSchema>;

/**
 * Strict v1 publish: profile complete, items complete (blocks and sections),
 * zero blocks allowed (T08.06).
 */
export const pageDocumentV1PublishSchema = z.strictObject({
  schemaVersion: z.literal(PAGE_DOCUMENT_SCHEMA_VERSION),
  profile: pageProfileSchema,
  blocks: z
    .array(documentItemPublishSchema)
    .max(limits.blocksPerPage)
    .superRefine(checkDocumentItems),
  theme: themeSchema.optional(),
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
