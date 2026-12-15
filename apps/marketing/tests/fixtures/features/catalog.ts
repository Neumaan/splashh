import { routes } from "@saas/config/routes";

import {
  FEATURE_AREA_IDS,
  validateFeatureCatalog,
  type FeatureAreaId,
  type FeatureDetailEntry,
} from "../../../src/lib/features";
import { appHref } from "../../../src/lib/navigation";
import messages from "./messages.json";

export const FIXTURE_OVERVIEW_HREF = "/features/";
const FIXTURE_IMAGE_WIDTH = 800;
const FIXTURE_IMAGE_HEIGHT = 520;

const RELATED_MAP: Readonly<Record<FeatureAreaId, readonly FeatureAreaId[]>> = {
  pages: ["newsletter", "analytics"],
  newsletter: ["pages", "quizzes"],
  quizzes: ["newsletter", "booking"],
  booking: ["pages", "analytics"],
  analytics: ["pages", "booking"],
};

export const FIXTURE_FEATURES: readonly FeatureDetailEntry[] =
  FEATURE_AREA_IDS.map((id) => {
    const copy = messages.areas[id];
    return {
      id,
      name: copy.name,
      href: `/features/${id}/`,
      eyebrow: copy.eyebrow,
      headline: copy.headline,
      summary: copy.summary,
      description: copy.description,
      image: {
        src: "/fixture-preview.svg",
        alt: copy.imageAlt,
        width: FIXTURE_IMAGE_WIDTH,
        height: FIXTURE_IMAGE_HEIGHT,
      },
      cta: {
        label: messages.overview.ctaLabel,
        href: appHref(routes.app.signUp()),
      },
      secondaryCta: {
        label: messages.overview.secondaryCtaLabel,
        href: routes.marketing.home(),
      },
      benefits: [
        {
          title: copy.benefitTitle,
          description: copy.benefitDescription,
        },
      ],
      howItWorks: [
        {
          title: copy.stepOneTitle,
          description: copy.stepOneDescription,
        },
        {
          title: copy.stepTwoTitle,
          description: copy.stepTwoDescription,
        },
        {
          title: copy.stepThreeTitle,
          description: copy.stepThreeDescription,
        },
      ],
      relatedIds: RELATED_MAP[id],
    };
  });

validateFeatureCatalog(FIXTURE_FEATURES);

const BASE_FIXTURE_ENTRY = FIXTURE_FEATURES[0];
if (BASE_FIXTURE_ENTRY === undefined) {
  throw new Error("Expected at least one fixture feature entry.");
}

export const FIXTURE_MINIMAL_ENTRY: FeatureDetailEntry = {
  ...BASE_FIXTURE_ENTRY,
  name: messages.minimal.title,
  headline: messages.minimal.headline,
  summary: messages.minimal.summary,
  description: messages.minimal.description,
  image: null,
  relatedIds: [],
};
