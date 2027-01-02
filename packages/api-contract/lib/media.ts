import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";

/**
 * Media contract (T06.11, D228, D234, D238-D240, T08.03): owner-scoped upload
 * reservation and confirmation, library listing with search/filter batches,
 * draft preview access, explicit replacement of selected draft placements,
 * deletion blocked while referenced or held, and durable working-copy holds
 * serialized with deletion claims. Font assets (T08.03) ride the same
 * pipeline: a static-WOFF2 upload reserves with an explicit licence
 * acknowledgement and its sanitized rebuilt file is the only deliverable.
 * Every bound comes from `@saas/config`.
 */

const MAX_IMAGE_BYTES =
  limits.uploads.imagesMib * limits.budgets.kibBytes * limits.budgets.kibBytes;

export const mediaAssetKindSchema = z.enum(["image", "avatar", "font"]);
export type MediaAssetKind = z.infer<typeof mediaAssetKindSchema>;

export const mediaAssetStatusSchema = z.enum(["processing", "ready", "failed"]);
export type MediaAssetStatus = z.infer<typeof mediaAssetStatusSchema>;

export const mediaFilterSchema = z.enum(["all", "images", "unused", "fonts"]);
export type MediaFilter = z.infer<typeof mediaFilterSchema>;

export const mediaReferenceKindSchema = z.enum(["draft", "live"]);
export type MediaReferenceKind = z.infer<typeof mediaReferenceKindSchema>;

export const mediaHoldScopeKindSchema = z.enum(["working_copy", "page"]);
export type MediaHoldScopeKind = z.infer<typeof mediaHoldScopeKindSchema>;

export const mediaHoldReleaseModeSchema = z.enum(["reconciled", "discarded"]);
export type MediaHoldReleaseMode = z.infer<typeof mediaHoldReleaseModeSchema>;

export const mediaUsageSchema = z.strictObject({
  usedBytes: z.number().int().nonnegative(),
  budgetBytes: z.number().int().positive(),
  assetCount: z.number().int().nonnegative(),
  assetCeiling: z.number().int().positive(),
});
export type MediaUsage = z.infer<typeof mediaUsageSchema>;

export const mediaAssetUsageSchema = z.strictObject({
  draftCount: z.number().int().nonnegative(),
  liveCount: z.number().int().nonnegative(),
  holdCount: z.number().int().nonnegative(),
});
export type MediaAssetUsage = z.infer<typeof mediaAssetUsageSchema>;

export const mediaAssetSchema = z.strictObject({
  id: z.uuid(),
  filename: z.string().min(1).max(limits.media.filenameMaxChars),
  kind: mediaAssetKindSchema,
  status: mediaAssetStatusSchema,
  contentType: z.string().max(limits.media.contentTypeMaxChars).nullable(),
  byteLength: z.number().int().nonnegative(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  /**
   * The sanitized rebuilt WOFF2 file's measured size; null unless the asset
   * is a ready font (T08.03). The original upload never has a delivery URL.
   */
  sanitizedByteLength: z.number().int().positive().nullable(),
  failureReason: z.string().max(limits.media.failureReasonMaxChars).nullable(),
  suggestedAlt: z.string().max(limits.content.imageAlt),
  createdAt: z.iso.datetime(),
  readyAt: z.iso.datetime().nullable(),
  usage: mediaAssetUsageSchema,
});
export type MediaAsset = z.infer<typeof mediaAssetSchema>;

export const mediaPlacementUsageSchema = z.strictObject({
  pageId: z.uuid(),
  blockId: z.uuid(),
  kind: mediaReferenceKindSchema,
});
export type MediaPlacementUsage = z.infer<typeof mediaPlacementUsageSchema>;

export const mediaVariantSchema = z.strictObject({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  byteLength: z.number().int().positive(),
  format: z.literal("webp"),
});
export type MediaVariant = z.infer<typeof mediaVariantSchema>;

export const mediaHoldSchema = z.strictObject({
  id: z.uuid(),
  assetId: z.uuid(),
  scopeKind: mediaHoldScopeKindSchema,
  scopeId: z.string().min(1).max(limits.media.holdScopeIdMaxChars),
  acquiredAt: z.iso.datetime(),
});
export type MediaHold = z.infer<typeof mediaHoldSchema>;

export const mediaAssetDetailSchema = mediaAssetSchema.extend({
  placements: z.array(mediaPlacementUsageSchema),
  holds: z.array(mediaHoldSchema),
  variants: z.array(mediaVariantSchema),
});
export type MediaAssetDetail = z.infer<typeof mediaAssetDetailSchema>;

export const mediaListInputSchema = z.strictObject({
  search: z.string().trim().max(limits.media.searchMaxChars).optional(),
  filter: mediaFilterSchema.optional(),
  cursor: z.string().min(1).max(limits.media.cursorMaxChars).optional(),
});
export type MediaListInput = z.infer<typeof mediaListInputSchema>;

export const mediaListOutputSchema = z.strictObject({
  assets: z.array(mediaAssetSchema),
  nextCursor: z.string().nullable(),
  usage: mediaUsageSchema,
});
export type MediaListOutput = z.infer<typeof mediaListOutputSchema>;

export const mediaInitUploadInputSchema = z
  .strictObject({
    kind: mediaAssetKindSchema.optional(),
    filename: z.string().trim().min(1).max(limits.media.filenameMaxChars),
    contentType: z.string().min(1).max(limits.media.contentTypeMaxChars),
    byteLength: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    /**
     * The explicit licence acknowledgement a font upload requires (T08.03):
     * the creator confirms they hold the rights to the file. The server
     * refuses a font reservation without it and records the attestation.
     */
    licenceAcknowledged: z.boolean().optional(),
  })
  .refine(
    (input) => input.kind !== "font" || input.licenceAcknowledged === true,
    {
      message: "a font upload requires an explicit licence acknowledgement",
      path: ["licenceAcknowledged"],
    },
  );
export type MediaInitUploadInput = z.infer<typeof mediaInitUploadInputSchema>;

export const mediaInitUploadOutputSchema = z.strictObject({
  assetId: z.uuid(),
  uploadKey: z.string().min(1),
  uploadUrl: z.string().min(1),
  uploadHeaders: z.record(z.string(), z.string()),
  expiresAt: z.iso.datetime(),
});
export type MediaInitUploadOutput = z.infer<typeof mediaInitUploadOutputSchema>;

export const mediaConfirmUploadInputSchema = z.strictObject({
  assetId: z.uuid(),
});
export type MediaConfirmUploadInput = z.infer<
  typeof mediaConfirmUploadInputSchema
>;

export const mediaGetInputSchema = z.strictObject({
  assetId: z.uuid(),
});
export type MediaGetInput = z.infer<typeof mediaGetInputSchema>;

export const mediaPreviewAccessInputSchema = z.strictObject({
  assetId: z.uuid(),
  width: z.number().int().positive().max(limits.media.maxDimension).optional(),
});
export type MediaPreviewAccessInput = z.infer<
  typeof mediaPreviewAccessInputSchema
>;

export const mediaPreviewAccessOutputSchema = z.strictObject({
  url: z.string().min(1),
  expiresAt: z.iso.datetime(),
});
export type MediaPreviewAccessOutput = z.infer<
  typeof mediaPreviewAccessOutputSchema
>;

export const mediaPlacementSchema = z.strictObject({
  pageId: z.uuid(),
  blockId: z.uuid(),
});
export type MediaPlacement = z.infer<typeof mediaPlacementSchema>;

export const mediaReplacePlacementsInputSchema = z.strictObject({
  fromAssetId: z.uuid(),
  toAssetId: z.uuid(),
  placements: z.array(mediaPlacementSchema).min(1).max(limits.blocksPerPage),
});
export type MediaReplacePlacementsInput = z.infer<
  typeof mediaReplacePlacementsInputSchema
>;

export const mediaReplacePlacementsOutputSchema = z.strictObject({
  replaced: z.number().int().positive(),
  asset: mediaAssetSchema,
});
export type MediaReplacePlacementsOutput = z.infer<
  typeof mediaReplacePlacementsOutputSchema
>;

export const mediaDeleteInputSchema = z.strictObject({
  assetId: z.uuid(),
});
export type MediaDeleteInput = z.infer<typeof mediaDeleteInputSchema>;

export const mediaDeleteOutputSchema = z.strictObject({
  deleted: z.literal(true),
});
export type MediaDeleteOutput = z.infer<typeof mediaDeleteOutputSchema>;

export const mediaAcquireHoldInputSchema = z
  .strictObject({
    assetId: z.uuid(),
    scopeKind: mediaHoldScopeKindSchema,
    scopeId: z.string().trim().min(1).max(limits.media.holdScopeIdMaxChars),
    /** D239: working-copy holds are associated with the page they protect. */
    pageId: z.uuid().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.scopeKind === "working_copy" && value.pageId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["pageId"],
        message: "working-copy holds require a pageId",
      });
    }
    if (
      value.scopeKind === "page" &&
      value.pageId !== undefined &&
      value.pageId !== value.scopeId
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["pageId"],
        message: "page holds must reference their own page",
      });
    }
  });
export type MediaAcquireHoldInput = z.infer<typeof mediaAcquireHoldInputSchema>;

export const mediaReleaseHoldInputSchema = z.strictObject({
  holdId: z.uuid(),
  /** D239: the owner-facing release is explicit abandonment only. */
  mode: z.literal("discarded"),
  confirmFilename: z.string().min(1).max(limits.media.filenameMaxChars),
});
export type MediaReleaseHoldInput = z.infer<typeof mediaReleaseHoldInputSchema>;

export const mediaReleaseHoldOutputSchema = z.strictObject({
  released: z.literal(true),
});
export type MediaReleaseHoldOutput = z.infer<
  typeof mediaReleaseHoldOutputSchema
>;

export const mediaContract = {
  list: oc
    .route({
      method: "POST",
      path: "/media/list",
      summary: "Owner-scoped media library list with search, filter and cursor",
    })
    .input(mediaListInputSchema)
    .output(mediaListOutputSchema)
    .errors(declaredErrors),
  initUpload: oc
    .route({
      method: "POST",
      path: "/media/init-upload",
      summary: "Reserve bytes and asset count and return scoped upload access",
    })
    .input(mediaInitUploadInputSchema)
    .output(mediaInitUploadOutputSchema)
    .errors(declaredErrors),
  confirmUpload: oc
    .route({
      method: "POST",
      path: "/media/confirm-upload",
      summary: "Verify exact uploaded object and produce ready variants",
    })
    .input(mediaConfirmUploadInputSchema)
    .output(mediaAssetSchema)
    .errors(declaredErrors),
  get: oc
    .route({
      method: "POST",
      path: "/media/get",
      summary: "Owner-scoped asset detail with usage, holds and variants",
    })
    .input(mediaGetInputSchema)
    .output(mediaAssetDetailSchema)
    .errors(declaredErrors),
  previewAccess: oc
    .route({
      method: "POST",
      path: "/media/preview-access",
      summary: "Short-lived preview access for an owned ready asset",
    })
    .input(mediaPreviewAccessInputSchema)
    .output(mediaPreviewAccessOutputSchema)
    .errors(declaredErrors),
  replacePlacements: oc
    .route({
      method: "POST",
      path: "/media/replace-placements",
      summary: "Replace selected draft placements with an immutable asset",
    })
    .input(mediaReplacePlacementsInputSchema)
    .output(mediaReplacePlacementsOutputSchema)
    .errors(declaredErrors),
  delete: oc
    .route({
      method: "POST",
      path: "/media/delete",
      summary: "Delete an unused, unheld asset after explicit confirmation",
    })
    .input(mediaDeleteInputSchema)
    .output(mediaDeleteOutputSchema)
    .errors(declaredErrors),
  holds: {
    acquire: oc
      .route({
        method: "POST",
        path: "/media/holds/acquire",
        summary: "Acquire a durable working-copy hold serialized with deletion",
      })
      .input(mediaAcquireHoldInputSchema)
      .output(mediaHoldSchema)
      .errors(declaredErrors),
    release: oc
      .route({
        method: "POST",
        path: "/media/holds/release",
        summary: "Release or explicitly discard a durable media hold",
      })
      .input(mediaReleaseHoldInputSchema)
      .output(mediaReleaseHoldOutputSchema)
      .errors(declaredErrors),
  },
};

export const MAX_MEDIA_IMAGE_BYTES = MAX_IMAGE_BYTES;
