import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { routes } from "@saas/config/routes";
import { assert, integer, property, stringMatching } from "fast-check";
import { describe, expect, it } from "vitest";

import {
  FEATURE_AREA_IDS,
  isFeatureAreaId,
  resolveRelatedFeatures,
  validateFeatureCatalog,
  type FeatureDetailEntry,
} from "../src/lib/features";
import {
  appHref,
  FOOTER_PRODUCT_ITEMS,
  HEADER_NAV_ITEMS,
} from "../src/lib/navigation";

/**
 * Behaviours under test (T05.11, D219, D225, D226):
 *
 * 1. Canonical phase-one feature area vocabulary covers the five T05.11 areas
 *    (pages, newsletter, quizzes, booking, analytics) and rejects invalid or
 *    prototype-key strings.
 * 2. Feature catalog validation enforces non-empty headline/summary/CTA,
 *    benefits, how-it-works steps, explicit positive integer image dimensions
 *    and non-empty alt text when an image is supplied, and unique IDs/hrefs.
 * 3. Related feature validation and resolution reject self-links, duplicates,
 *    and unknown IDs, returning only valid entries present in the catalog.
 */

function buildFeatureEntry(
  overrides: Partial<FeatureDetailEntry> & { id: FeatureDetailEntry["id"] },
): FeatureDetailEntry {
  const { id, ...rest } = overrides;
  const labels: Record<FeatureDetailEntry["id"], string> = {
    pages: "Pages and customization",
    newsletter: "Newsletter",
    quizzes: "Quizzes",
    booking: "Booking",
    analytics: "Analytics",
  };
  const name = labels[id];
  return {
    id,
    name,
    href: `/features/${id}`,
    eyebrow: name,
    headline: `${name} headline`,
    summary: `${name} concise summary for creators.`,
    description: `${name} description under 160 characters.`,
    image: {
      src: `/fixtures/${id}.svg`,
      alt: `${name} preview`,
      width: 800,
      height: 520,
    },
    cta: {
      label: "Get started",
      href: appHref(routes.app.signUp()),
    },
    benefits: [
      {
        title: `${name} benefit`,
        description: `${name} benefit detail.`,
      },
    ],
    howItWorks: [
      {
        title: `${name} step one`,
        description: `${name} step one detail.`,
      },
    ],
    relatedIds: [],
    ...rest,
  };
}

describe("feature area vocabulary", () => {
  it("exposes the five phase-one feature areas in order", () => {
    expect(FEATURE_AREA_IDS).toEqual([
      "pages",
      "newsletter",
      "quizzes",
      "booking",
      "analytics",
    ]);
  });

  it.each(["pages", "newsletter", "quizzes", "booking", "analytics"])(
    "accepts supported feature area %s",
    (area) => {
      expect(isFeatureAreaId(area)).toBe(true);
    },
  );

  it.each([
    "pricing",
    "blog",
    "custom-domains",
    "",
    "constructor",
    "__proto__",
    "toString",
  ])("rejects unsupported feature area %s", (area) => {
    expect(isFeatureAreaId(area)).toBe(false);
  });
});

describe("feature catalog validation", () => {
  it("accepts a complete five-area catalog with cross-linked related features and null visuals", () => {
    const catalog: readonly FeatureDetailEntry[] = [
      buildFeatureEntry({
        id: "pages",
        relatedIds: ["newsletter", "analytics"],
        image: null,
      }),
      buildFeatureEntry({ id: "newsletter", relatedIds: ["pages", "quizzes"] }),
      buildFeatureEntry({ id: "quizzes", relatedIds: ["newsletter"] }),
      buildFeatureEntry({ id: "booking", relatedIds: ["pages"] }),
      buildFeatureEntry({ id: "analytics", relatedIds: ["pages", "booking"] }),
    ];

    expect(() => validateFeatureCatalog(catalog)).not.toThrow();
    expect(
      resolveRelatedFeatures("pages", catalog).map((entry) => entry.id),
    ).toEqual(["newsletter", "analytics"]);
  });

  it("rejects empty catalog, duplicate ids, or duplicate hrefs", () => {
    expect(() => validateFeatureCatalog([])).toThrow(
      /feature catalog must not be empty/iu,
    );

    const duplicateIds = [
      buildFeatureEntry({ id: "pages" }),
      buildFeatureEntry({ id: "pages", href: "/features/pages-2" }),
    ];
    expect(() => validateFeatureCatalog(duplicateIds)).toThrow(
      /duplicate feature id/iu,
    );

    const duplicateHrefs = [
      buildFeatureEntry({ id: "pages", href: "/features/shared" }),
      buildFeatureEntry({ id: "newsletter", href: "/features/shared" }),
    ];
    expect(() => validateFeatureCatalog(duplicateHrefs)).toThrow(
      /duplicate feature href/iu,
    );
  });

  it("rejects empty required copy or CTA fields", () => {
    const blankHeadline = [buildFeatureEntry({ id: "pages", headline: "   " })];
    expect(() => validateFeatureCatalog(blankHeadline)).toThrow(/headline/iu);

    const blankCta = [
      buildFeatureEntry({
        id: "pages",
        cta: { label: "", href: "https://app.splashh.me/sign-up" },
      }),
    ];
    expect(() => validateFeatureCatalog(blankCta)).toThrow(/cta\.label/iu);
  });

  it("rejects missing benefits or how-it-works steps", () => {
    const noBenefits = [buildFeatureEntry({ id: "pages", benefits: [] })];
    expect(() => validateFeatureCatalog(noBenefits)).toThrow(/benefits/iu);

    const noSteps = [buildFeatureEntry({ id: "pages", howItWorks: [] })];
    expect(() => validateFeatureCatalog(noSteps)).toThrow(/howItWorks/iu);
  });

  it("rejects unsized images or images missing alt text", () => {
    const zeroWidth = [
      buildFeatureEntry({
        id: "pages",
        image: { src: "/a.svg", alt: "Preview", width: 0, height: 400 },
      }),
    ];
    expect(() => validateFeatureCatalog(zeroWidth)).toThrow(/width/iu);

    const fractionalHeight = [
      buildFeatureEntry({
        id: "pages",
        image: { src: "/a.svg", alt: "Preview", width: 400, height: 120.5 },
      }),
    ];
    expect(() => validateFeatureCatalog(fractionalHeight)).toThrow(/height/iu);

    const missingAlt = [
      buildFeatureEntry({
        id: "pages",
        image: { src: "/a.svg", alt: "  ", width: 400, height: 300 },
      }),
    ];
    expect(() => validateFeatureCatalog(missingAlt)).toThrow(/alt/iu);
  });

  it("rejects self-referencing, duplicate, or unknown related feature ids", () => {
    const selfLink = [
      buildFeatureEntry({ id: "pages", relatedIds: ["pages"] }),
    ];
    expect(() => validateFeatureCatalog(selfLink)).toThrow(
      /cannot reference itself/iu,
    );

    const duplicateRelated = [
      buildFeatureEntry({
        id: "pages",
        relatedIds: ["newsletter", "newsletter"],
      }),
      buildFeatureEntry({ id: "newsletter" }),
    ];
    expect(() => validateFeatureCatalog(duplicateRelated)).toThrow(
      /duplicate related/iu,
    );

    const unknownRelated = [
      buildFeatureEntry({ id: "pages", relatedIds: ["booking"] }),
    ];
    expect(() => validateFeatureCatalog(unknownRelated)).toThrow(
      /unknown related feature/iu,
    );
  });
});

describe("feature catalog invariants (fast-check)", () => {
  it("rejects every blank headline", () => {
    assert(
      property(stringMatching(/^\s*$/u), (blank) => {
        const catalog = [buildFeatureEntry({ id: "pages", headline: blank })];
        expect(() => validateFeatureCatalog(catalog)).toThrow(/headline/iu);
      }),
    );
  });

  it("rejects every zero or negative image dimension", () => {
    assert(
      property(integer({ max: 0 }), (dimension) => {
        const catalog = [
          buildFeatureEntry({
            id: "pages",
            image: {
              src: "/a.svg",
              alt: "Preview",
              width: dimension,
              height: 300,
            },
          }),
        ];
        expect(() => validateFeatureCatalog(catalog)).toThrow(/width/iu);
      }),
    );
  });
});

describe("T05.11 publication gate", () => {
  it("keeps production /features routes and nav links absent until T16.01 and O-S5-02 resolve", () => {
    const productionFeaturesPage = fileURLToPath(
      new URL("../src/pages/features.astro", import.meta.url),
    );
    const productionFeaturesDir = fileURLToPath(
      new URL("../src/pages/features", import.meta.url),
    );

    expect(existsSync(productionFeaturesPage)).toBe(false);
    expect(existsSync(productionFeaturesDir)).toBe(false);
    expect(Object.keys(routes.marketing)).toEqual([
      "home",
      "profilePattern",
      "profile",
      "report",
    ]);
    expect(
      [...HEADER_NAV_ITEMS, ...FOOTER_PRODUCT_ITEMS].some((item) =>
        item.href.includes("features"),
      ),
    ).toBe(false);
  });
});
