import {
  pageDocumentV1DraftSchema,
  socialNetworkSchema,
  type ProviderEmbedProviderId,
  type SocialNetwork,
} from "@saas/api-contract";
import { providerEmbedProviderIds } from "@saas/config/provider-embeds";
import { z } from "zod";

import {
  PREVIEW_MESSAGE_TYPE,
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_SELECT_PROFILE_MESSAGE_TYPE,
  type PreviewMessage,
  type PreviewReadyMessage,
  type PreviewSelectProfileMessage,
} from "./preview-protocol";

/**
 * Incoming preview message validation (D230, T06.04): the entry accepts only
 * the exact preview payload with a schema-valid v1 draft, a usable instant, a
 * device width and complete host labels. An invalid or unsolicited message is
 * ignored — the preview renders validated content only, never a guess.
 */

const labelRecordSchema = z.record(z.string(), z.string());
const completeSocialLabels = z.record(socialNetworkSchema, z.string());
const completeEmbedTitles = z.record(
  z.enum(providerEmbedProviderIds),
  z.string(),
);

const previewFontSourceSchema = z.strictObject({
  assetId: z.uuid(),
  src: z.string().min(1),
});

const previewMessageSchema = z.object({
  type: z.literal(PREVIEW_MESSAGE_TYPE),
  document: pageDocumentV1DraftSchema,
  now: z.union([z.date(), z.string()]),
  width: z.enum(["phone", "desktop"]),
  fonts: z.array(previewFontSourceSchema),
  labels: z.object({
    socialNetworks: labelRecordSchema,
    video: z.string(),
    music: z.string(),
    embedTitles: labelRecordSchema,
    opensInNewTab: z.string(),
    selectProfile: z.string(),
    carouselGroup: z.string(),
    carouselPrevious: z.string(),
    carouselNext: z.string(),
    carouselPosition: z.string(),
  }),
});

const selectProfileMessageSchema = z.strictObject({
  type: z.literal(PREVIEW_SELECT_PROFILE_MESSAGE_TYPE),
});

const readyMessageSchema = z.strictObject({
  type: z.literal(PREVIEW_READY_MESSAGE_TYPE),
});

/**
 * Validates one preview-to-host ready notification. Only the exact ready
 * payload is accepted so the host reposts the draft only to a listener that
 * announced itself.
 */
export function parsePreviewReadyMessage(
  data: unknown,
): PreviewReadyMessage | undefined {
  const parsed = readyMessageSchema.safeParse(data);
  return parsed.success ? { type: PREVIEW_READY_MESSAGE_TYPE } : undefined;
}

/**
 * Validates one preview-to-host selection notification. Only the exact
 * selection payload is accepted; extra keys, wrong tags and other values are
 * ignored so the host never acts on unsolicited input.
 */
export function parsePreviewSelectProfileMessage(
  data: unknown,
): PreviewSelectProfileMessage | undefined {
  const parsed = selectProfileMessageSchema.safeParse(data);
  return parsed.success
    ? { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE }
    : undefined;
}

/**
 * Reconstructs the enum-keyed label record from the validated string map: a
 * label must exist for every network the contract knows, so a missing entry
 * makes the whole message invalid. The enum-keyed record schema completes the
 * reconstruction soundly — no unchecked narrowing.
 */
function buildCompleteLabels<Key extends string>(
  keys: readonly Key[],
  raw: Record<string, string>,
  schema: z.ZodType<Record<Key, string>>,
): Record<Key, string> | undefined {
  const labels: Partial<Record<Key, string>> = {};
  for (const key of keys) {
    const label = raw[key];
    if (label === undefined) {
      return undefined;
    }
    labels[key] = label;
  }
  const complete = schema.safeParse(labels);
  return complete.success ? complete.data : undefined;
}

function buildSocialLabels(
  raw: Record<string, string>,
): Record<SocialNetwork, string> | undefined {
  return buildCompleteLabels(
    socialNetworkSchema.options,
    raw,
    completeSocialLabels,
  );
}

function buildEmbedTitles(
  raw: Record<string, string>,
): Record<ProviderEmbedProviderId, string> | undefined {
  return buildCompleteLabels(
    providerEmbedProviderIds,
    raw,
    completeEmbedTitles,
  );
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
  const { document, now, width, labels, fonts } = parsed.data;
  const socialNetworks = buildSocialLabels(labels.socialNetworks);
  const embedTitles = buildEmbedTitles(labels.embedTitles);
  if (socialNetworks === undefined || embedTitles === undefined) {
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
      embedTitles,
      opensInNewTab: labels.opensInNewTab,
      selectProfile: labels.selectProfile,
      carouselGroup: labels.carouselGroup,
      carouselPrevious: labels.carouselPrevious,
      carouselNext: labels.carouselNext,
      carouselPosition: labels.carouselPosition,
    },
    fonts,
  };
  return message;
}
