import { oc, type ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

import {
  accountContract,
  changeEmailInputSchema,
  exportStatusSchema,
  exportViewSchema,
  requestDeletionInputSchema,
  requestDeletionOutputSchema,
  setPasswordInputSchema,
  setPasswordOutputSchema,
  unlinkGoogleOutputSchema,
  updateProfileInputSchema,
  type ChangeEmailInput,
  type ExportStatus,
  type ExportView,
  type RequestDeletionInput,
  type RequestDeletionOutput,
  type SetPasswordInput,
  type SetPasswordOutput,
  type UnlinkGoogleOutput,
  type UpdateProfileInput,
} from "./lib/account";
import {
  authContract,
  authProviderSchema,
  completeConsentInputSchema,
  declineConsentOutputSchema,
  disableTwoFactorOutputSchema,
  listSessionsOutputSchema,
  onboardingStepSchema,
  optionalTwoFactorCodeInputSchema,
  regenerateBackupCodesOutputSchema,
  requestFreshnessChallengeOutputSchema,
  revokeOtherSessionsOutputSchema,
  revokeSessionInputSchema,
  revokeSessionOutputSchema,
  roleSchema,
  sessionRecordSchema,
  sessionViewSchema,
  twoFactorCodeInputSchema,
  verifyFreshnessChallengeInputSchema,
  verifyFreshnessChallengeOutputSchema,
  type AuthProvider,
  type CompleteConsentInput,
  type DeclineConsentOutput,
  type DisableTwoFactorOutput,
  type ListSessionsOutput,
  type OnboardingStep,
  type OptionalTwoFactorCodeInput,
  type RegenerateBackupCodesOutput,
  type RequestFreshnessChallengeOutput,
  type RevokeOtherSessionsOutput,
  type RevokeSessionInput,
  type RevokeSessionOutput,
  type Role,
  type SessionRecord,
  type SessionView,
  type TwoFactorCodeInput,
  type VerifyFreshnessChallengeInput,
  type VerifyFreshnessChallengeOutput,
} from "./lib/auth";
import {
  declaredErrors,
  emptyInputSchema,
  errorCodeSchema,
  errorEnvelopeSchema,
  type EmptyInput,
  type ErrorCode,
} from "./lib/errors";
import {
  advanceStepInputSchema,
  claimSlugInputSchema,
  claimSlugOutputSchema,
  onboardingContract,
  skipStepInputSchema,
  slugCheckInputSchema,
  slugCheckOutputSchema,
  slugContract,
  slugUnavailableReasonSchema,
  type AdvanceStepInput,
  type ClaimSlugInput,
  type ClaimSlugOutput,
  type SkipStepInput,
  type SlugCheckInput,
  type SlugCheckOutput,
  type SlugUnavailableReason,
} from "./lib/onboarding";

export {
  advanceStepInputSchema,
  authProviderSchema,
  changeEmailInputSchema,
  claimSlugInputSchema,
  claimSlugOutputSchema,
  completeConsentInputSchema,
  declineConsentOutputSchema,
  disableTwoFactorOutputSchema,
  emptyInputSchema,
  errorCodeSchema,
  errorEnvelopeSchema,
  exportStatusSchema,
  exportViewSchema,
  listSessionsOutputSchema,
  onboardingStepSchema,
  optionalTwoFactorCodeInputSchema,
  regenerateBackupCodesOutputSchema,
  requestDeletionInputSchema,
  requestDeletionOutputSchema,
  requestFreshnessChallengeOutputSchema,
  revokeOtherSessionsOutputSchema,
  revokeSessionInputSchema,
  revokeSessionOutputSchema,
  roleSchema,
  sessionRecordSchema,
  sessionViewSchema,
  setPasswordInputSchema,
  setPasswordOutputSchema,
  skipStepInputSchema,
  slugCheckInputSchema,
  slugCheckOutputSchema,
  slugUnavailableReasonSchema,
  twoFactorCodeInputSchema,
  unlinkGoogleOutputSchema,
  updateProfileInputSchema,
  verifyFreshnessChallengeInputSchema,
  verifyFreshnessChallengeOutputSchema,
};

export type {
  AdvanceStepInput,
  AuthProvider,
  ChangeEmailInput,
  ClaimSlugInput,
  ClaimSlugOutput,
  CompleteConsentInput,
  DeclineConsentOutput,
  DisableTwoFactorOutput,
  EmptyInput,
  ErrorCode,
  ExportStatus,
  ExportView,
  ListSessionsOutput,
  OnboardingStep,
  OptionalTwoFactorCodeInput,
  RegenerateBackupCodesOutput,
  RequestDeletionInput,
  RequestDeletionOutput,
  RequestFreshnessChallengeOutput,
  RevokeOtherSessionsOutput,
  RevokeSessionInput,
  RevokeSessionOutput,
  Role,
  SessionRecord,
  SessionView,
  SetPasswordInput,
  SetPasswordOutput,
  SkipStepInput,
  SlugCheckInput,
  SlugCheckOutput,
  SlugUnavailableReason,
  TwoFactorCodeInput,
  UnlinkGoogleOutput,
  UpdateProfileInput,
  VerifyFreshnessChallengeInput,
  VerifyFreshnessChallengeOutput,
};

export const systemInfoInputSchema = emptyInputSchema;

export const systemInfoOutputSchema = z.strictObject({
  version: z.string(),
  commit: z.string(),
});

export type SystemInfoInput = z.infer<typeof systemInfoInputSchema>;
export type SystemInfoOutput = z.infer<typeof systemInfoOutputSchema>;

/** A deployment fact only: no database, no uptime, no library versions (D145). */
export const systemInfo = oc
  .route({ method: "POST", path: "/system/info", summary: "Deployment facts" })
  .input(systemInfoInputSchema)
  .output(systemInfoOutputSchema)
  .errors(declaredErrors);

export const contract = {
  system: { info: systemInfo },
  auth: authContract,
  account: accountContract,
  slug: slugContract,
  onboarding: onboardingContract,
};

/**
 * The shape a typed client sees. Declared structurally so the contract package
 * needs no client transport dependency; the API's router is checked against it
 * with `expectTypeOf` and every call is verified in-process (spec §7.3).
 */
export type ContractClient = ContractRouterClient<typeof contract>;
export type AppClient = ContractClient;
