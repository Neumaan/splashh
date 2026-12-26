import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";
import {
  linkDestinationSchema,
  pageDocumentV1DraftSchema,
} from "./page-document";

/**
 * Spec 7 T07.05 link safety and appeal contract: creator destination checking,
 * status inspection, false-positive appeal submission, and authorized admin
 * moderation review. Every bound comes from `@saas/config` and every object
 * uses `z.strictObject`.
 */

export const linkSafetyVerdictStatusSchema = z.enum([
  "safe",
  "blocked",
  "unknown",
]);
export type LinkSafetyVerdictStatus = z.infer<
  typeof linkSafetyVerdictStatusSchema
>;

export const linkSafetyAppealStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
]);
export type LinkSafetyAppealStatus = z.infer<
  typeof linkSafetyAppealStatusSchema
>;

export const linkSafetyAppealDecisionSchema = z.enum(["approved", "rejected"]);
export type LinkSafetyAppealDecision = z.infer<
  typeof linkSafetyAppealDecisionSchema
>;

export const linkSafetyReasonCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(limits.safety.reasonCodeMaxChars);

export const destinationSafetyAppealSummarySchema = z.strictObject({
  id: z.uuid(),
  status: linkSafetyAppealStatusSchema,
  decisionReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  reviewedAt: z.iso.datetime().nullable(),
});
export type DestinationSafetyAppealSummary = z.infer<
  typeof destinationSafetyAppealSummarySchema
>;

export const destinationSafetyStatusItemSchema = z.strictObject({
  destination: z.string().min(1).max(limits.content.destinationChars),
  status: linkSafetyVerdictStatusSchema,
  reasonCode: linkSafetyReasonCodeSchema.nullable(),
  flagId: z.uuid().nullable(),
  checkedAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
  appeal: destinationSafetyAppealSummarySchema.nullable(),
});
export type DestinationSafetyStatusItem = z.infer<
  typeof destinationSafetyStatusItemSchema
>;

const maxDestinationsPerCheck =
  limits.blocksPerPage * limits.content.linksPerPlacement;

export const safetyCheckPageDestinationsInputSchema = z
  .strictObject({
    pageId: z.uuid(),
    document: pageDocumentV1DraftSchema.optional(),
    destinations: z
      .array(linkDestinationSchema)
      .min(1)
      .max(maxDestinationsPerCheck)
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.document === undefined && value.destinations === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["destinations"],
        message: "Provide document or destinations to check",
      });
    }
  });
export type SafetyCheckPageDestinationsInput = z.infer<
  typeof safetyCheckPageDestinationsInputSchema
>;

export const safetyCheckPageDestinationsOutputSchema = z.strictObject({
  pageId: z.uuid(),
  items: z.array(destinationSafetyStatusItemSchema),
});
export type SafetyCheckPageDestinationsOutput = z.infer<
  typeof safetyCheckPageDestinationsOutputSchema
>;

export const safetyGetPageStatusInputSchema = z.strictObject({
  pageId: z.uuid(),
});
export type SafetyGetPageStatusInput = z.infer<
  typeof safetyGetPageStatusInputSchema
>;

export const safetyGetPageStatusOutputSchema = z.strictObject({
  pageId: z.uuid(),
  items: z.array(destinationSafetyStatusItemSchema),
});
export type SafetyGetPageStatusOutput = z.infer<
  typeof safetyGetPageStatusOutputSchema
>;

export const safetySubmitAppealInputSchema = z.strictObject({
  pageId: z.uuid(),
  blockId: z.uuid().nullable().optional(),
  destination: linkDestinationSchema,
  flagId: z.uuid(),
  note: z.string().trim().min(1).max(limits.safety.appealNoteMaxChars),
});
export type SafetySubmitAppealInput = z.infer<
  typeof safetySubmitAppealInputSchema
>;

export const safetySubmitAppealOutputSchema = z.strictObject({
  appealId: z.uuid(),
  flagId: z.uuid(),
  status: linkSafetyAppealStatusSchema,
  createdAt: z.iso.datetime(),
});
export type SafetySubmitAppealOutput = z.infer<
  typeof safetySubmitAppealOutputSchema
>;

export const safetyListAppealsInputSchema = z.strictObject({
  status: linkSafetyAppealStatusSchema.optional(),
  cursor: z.string().min(1).max(limits.media.cursorMaxChars).optional(),
});
export type SafetyListAppealsInput = z.infer<
  typeof safetyListAppealsInputSchema
>;

export const safetyAppealAdminItemSchema = z.strictObject({
  id: z.uuid(),
  userId: z.uuid(),
  pageId: z.uuid(),
  pageSlug: z.string(),
  blockId: z.uuid().nullable(),
  destination: z.string().min(1).max(limits.content.destinationChars),
  flagId: z.uuid(),
  flagReasonCode: linkSafetyReasonCodeSchema,
  creatorNote: z.string().min(1).max(limits.safety.appealNoteMaxChars),
  status: linkSafetyAppealStatusSchema,
  currentVerdictStatus: linkSafetyVerdictStatusSchema,
  currentFlagId: z.uuid().nullable(),
  reviewedByUserId: z.uuid().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  decisionReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SafetyAppealAdminItem = z.infer<typeof safetyAppealAdminItemSchema>;

export const safetyListAppealsOutputSchema = z.strictObject({
  appeals: z.array(safetyAppealAdminItemSchema),
  nextCursor: z.string().nullable(),
});
export type SafetyListAppealsOutput = z.infer<
  typeof safetyListAppealsOutputSchema
>;

export const safetyReviewAppealInputSchema = z.strictObject({
  appealId: z.uuid(),
  flagId: z.uuid(),
  destination: linkDestinationSchema,
  decision: linkSafetyAppealDecisionSchema,
  reason: z
    .string()
    .trim()
    .min(1)
    .max(limits.safety.appealDecisionReasonMaxChars),
});
export type SafetyReviewAppealInput = z.infer<
  typeof safetyReviewAppealInputSchema
>;

export const safetyReviewAppealOutputSchema = z.strictObject({
  appealId: z.uuid(),
  status: linkSafetyAppealStatusSchema,
  reviewedByUserId: z.uuid(),
  reviewedAt: z.iso.datetime(),
  decisionReason: z.string(),
  restoredLinkIds: z.array(z.uuid()),
});
export type SafetyReviewAppealOutput = z.infer<
  typeof safetyReviewAppealOutputSchema
>;

export const safetyContract = {
  checkPageDestinations: oc
    .route({
      method: "POST",
      path: "/safety/check-page-destinations",
      summary: "Check external web destinations on a page",
    })
    .input(safetyCheckPageDestinationsInputSchema)
    .output(safetyCheckPageDestinationsOutputSchema)
    .errors(declaredErrors),
  getPageStatus: oc
    .route({
      method: "POST",
      path: "/safety/page-status",
      summary: "Get link safety status for a page",
    })
    .input(safetyGetPageStatusInputSchema)
    .output(safetyGetPageStatusOutputSchema)
    .errors(declaredErrors),
  submitAppeal: oc
    .route({
      method: "POST",
      path: "/safety/appeals/submit",
      summary: "Submit a false-positive link safety appeal",
    })
    .input(safetySubmitAppealInputSchema)
    .output(safetySubmitAppealOutputSchema)
    .errors(declaredErrors),
  listAppeals: oc
    .route({
      method: "POST",
      path: "/safety/appeals/list",
      summary: "List link safety appeals for admin review",
    })
    .input(safetyListAppealsInputSchema)
    .output(safetyListAppealsOutputSchema)
    .errors(declaredErrors),
  reviewAppeal: oc
    .route({
      method: "POST",
      path: "/safety/appeals/review",
      summary: "Review and resolve a link safety appeal",
    })
    .input(safetyReviewAppealInputSchema)
    .output(safetyReviewAppealOutputSchema)
    .errors(declaredErrors),
};
