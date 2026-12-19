import { z } from "zod";

import {
  linkDestinationKind,
  linkDestinationSchema,
  type BlockPublish,
} from "./page-document";

/**
 * Typed link handoff to Spec 7's public services (D235, D236, T06.05). Spec 6
 * owns authoring, the four-scheme destination contract and the shared
 * renderer; Spec 7 consumes one handoff per published Link block so it does
 * not re-derive scheme policy:
 *
 * - `web` destinations are tracked through Spec 7's redirect identity (the
 *   stable link id, which Spec 7 maps to a short code), require a link safety
 *   check, are eligible for optional unfurls and a per-link QR short URL.
 * - `email` and `phone` destinations stay direct, untracked links and are
 *   kept separate from redirect handling (no redirect identity, no link
 *   check, no unfurl, no link QR).
 */

export const webLinkHandoffSchema = z.strictObject({
  kind: z.literal("web"),
  blockId: z.uuid(),
  /** Stable identity Spec 7 maps to its redirect short code (T07.03). */
  redirectIdentity: z.uuid(),
  destination: linkDestinationSchema,
  openInNewTab: z.boolean(),
  tracking: z.literal("redirect"),
  linkCheck: z.literal("required"),
  unfurl: z.literal("optional"),
  qr: z.literal("link-short-url"),
});

export const directContactLinkHandoffSchema = z.strictObject({
  kind: z.enum(["email", "phone"]),
  blockId: z.uuid(),
  destination: linkDestinationSchema,
  tracking: z.literal("direct"),
});

export const linkHandoffSchema = z
  .discriminatedUnion("kind", [
    webLinkHandoffSchema,
    directContactLinkHandoffSchema,
  ])
  .superRefine((handoff, ctx) => {
    if (linkDestinationKind(handoff.destination) !== handoff.kind) {
      ctx.addIssue({
        code: "custom",
        path: ["destination"],
        message: "handoff kind must match the destination scheme",
      });
    }
  });

export type LinkHandoff = z.infer<typeof linkHandoffSchema>;
export type WebLinkHandoff = z.infer<typeof webLinkHandoffSchema>;
export type DirectContactLinkHandoff = z.infer<
  typeof directContactLinkHandoffSchema
>;

export type LinkBlockPublish = Extract<BlockPublish, { type: "link" }>;

/**
 * Derives Spec 7's typed handoff from a publish-complete Link block. The
 * publish contract already validated the destination, so the four schemes map
 * exhaustively to the web redirect or direct contact shapes.
 */
export function linkBlockHandoff(block: LinkBlockPublish): LinkHandoff {
  const { destination, openInNewTab } = block.data;
  const kind = linkDestinationKind(destination);
  if (kind === "web") {
    return {
      kind: "web",
      blockId: block.id,
      redirectIdentity: block.id,
      destination,
      openInNewTab,
      tracking: "redirect",
      linkCheck: "required",
      unfurl: "optional",
      qr: "link-short-url",
    };
  }
  if (kind === "email" || kind === "phone") {
    return {
      kind,
      blockId: block.id,
      destination,
      tracking: "direct",
    };
  }
  throw new RangeError("Link block destination failed validation");
}
