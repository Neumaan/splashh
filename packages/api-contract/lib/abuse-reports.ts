import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors, emptyInputSchema } from "./errors";
import { publicPageSlugSchema } from "./public-page";

/**
 * Visitor report and moderation contract (Spec 7, T07.06). Public submissions
 * are anonymous and strict; operator surfaces are authenticated admin RPCs
 * whose handlers enforce the admin + enrolled-2FA guard on every request.
 */

export const abuseReportCategorySchema = z.enum(
  limits.abuseReports.categories,
);
export type AbuseReportCategory = z.infer<typeof abuseReportCategorySchema>;

export const abuseReportTargetKindSchema = z.enum(["page", "block", "link"]);
export type AbuseReportTargetKind = z.infer<
  typeof abuseReportTargetKindSchema
>;

export const abuseReportRevisionStatusSchema = z.enum(["verified", "unknown"]);
export type AbuseReportRevisionStatus = z.infer<
  typeof abuseReportRevisionStatusSchema
>;

export const abuseReportCaseStatusSchema = z.enum([
  "open",
  "resolved",
  "merged",
]);
export type AbuseReportCaseStatus = z.infer<
  typeof abuseReportCaseStatusSchema
>;

export const abuseReportOutcomeSchema = z.enum(
  limits.abuseReports.outcomes,
);
export type AbuseReportOutcome = z.infer<typeof abuseReportOutcomeSchema>;

export const abuseReportDecisionSchema = z.enum([
  ...limits.abuseReports.outcomes,
  "merged",
  "reopened",
  "erased",
]);
export type AbuseReportDecision = z.infer<typeof abuseReportDecisionSchema>;

export const abuseReportTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("page") }),
  z.strictObject({ kind: z.literal("block"), blockId: z.uuid() }),
  z.strictObject({ kind: z.literal("link"), blockId: z.uuid() }),
]);
export type AbuseReportTarget = z.infer<typeof abuseReportTargetSchema>;

export const publicReportTokenSchema = z.strictObject({
  submissionToken: z
    .string()
    .trim()
    .min(1)
    .max(limits.abuseReports.submissionTokenMaxChars),
  timingToken: z
    .string()
    .min(1)
    .max(limits.abuseReports.timingTokenMaxChars),
  honeypotField: z
    .string()
    .trim()
    .min(1)
    .max(limits.abuseReports.honeypotMaxChars),
  categories: z.array(abuseReportCategorySchema).min(1),
  detailsMaxChars: z.number().int().positive(),
  followUpWindowHours: z.number().int().positive(),
});
export type PublicReportToken = z.infer<typeof publicReportTokenSchema>;

export const publicReportInputSchema = z.strictObject({
  slug: publicPageSlugSchema,
  submissionToken: z
    .string()
    .trim()
    .min(1)
    .max(limits.abuseReports.submissionTokenMaxChars),
  category: abuseReportCategorySchema,
  details: z
    .string()
    .max(limits.abuseReports.detailsMaxChars)
    .optional(),
  email: z.email().max(limits.auth.emailMaxChars).optional(),
  target: abuseReportTargetSchema.optional(),
  revisionId: z.uuid().optional(),
  reportedDestination: z
    .string()
    .trim()
    .max(limits.abuseReports.reportedDestinationMaxChars)
    .optional(),
  followUpRef: z
    .string()
    .trim()
    .min(1)
    .max(limits.abuseReports.followUpRefMaxChars)
    .optional(),
  website: z
    .string()
    .max(limits.abuseReports.honeypotMaxChars)
    .optional(),
  timingToken: z
    .string()
    .min(1)
    .max(limits.abuseReports.timingTokenMaxChars),
  turnstileToken: z
    .string()
    .max(limits.abuseReports.turnstileTokenMaxChars)
    .optional(),
});
export type PublicReportInput = z.infer<typeof publicReportInputSchema>;

export const publicReportAckSchema = z.strictObject({
  accepted: z.literal(true),
  reportId: z.uuid(),
  caseId: z.uuid(),
  followUpRef: z.string().min(1).max(limits.abuseReports.followUpRefMaxChars),
  revisionStatus: abuseReportRevisionStatusSchema,
  expiresAt: z.iso.datetime(),
});
export type PublicReportAck = z.infer<typeof publicReportAckSchema>;

export const moderationSubmissionSchema = z.strictObject({
  id: z.uuid(),
  caseId: z.uuid(),
  category: abuseReportCategorySchema,
  targetKind: abuseReportTargetKindSchema,
  targetId: z.string().nullable(),
  revisionStatus: abuseReportRevisionStatusSchema,
  revisionNumber: z.number().int().positive().nullable(),
  details: z.string().nullable(),
  reporterContact: z.string().nullable(),
  reportedDestination: z.string().nullable(),
  followUpForReportId: z.uuid().nullable(),
  receivedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
  scrubbedAt: z.iso.datetime().nullable(),
  upcomingExpiry: z.boolean(),
});
export type ModerationSubmission = z.infer<typeof moderationSubmissionSchema>;

export const moderationDecisionRecordSchema = z.strictObject({
  id: z.uuid(),
  caseId: z.uuid().nullable(),
  actorUserId: z.uuid().nullable(),
  decision: abuseReportDecisionSchema,
  reason: z.string(),
  decidedAt: z.iso.datetime(),
});
export type ModerationDecisionRecord = z.infer<
  typeof moderationDecisionRecordSchema
>;

export const moderationCaseSchema = z.strictObject({
  id: z.uuid(),
  pageId: z.uuid().nullable(),
  slug: z.string().nullable(),
  ownerUserId: z.uuid().nullable(),
  targetKind: abuseReportTargetKindSchema,
  targetId: z.string().nullable(),
  status: abuseReportCaseStatusSchema,
  outcome: abuseReportOutcomeSchema.nullable(),
  firstSubmissionAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
  resolvedByUserId: z.uuid().nullable(),
  resolutionReason: z.string().nullable(),
  mergedCaseIds: z.array(z.uuid()),
  erasedAt: z.iso.datetime().nullable(),
  submissions: z.array(moderationSubmissionSchema),
  decisions: z.array(moderationDecisionRecordSchema),
  upcomingExpiry: z.boolean(),
});
export type ModerationCase = z.infer<typeof moderationCaseSchema>;

export const moderationListInputSchema = z.strictObject({
  status: abuseReportCaseStatusSchema.optional(),
});
export type ModerationListInput = z.infer<typeof moderationListInputSchema>;

export const moderationListOutputSchema = z.strictObject({
  cases: z.array(moderationCaseSchema),
});
export type ModerationListOutput = z.infer<typeof moderationListOutputSchema>;

export const moderationDecisionSchema = abuseReportOutcomeSchema;
export type ModerationDecision = z.infer<typeof moderationDecisionSchema>;

export const moderationReviewInputSchema = z.strictObject({
  caseId: z.uuid(),
  decision: moderationDecisionSchema,
  reason: z.string().trim().min(1).max(limits.abuseReports.reasonMaxChars),
});
export type ModerationReviewInput = z.infer<typeof moderationReviewInputSchema>;

export const moderationReviewOutputSchema = z.strictObject({
  reviewed: z.literal(true),
  caseId: z.uuid(),
  outcome: abuseReportOutcomeSchema,
  resolvedAt: z.iso.datetime(),
  disabledLinkCount: z.number().int().nonnegative(),
  pageSuspended: z.boolean(),
});
export type ModerationReviewOutput = z.infer<
  typeof moderationReviewOutputSchema
>;

export const moderationReopenInputSchema = z.strictObject({
  caseId: z.uuid(),
  reason: z.string().trim().min(1).max(limits.abuseReports.reasonMaxChars),
});
export type ModerationReopenInput = z.infer<typeof moderationReopenInputSchema>;

export const moderationReopenOutputSchema = z.strictObject({
  reopened: z.literal(true),
  caseId: z.uuid(),
});
export type ModerationReopenOutput = z.infer<
  typeof moderationReopenOutputSchema
>;

export const moderationMergeInputSchema = z.strictObject({
  sourceCaseId: z.uuid(),
  targetCaseId: z.uuid(),
  reason: z.string().trim().min(1).max(limits.abuseReports.reasonMaxChars),
});
export type ModerationMergeInput = z.infer<typeof moderationMergeInputSchema>;

export const moderationMergeOutputSchema = z.strictObject({
  merged: z.literal(true),
  movedCount: z.number().int().positive(),
});
export type ModerationMergeOutput = z.infer<typeof moderationMergeOutputSchema>;

export const moderationEraseInputSchema = z.strictObject({
  caseId: z.uuid(),
  reason: z.string().trim().min(1).max(limits.abuseReports.reasonMaxChars),
});
export type ModerationEraseInput = z.infer<typeof moderationEraseInputSchema>;

export const moderationEraseOutputSchema = z.strictObject({
  erased: z.literal(true),
});
export type ModerationEraseOutput = z.infer<typeof moderationEraseOutputSchema>;

export const moderationPurgeExpiredOutputSchema = z.strictObject({
  redactedCount: z.number().int().nonnegative(),
});
export type ModerationPurgeExpiredOutput = z.infer<
  typeof moderationPurgeExpiredOutputSchema
>;

export const moderationContract = {
  list: oc
    .route({
      method: "POST",
      path: "/moderation/reports/list",
      summary: "List visitor report cases for operator review",
    })
    .input(moderationListInputSchema)
    .output(moderationListOutputSchema)
    .errors(declaredErrors),
  review: oc
    .route({
      method: "POST",
      path: "/moderation/reports/review",
      summary: "Record an audited moderation decision and enforcement",
    })
    .input(moderationReviewInputSchema)
    .output(moderationReviewOutputSchema)
    .errors(declaredErrors),
  reopen: oc
    .route({
      method: "POST",
      path: "/moderation/reports/reopen",
      summary: "Auditably reopen a resolved report case without extending deadlines",
    })
    .input(moderationReopenInputSchema)
    .output(moderationReopenOutputSchema)
    .errors(declaredErrors),
  merge: oc
    .route({
      method: "POST",
      path: "/moderation/reports/merge",
      summary: "Auditably merge two report cases without changing deadlines",
    })
    .input(moderationMergeInputSchema)
    .output(moderationMergeOutputSchema)
    .errors(declaredErrors),
  erase: oc
    .route({
      method: "POST",
      path: "/moderation/reports/erase",
      summary: "Narrowly authorized D192 erasure of an unresolved report",
    })
    .input(moderationEraseInputSchema)
    .output(moderationEraseOutputSchema)
    .errors(declaredErrors),
  purgeExpired: oc
    .route({
      method: "POST",
      path: "/moderation/reports/purge-expired",
      summary: "Redact report text, evidence and contact past their deadline",
    })
    .input(emptyInputSchema)
    .output(moderationPurgeExpiredOutputSchema)
    .errors(declaredErrors),
};
