import {
  providerEmbedPolicy,
  providerEmbedProviderIds,
  type ProviderEmbedKind,
  type ProviderEmbedProviderId,
} from "@saas/config/provider-embeds";
import { limits } from "@saas/config/limits";
import { z } from "zod";

import type { BlockPublish } from "./page-document";
import { parseProviderShareUrl } from "./provider-embeds";

/**
 * Typed embed handoff to the public host (D20, D224, D236, T06.07). Spec 6
 * owns authoring, provider URL parsing and the shared local preview; the
 * public host consumes one handoff per published Video/Music block so it
 * never re-derives the provider allow-list or url shape.
 *
 * The handoff carries the canonical provider link for the persistent
 * fallback, the official iframe URL derived from parsed identifiers, the exact
 * frame origin that a scoped `frame-src` may allow, and the D236 activation
 * contract: no provider network activity before the visitor activates the
 * embed and applicable Spec 15 consent allows it. The handoff itself never
 * activates anything.
 */

export const embedBlockHandoffSchema = z
  .strictObject({
    kind: z.enum(["video", "music"]),
    blockId: z.uuid(),
    provider: z.enum(providerEmbedProviderIds),
    canonicalUrl: z.string().max(limits.content.destinationChars),
    embedUrl: z.string().max(limits.content.destinationChars),
    frameOrigin: z.string().max(limits.content.destinationChars),
    activation: z.literal("visitor-action-and-consent"),
    networkBeforeActivation: z.literal("none"),
  })
  .superRefine((handoff, ctx) => {
    const parsed = parseProviderShareUrl(handoff.canonicalUrl, handoff.kind);
    const policy = providerEmbedPolicy[handoff.provider];
    if (
      parsed === undefined ||
      parsed.provider !== handoff.provider ||
      parsed.embedUrl !== handoff.embedUrl ||
      policy.embedOrigin !== handoff.frameOrigin
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["embedUrl"],
        message:
          "embed handoff must match the parsed provider canonical URL, official embed URL and frame origin",
      });
    }
  });

export type EmbedBlockHandoff = z.infer<typeof embedBlockHandoffSchema>;
export type EmbedBlockPublish = Extract<
  BlockPublish,
  { type: "video" | "music" }
>;

export interface EmbedBlockHandoffValues {
  readonly kind: ProviderEmbedKind;
  readonly blockId: string;
  readonly provider: ProviderEmbedProviderId;
  readonly canonicalUrl: string;
  readonly embedUrl: string;
  readonly frameOrigin: string;
  readonly activation: "visitor-action-and-consent";
  readonly networkBeforeActivation: "none";
}

/**
 * Derives the public host handoff from a publish-complete Video or Music
 * block. The publish contract already validated the share URL; parsing here
 * re-derives the canonical link and official embed URL without any provider
 * request.
 */
export function embedBlockHandoff(
  block: EmbedBlockPublish,
): EmbedBlockHandoffValues {
  const parsed = parseProviderShareUrl(block.data.url, block.type);
  if (parsed === undefined) {
    throw new RangeError("Embed block share URL failed validation");
  }
  return {
    kind: parsed.kind,
    blockId: block.id,
    provider: parsed.provider,
    canonicalUrl: parsed.canonicalUrl,
    embedUrl: parsed.embedUrl,
    frameOrigin: providerEmbedPolicy[parsed.provider].embedOrigin,
    activation: "visitor-action-and-consent",
    networkBeforeActivation: "none",
  };
}
