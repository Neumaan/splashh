import * as fc from "fast-check";
import { describe, expect, expectTypeOf, it } from "vitest";

import {
  blockPublishSchema,
  linkBlockHandoff,
  linkDestinationKind,
  linkHandoffSchema,
  type DirectContactLinkHandoff,
  type LinkBlockPublish,
  type LinkHandoff,
  type WebLinkHandoff,
} from "../index";

/**
 * Behaviors under test — the typed Spec 7 link handoff (D235, T06.05):
 *
 * 1. Web destinations hand off a stable redirect identity plus required link
 *    checks, optional unfurls and a short-link QR, carrying the web-only
 *    new-tab choice.
 * 2. Email and phone destinations stay direct, untracked contact targets with
 *    no redirect identity or tracking fields.
 * 3. The handoff schema rejects a kind that disagrees with its destination
 *    scheme and rejects unknown keys.
 */

const BLOCK_ID = "01980400-0000-7000-8000-000000000001";

function publishedLink(data: Record<string, unknown>): LinkBlockPublish {
  const parsed = blockPublishSchema.parse({
    id: BLOCK_ID,
    placement: {},
    visibility: { hidden: false, pinned: false },
    type: "link",
    data,
  });
  if (parsed.type !== "link") {
    throw new Error("expected a published link block");
  }
  return parsed;
}

describe("link block handoff (D235, T06.05)", () => {
  it("hands web links to Spec 7 redirect tracking", () => {
    const block = publishedLink({
      title: "Shop",
      destination: "https://shop.example/items",
      openInNewTab: true,
    });
    const handoff = linkBlockHandoff(block);
    expect(handoff).toEqual({
      kind: "web",
      blockId: BLOCK_ID,
      redirectIdentity: BLOCK_ID,
      destination: "https://shop.example/items",
      openInNewTab: true,
      tracking: "redirect",
      linkCheck: "required",
      unfurl: "optional",
      qr: "link-short-url",
    });
    expect(linkHandoffSchema.parse(handoff)).toEqual(handoff);
  });

  it("treats http as a tracked web destination too", () => {
    const handoff = linkBlockHandoff(
      publishedLink({
        title: "Legacy site",
        destination: "http://legacy.example/",
      }),
    );
    expect(handoff.kind).toBe("web");
    if (handoff.kind === "web") {
      expect(handoff.openInNewTab).toBe(false);
      expect(handoff.tracking).toBe("redirect");
    }
  });

  it.each([
    ["email", "mailto:hello@asha.example"],
    ["phone", "tel:+1234567890123"],
  ] as const)("keeps %s links direct and untracked", (kind, destination) => {
    const handoff = linkBlockHandoff(
      publishedLink({ title: "Contact", destination }),
    );
    expect(handoff).toEqual({
      kind,
      blockId: BLOCK_ID,
      destination,
      tracking: "direct",
    });
    expect("redirectIdentity" in handoff).toBe(false);
    expect(linkHandoffSchema.parse(handoff)).toEqual(handoff);
  });

  it("rejects a handoff kind that disagrees with its destination scheme", () => {
    const webWithEmail = linkHandoffSchema.safeParse({
      kind: "web",
      blockId: BLOCK_ID,
      redirectIdentity: BLOCK_ID,
      destination: "mailto:hello@asha.example",
      openInNewTab: false,
      tracking: "redirect",
      linkCheck: "required",
      unfurl: "optional",
      qr: "link-short-url",
    });
    expect(webWithEmail.success).toBe(false);

    const emailWithPhone = linkHandoffSchema.safeParse({
      kind: "email",
      blockId: BLOCK_ID,
      destination: "tel:+1234567890123",
      tracking: "direct",
    });
    expect(emailWithPhone.success).toBe(false);

    const phoneWithEmail = linkHandoffSchema.safeParse({
      kind: "phone",
      blockId: BLOCK_ID,
      destination: "mailto:hello@asha.example",
      tracking: "direct",
    });
    expect(phoneWithEmail.success).toBe(false);
  });

  it("rejects redirect fields on a direct contact handoff and unknown keys", () => {
    const directWithRedirect = linkHandoffSchema.safeParse({
      kind: "email",
      blockId: BLOCK_ID,
      redirectIdentity: BLOCK_ID,
      destination: "mailto:hello@asha.example",
      tracking: "direct",
    });
    expect(directWithRedirect.success).toBe(false);

    const webWithUnexpected = linkHandoffSchema.safeParse({
      kind: "web",
      blockId: BLOCK_ID,
      redirectIdentity: BLOCK_ID,
      destination: "https://shop.example/",
      openInNewTab: false,
      tracking: "redirect",
      linkCheck: "required",
      unfurl: "optional",
      qr: "link-short-url",
      extra: true,
    });
    expect(webWithUnexpected.success).toBe(false);
  });

  it("round-trips generated handoffs for every destination kind", () => {
    const destinations = fc.oneof(
      fc
        .integer({ min: 1, max: 40 })
        .map((length) => `https://${"a".repeat(length)}.example/page`),
      fc
        .integer({ min: 1, max: 20 })
        .map((length) => `mailto:${"a".repeat(length)}@asha.example`),
      fc
        .integer({ min: 7, max: 15 })
        .map((digits) => `tel:+${"1".repeat(digits)}`),
    );
    fc.assert(
      fc.property(destinations, (destination) => {
        const handoff = linkBlockHandoff(
          publishedLink({ title: "Contact", destination }),
        );
        expect(handoff.kind).toBe(linkDestinationKind(destination));
        expect(linkHandoffSchema.parse(handoff)).toEqual(handoff);
      }),
    );
  });

  it("pins the handoff union to web plus direct contact shapes", () => {
    expectTypeOf<LinkHandoff>().toEqualTypeOf<
      WebLinkHandoff | DirectContactLinkHandoff
    >();
  });
});
