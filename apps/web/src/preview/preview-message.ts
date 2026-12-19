import {
  pageDocumentV1DraftSchema,
  socialNetworkSchema,
  type SocialNetwork,
} from "@saas/api-contract";
import { z } from "zod";

import { PREVIEW_MESSAGE_TYPE, type PreviewMessage } from "./preview-protocol";

/**
 * Incoming preview message validation (D230, T06.04): the entry accepts only
 * the exact preview payload with a schema-valid v1 draft, a usable instant, a
 * device width and complete host labels. An invalid or unsolicited message is
 * ignored — the preview renders validated content only, never a guess.
 */

const socialLabelsSchema = z.record(z.string(), z.string());
const completeSocialLabels = z.record(socialNetworkSchema, z.string());

const previewMessageSchema = z.object({
  type: z.literal(PREVIEW_MESSAGE_TYPE),
  document: pageDocumentV1DraftSchema,
  now: z.union([z.date(), z.string()]),
  width: z.enum(["phone", "desktop"]),
  labels: z.object({
    socialNetworks: socialLabelsSchema,
    video: z.string(),
    music: z.string(),
    opensInNewTab: z.string(),
  }),
});

/**
 * Reconstructs the enum-keyed label record from the validated string map: a
 * label must exist for every network the contract knows, so a missing entry
 * makes the whole message invalid. The enum-keyed record schema completes the
 * reconstruction soundly — no unchecked narrowing.
 */
function buildSocialLabels(
  raw: Record<string, string>,
): Record<SocialNetwork, string> | undefined {
  const socialNetworks: Partial<Record<SocialNetwork, string>> = {};
  for (const network of socialNetworkSchema.options) {
    const label = raw[network];
    if (label === undefined) {
      return undefined;
    }
    socialNetworks[network] = label;
  }
  const complete = completeSocialLabels.safeParse(socialNetworks);
  return complete.success ? complete.data : undefined;
}

/**
 * Parses one incoming message. Returns `undefined` for anything that is not a
 * complete, schema-valid preview message, so the caller can drop it silently.
 */
export function parsePreviewMessage(data: unknown): PreviewMessage | undefined {
  const parsed = previewMessageSchema.safeParse(data);
  if (!parsed.success) {
    return undefined;
  }
  const { document, now, width, labels } = parsed.data;
  const socialNetworks = buildSocialLabels(labels.socialNetworks);
  if (socialNetworks === undefined) {
    return undefined;
  }
  const message: PreviewMessage = {
    type: PREVIEW_MESSAGE_TYPE,
    document,
    now,
    width,
    labels: {
      socialNetworks,
      video: labels.video,
      music: labels.music,
      opensInNewTab: labels.opensInNewTab,
    },
  };
  return message;
}
