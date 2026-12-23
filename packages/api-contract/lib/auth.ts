import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors, emptyInputSchema } from "./errors";

export const roleSchema = z.enum(["creator", "admin"]);
export type Role = z.infer<typeof roleSchema>;

export const onboardingStepSchema = z.enum([
  "account",
  "slug",
  "theme",
  "links",
  "publish",
  "completed",
]);
export type OnboardingStep = z.infer<typeof onboardingStepSchema>;

export const authProviderSchema = z.enum(["credential", "google"]);
export type AuthProvider = z.infer<typeof authProviderSchema>;

export const sessionViewSchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  role: roleSchema,
  timezone: z.string(),
  twoFactorEnabled: z.boolean(),
  hasPassword: z.boolean(),
  linkedProviders: z.array(authProviderSchema),
  onboardingStep: onboardingStepSchema,
  onboardingCompletedAt: z.iso.datetime().nullable(),
  consentRequired: z.boolean(),
  deletionScheduledFor: z.iso.datetime().nullable(),
  banned: z.boolean(),
  banReason: z.string().nullable(),
  freshUntil: z.iso.datetime().nullable(),
});
export type SessionView = z.infer<typeof sessionViewSchema>;

export const sessionRecordSchema = z.strictObject({
  id: z.string().min(1).max(limits.auth.sessionIdMaxChars),
  userAgent: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  current: z.boolean(),
});
export type SessionRecord = z.infer<typeof sessionRecordSchema>;

export const completeConsentInputSchema = z.strictObject({
  ageConfirmed: z.literal(true),
  termsAccepted: z.literal(true),
  termsVersion: z.string().min(1).max(limits.auth.termsVersionMaxChars),
  timezone: z.string().min(1).max(limits.schedule.timeZoneMaxChars),
});
export type CompleteConsentInput = z.infer<typeof completeConsentInputSchema>;

export const declineConsentOutputSchema = z.strictObject({
  declined: z.boolean(),
});
export type DeclineConsentOutput = z.infer<typeof declineConsentOutputSchema>;

export const listSessionsOutputSchema = z.strictObject({
  sessions: z.array(sessionRecordSchema),
});
export type ListSessionsOutput = z.infer<typeof listSessionsOutputSchema>;

export const revokeSessionInputSchema = z.strictObject({
  sessionId: z.string().min(1).max(limits.auth.sessionIdMaxChars),
});
export type RevokeSessionInput = z.infer<typeof revokeSessionInputSchema>;

export const revokeSessionOutputSchema = z.strictObject({
  revoked: z.boolean(),
});
export type RevokeSessionOutput = z.infer<typeof revokeSessionOutputSchema>;

export const revokeOtherSessionsOutputSchema = z.strictObject({
  revokedCount: z.number().int().nonnegative(),
});
export type RevokeOtherSessionsOutput = z.infer<
  typeof revokeOtherSessionsOutputSchema
>;

export const requestFreshnessChallengeOutputSchema = z.strictObject({
  sent: z.boolean(),
  expiresAt: z.iso.datetime(),
});
export type RequestFreshnessChallengeOutput = z.infer<
  typeof requestFreshnessChallengeOutputSchema
>;

export const verifyFreshnessChallengeInputSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(limits.auth.otpMinLength)
    .max(limits.auth.otpMaxLength),
});
export type VerifyFreshnessChallengeInput = z.infer<
  typeof verifyFreshnessChallengeInputSchema
>;

export const verifyFreshnessChallengeOutputSchema = z.strictObject({
  freshUntil: z.iso.datetime(),
});
export type VerifyFreshnessChallengeOutput = z.infer<
  typeof verifyFreshnessChallengeOutputSchema
>;

export const twoFactorCodeInputSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(limits.auth.otpMinLength)
    .max(limits.auth.otpMaxLength),
});
export type TwoFactorCodeInput = z.infer<typeof twoFactorCodeInputSchema>;

export const optionalTwoFactorCodeInputSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .min(limits.auth.otpMinLength)
    .max(limits.auth.otpMaxLength)
    .optional(),
  password: z.string().min(1).max(limits.auth.passwordMaxLength).optional(),
});
export type OptionalTwoFactorCodeInput = z.infer<
  typeof optionalTwoFactorCodeInputSchema
>;

export const disableTwoFactorOutputSchema = z.strictObject({
  disabled: z.boolean(),
});
export type DisableTwoFactorOutput = z.infer<
  typeof disableTwoFactorOutputSchema
>;

export const regenerateBackupCodesOutputSchema = z.strictObject({
  backupCodes: z.array(z.string()),
});
export type RegenerateBackupCodesOutput = z.infer<
  typeof regenerateBackupCodesOutputSchema
>;

export const authContract = {
  session: oc
    .route({
      method: "POST",
      path: "/auth/session",
      summary: "Current session",
    })
    .input(emptyInputSchema)
    .output(sessionViewSchema.nullable())
    .errors(declaredErrors),
  completeConsent: oc
    .route({
      method: "POST",
      path: "/auth/consent/complete",
      summary: "Accept 18+ and legal terms",
    })
    .input(completeConsentInputSchema)
    .output(sessionViewSchema)
    .errors(declaredErrors),
  declineConsent: oc
    .route({
      method: "POST",
      path: "/auth/consent/decline",
      summary: "Decline terms and cancel incomplete account",
    })
    .input(emptyInputSchema)
    .output(declineConsentOutputSchema)
    .errors(declaredErrors),
  listSessions: oc
    .route({
      method: "POST",
      path: "/auth/sessions/list",
      summary: "List active sessions",
    })
    .input(emptyInputSchema)
    .output(listSessionsOutputSchema)
    .errors(declaredErrors),
  revokeSession: oc
    .route({
      method: "POST",
      path: "/auth/sessions/revoke",
      summary: "Revoke one active session",
    })
    .input(revokeSessionInputSchema)
    .output(revokeSessionOutputSchema)
    .errors(declaredErrors),
  revokeOtherSessions: oc
    .route({
      method: "POST",
      path: "/auth/sessions/revoke-others",
      summary: "Sign out all other devices",
    })
    .input(emptyInputSchema)
    .output(revokeOtherSessionsOutputSchema)
    .errors(declaredErrors),
  requestFreshnessChallenge: oc
    .route({
      method: "POST",
      path: "/auth/freshness/request",
      summary: "Send email OTP for recent-auth challenge",
    })
    .input(emptyInputSchema)
    .output(requestFreshnessChallengeOutputSchema)
    .errors(declaredErrors),
  verifyFreshnessChallenge: oc
    .route({
      method: "POST",
      path: "/auth/freshness/verify",
      summary: "Verify email OTP or TOTP to refresh session",
    })
    .input(verifyFreshnessChallengeInputSchema)
    .output(verifyFreshnessChallengeOutputSchema)
    .errors(declaredErrors),
  disableTwoFactor: oc
    .route({
      method: "POST",
      path: "/auth/two-factor/disable",
      summary: "Disable TOTP 2FA using the enrolled factor",
    })
    .input(twoFactorCodeInputSchema)
    .output(disableTwoFactorOutputSchema)
    .errors(declaredErrors),
  regenerateBackupCodes: oc
    .route({
      method: "POST",
      path: "/auth/two-factor/backup-codes",
      summary: "Regenerate 2FA recovery codes",
    })
    .input(optionalTwoFactorCodeInputSchema)
    .output(regenerateBackupCodesOutputSchema)
    .errors(declaredErrors),
};
