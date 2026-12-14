import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  buildMarketingSeo,
  buildOrganizationSchema,
  normalizeMarketingPath,
  toJsonLd,
} from "../src/lib/seo";

/**
 * Behaviours under test (D219, D220, D224):
 *
 * 1. Canonical URLs are absolute, path-normalized and omitted on noindex pages.
 * 2. Social cards, favicons and Apple touch icons appear only when an approved
 *    asset exists; absent config never becomes a placeholder URL.
 * 3. Organization structured data appears only for an operator-verified legal
 *    name and postal address, and the JSON-LD cannot close its script tag.
 * 4. Hreflang stays absent while only English ships on unprefixed URLs.
 */
const INPUT = {
  title: "Pricing · Splashh",
  description: "One plan with everything a creator needs.",
  pathname: "/pricing/",
} as const;

describe("marketing SEO projection", () => {
  it("builds a normalized absolute canonical and omits unapproved assets", () => {
    const seo = buildMarketingSeo(INPUT);

    expect(seo.canonical).toBe("https://splashh.me/pricing");
    expect(seo.image).toBeNull();
    expect(seo.imageUrl).toBeNull();
    expect(seo.twitterCard).toBe("summary");
    expect(seo.favicon).toBeNull();
    expect(seo.appleTouchIcon).toBeNull();
    expect(seo.organizationSchema).toBeNull();
    expect(seo.jsonLd).toBeNull();
    expect(seo.hreflang).toEqual([]);
    expect(seo.noindex).toBe(false);
    expect(seo.type).toBe("website");
  });

  it("omits the canonical on a noindex page but keeps page metadata", () => {
    const seo = buildMarketingSeo({ ...INPUT, noindex: true });

    expect(seo.canonical).toBeNull();
    expect(seo.noindex).toBe(true);
    expect(seo.title).toBe(INPUT.title);
    expect(seo.description).toBe(INPUT.description);
  });

  it("renders a configured social card with known dimensions", () => {
    const image = { src: "/social/default.png", width: 1200, height: 630 };
    const seo = buildMarketingSeo(INPUT, {
      ...site,
      assets: {
        ...site.assets,
        defaultOgImage: image,
        favicon: "/favicon.ico",
        appleTouchIcon: "/apple-touch-icon.png",
      },
    });

    expect(seo.image).toEqual(image);
    expect(seo.imageUrl).toBe("https://splashh.me/social/default.png");
    expect(seo.twitterCard).toBe("summary_large_image");
    expect(seo.favicon).toBe("/favicon.ico");
    expect(seo.appleTouchIcon).toBe("/apple-touch-icon.png");
  });

  it("honours an explicit null image instead of falling back to config", () => {
    const seo = buildMarketingSeo(
      { ...INPUT, image: null },
      {
        ...site,
        assets: {
          ...site.assets,
          defaultOgImage: {
            src: "/social/default.png",
            width: 1200,
            height: 630,
          },
        },
      },
    );

    expect(seo.image).toBeNull();
    expect(seo.imageUrl).toBeNull();
    expect(seo.twitterCard).toBe("summary");
  });

  it("emits organization schema only for verified, complete legal identity", () => {
    const unverified = buildMarketingSeo(INPUT);
    expect(unverified.organizationSchema).toBeNull();

    const incomplete = buildMarketingSeo(INPUT, {
      ...site,
      legalIdentity: {
        verified: true,
        legalName: "  ",
        postalAddress: null,
      },
    });
    expect(incomplete.organizationSchema).toBeNull();

    const verifiedOptions = {
      ...site,
      legalIdentity: {
        verified: true,
        legalName: "Splashh Labs Ltd",
        postalAddress: "1 Example Street, London",
      },
      socialLinks: [
        { label: "Mastodon", url: "https://social.example/@splashh" },
      ],
    };
    const verified = buildMarketingSeo(INPUT, verifiedOptions);

    expect(verified.organizationSchema).toEqual({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Splashh Labs Ltd",
      url: "https://splashh.me",
      address: "1 Example Street, London",
      sameAs: ["https://social.example/@splashh"],
    });
    expect(verified.jsonLd).not.toBeNull();
    expect(verified.jsonLd).toContain("Splashh Labs Ltd");
    expect(buildOrganizationSchema(verifiedOptions)).toEqual(
      verified.organizationSchema,
    );
  });

  it("escapes markup in JSON-LD values", () => {
    const jsonLd = toJsonLd({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "A </script> B",
      url: "https://splashh.me",
      address: "1 Example Street",
    });

    expect(jsonLd).not.toContain("</script>");
    expect(jsonLd).toContain("\\u003c/script>");
  });

  it("normalizes bare and trailing-slash paths", () => {
    expect(normalizeMarketingPath("")).toBe("/");
    expect(normalizeMarketingPath("/")).toBe("/");
    expect(normalizeMarketingPath("/pricing/")).toBe("/pricing");
    expect(normalizeMarketingPath("pricing")).toBe("/pricing");
  });
});
