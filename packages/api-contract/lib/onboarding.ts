import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { onboardingStepSchema, sessionViewSchema } from "./auth";
import { declaredErrors } from "./errors";

const MAX_SLUG_INPUT_LENGTH = 64;

export const slugUnavailableReasonSchema = z.enum([
  "too-short",
  "too-long",
  "bad-characters",
  "leading-hyphen",
  "trailing-hyphen",
  "double-hyphen",
  "all-digits",
  "reserved",
  "taken",
  "cooldown",
]);
export type SlugUnavailableReason = z.infer<typeof slugUnavailableReasonSchema>;

export const slugCheckInputSchema = z.strictObject({
  slug: z.string().trim().min(1).max(MAX_SLUG_INPUT_LENGTH),
});
export type SlugCheckInput = z.infer<typeof slugCheckInputSchema>;

export const slugCheckOutputSchema = z.strictObject({
  available: z.boolean(),
  reason: slugUnavailableReasonSchema.optional(),
});
export type SlugCheckOutput = z.infer<typeof slugCheckOutputSchema>;

/**
 * D234 collects the page title together with the slug, so the onboarding
 * claim carries both and they are stored atomically with the page row.
 */
export const claimSlugInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(limits.text.pageTitle),
  slug: z.string().trim().min(1).max(MAX_SLUG_INPUT_LENGTH),
});
export type ClaimSlugInput = z.infer<typeof claimSlugInputSchema>;

export const claimSlugOutputSchema = z.strictObject({
  pageId: z.uuid(),
  slug: z.string(),
  session: sessionViewSchema,
});
export type ClaimSlugOutput = z.infer<typeof claimSlugOutputSchema>;

export const advanceStepInputSchema = z.strictObject({
  step: onboardingStepSchema,
});
export type AdvanceStepInput = z.infer<typeof advanceStepInputSchema>;

export const skipStepInputSchema = z.strictObject({
  step: z.enum(["theme", "links"]),
});
export type SkipStepInput = z.infer<typeof skipStepInputSchema>;

export const slugContract = {
  checkAvailability: oc
    .route({
      method: "POST",
      path: "/slug/check",
      summary: "Authenticated live slug availability check",
    })
    .input(slugCheckInputSchema)
    .output(slugCheckOutputSchema)
    .errors(declaredErrors),
};

export const onboardingContract = {
  claimSlug: oc
    .route({
      method: "POST",
      path: "/onboarding/claim-slug",
      summary: "Create initial page and claim slug atomically",
    })
    .input(claimSlugInputSchema)
    .output(claimSlugOutputSchema)
    .errors(declaredErrors),
  advanceStep: oc
    .route({
      method: "POST",
      path: "/onboarding/advance",
      summary: "Persist onboarding step advancement",
    })
    .input(advanceStepInputSchema)
    .output(sessionViewSchema)
    .errors(declaredErrors),
  skipStep: oc
    .route({
      method: "POST",
      path: "/onboarding/skip",
      summary: "Skip optional onboarding step",
    })
    .input(skipStepInputSchema)
    .output(sessionViewSchema)
    .errors(declaredErrors),
};
