import { limits } from "@saas/config/limits";
import { validateSlug } from "@saas/config/routes";
import { z } from "zod";

import { pageDocumentV1PublishSchema } from "./page-document";

/**
 * Public read-only published snapshot contract (Spec 7, T07.01, D231). This is
 * the only shape the public host receives: the public slug, its publication
 * instant and the strict published page document. Dashboard metadata (internal
 * title), account fields, drafts and working-copy revisions never appear here.
 */

export const publicPageSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(limits.pages.slugInputMaxChars)
  .refine((slug) => validateSlug(slug).valid, {
    message: "Invalid public slug",
  });
export type PublicPageSlug = z.infer<typeof publicPageSlugSchema>;

export const publicPageReadInputSchema = z.strictObject({
  slug: publicPageSlugSchema,
});
export type PublicPageReadInput = z.infer<typeof publicPageReadInputSchema>;

export const publicPageSnapshotSchema = z.strictObject({
  slug: publicPageSlugSchema,
  revisionId: z.uuid(),
  publishedAt: z.iso.datetime(),
  document: pageDocumentV1PublishSchema,
});
export type PublicPageSnapshot = z.infer<typeof publicPageSnapshotSchema>;

/**
 * Narrow first-party visibility beacon envelope (Spec 7 / T14.05 handoff).
 * The beacon sends a single request only when the eligible public document
 * first becomes visible. Collection, deduplication, visitor keys and timezone
 * buckets remain T14.05's responsibility; this contract is the strict wire
 * boundary the browser and API agree on today.
 */
export const publicPageViewInputSchema = z.strictObject({
  slug: publicPageSlugSchema,
  /** Arrival attribution preserved from the visitor URL (bounded). */
  source: z.string().max(limits.publicBeacon.maxSourceChars),
});
export type PublicPageViewInput = z.infer<typeof publicPageViewInputSchema>;

export const publicPageViewAcceptedSchema = z.strictObject({
  accepted: z.literal(true),
});
export type PublicPageViewAccepted = z.infer<
  typeof publicPageViewAcceptedSchema
>;
