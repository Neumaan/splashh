import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";
import { linkDestinationSchema } from "./page-document";

/**
 * Optional link metadata preview contract (T07.04): the creator commits an
 * eligible HTTPS destination (automatic) or explicitly refreshes it; the API
 * returns a separate suggestion, never writing over manual fields. This shape
 * predicate is shared by the editor and API so HTTPS/credential eligibility is
 * never re-derived in the UI; DNS, address and policy safety live in the API.
 */

export function isEligibleLinkPreviewDestination(raw: string): boolean {
  const trimmed = raw.trim();
  if (!linkDestinationSchema.safeParse(trimmed).success) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.username === "" &&
    url.password === "" &&
    url.port === "" &&
    url.hostname.length > 0
  );
}

export const linkPreviewModeSchema = z.enum(["automatic", "refresh"]);
export type LinkPreviewMode = z.infer<typeof linkPreviewModeSchema>;

export const linkPreviewInputSchema = z.strictObject({
  url: z.string().trim().min(1).max(limits.content.destinationChars),
  mode: linkPreviewModeSchema,
});
export type LinkPreviewInput = z.infer<typeof linkPreviewInputSchema>;

export const linkPreviewStatusSchema = z.enum(["ready", "unavailable"]);
export type LinkPreviewStatus = z.infer<typeof linkPreviewStatusSchema>;

export const linkPreviewImageSchema = z.strictObject({
  assetId: z.uuid(),
  url: z.string().min(1).max(limits.content.destinationChars),
  expiresAt: z.iso.datetime(),
});
export type LinkPreviewImage = z.infer<typeof linkPreviewImageSchema>;

export const linkPreviewOutputSchema = z.strictObject({
  url: z.string().min(1).max(limits.content.destinationChars),
  status: linkPreviewStatusSchema,
  title: z.string().max(limits.text.linkTitle).nullable(),
  image: linkPreviewImageSchema.nullable(),
});
export type LinkPreviewOutput = z.infer<typeof linkPreviewOutputSchema>;

export const linksContract = {
  preview: oc
    .route({
      method: "POST",
      path: "/links/preview",
      summary: "Guarded optional metadata preview for an HTTPS destination",
    })
    .input(linkPreviewInputSchema)
    .output(linkPreviewOutputSchema)
    .errors(declaredErrors),
};
