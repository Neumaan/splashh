import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { sessionViewSchema } from "./auth";
import { declaredErrors, emptyInputSchema } from "./errors";

export const exportStatusSchema = z.enum([
  "pending",
  "processing",
  "ready",
  "failed",
]);
export type ExportStatus = z.infer<typeof exportStatusSchema>;

export const updateProfileInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(limits.auth.nameMaxChars),
  timezone: z.string().trim().min(1).max(limits.schedule.timeZoneMaxChars),
});
export type UpdateProfileInput = z.infer<typeof updateProfileInputSchema>;

export const changeEmailInputSchema = z.strictObject({
  newEmail: z.email().max(limits.auth.emailMaxChars),
});
export type ChangeEmailInput = z.infer<typeof changeEmailInputSchema>;

export const setPasswordInputSchema = z.strictObject({
  newPassword: z.string().min(1).max(limits.auth.passwordMaxLength),
});
export type SetPasswordInput = z.infer<typeof setPasswordInputSchema>;

export const setPasswordOutputSchema = z.strictObject({
  set: z.boolean(),
});
export type SetPasswordOutput = z.infer<typeof setPasswordOutputSchema>;

export const unlinkGoogleOutputSchema = z.strictObject({
  unlinked: z.boolean(),
});
export type UnlinkGoogleOutput = z.infer<typeof unlinkGoogleOutputSchema>;

export const exportViewSchema = z.strictObject({
  id: z.uuid(),
  status: exportStatusSchema,
  requestedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
});
export type ExportView = z.infer<typeof exportViewSchema>;

export const requestDeletionInputSchema = z.strictObject({
  confirm: z.literal(true),
});
export type RequestDeletionInput = z.infer<typeof requestDeletionInputSchema>;

export const requestDeletionOutputSchema = z.strictObject({
  deletionScheduledFor: z.iso.datetime(),
});
export type RequestDeletionOutput = z.infer<typeof requestDeletionOutputSchema>;

export const accountContract = {
  updateProfile: oc
    .route({
      method: "POST",
      path: "/account/profile/update",
      summary: "Update profile name and IANA timezone",
    })
    .input(updateProfileInputSchema)
    .output(sessionViewSchema)
    .errors(declaredErrors),
  changeEmail: oc
    .route({
      method: "POST",
      path: "/account/email/change",
      summary: "Change account email with recent-auth guard",
    })
    .input(changeEmailInputSchema)
    .output(sessionViewSchema)
    .errors(declaredErrors),
  unlinkGoogle: oc
    .route({
      method: "POST",
      path: "/account/google/unlink",
      summary: "Unlink Google OAuth provider",
    })
    .input(emptyInputSchema)
    .output(unlinkGoogleOutputSchema)
    .errors(declaredErrors),
  setPassword: oc
    .route({
      method: "POST",
      path: "/account/password/set",
      summary: "Set initial password for passwordless OAuth account",
    })
    .input(setPasswordInputSchema)
    .output(setPasswordOutputSchema)
    .errors(declaredErrors),
  requestExport: oc
    .route({
      method: "POST",
      path: "/account/export/request",
      summary: "Queue asynchronous creator data export",
    })
    .input(emptyInputSchema)
    .output(exportViewSchema)
    .errors(declaredErrors),
  getExportStatus: oc
    .route({
      method: "POST",
      path: "/account/export/status",
      summary: "Read latest data export status",
    })
    .input(emptyInputSchema)
    .output(exportViewSchema.nullable())
    .errors(declaredErrors),
  requestDeletion: oc
    .route({
      method: "POST",
      path: "/account/delete/request",
      summary: "Request account deletion with 14-day grace period",
    })
    .input(requestDeletionInputSchema)
    .output(requestDeletionOutputSchema)
    .errors(declaredErrors),
  reactivate: oc
    .route({
      method: "POST",
      path: "/account/reactivate",
      summary: "Explicitly reactivate account during deletion grace",
    })
    .input(emptyInputSchema)
    .output(sessionViewSchema)
    .errors(declaredErrors),
};
