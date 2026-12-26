import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { plans, type Plan } from "@saas/config/plans";
import { routes } from "@saas/config/routes";
import { assert, integer, property } from "fast-check";
import { describe, expect, it } from "vitest";

import {
  appHref,
  FOOTER_PRODUCT_ITEMS,
  HEADER_NAV_ITEMS,
} from "../src/lib/navigation";
import {
  buildPricingViewModel,
  type PricingFaqItem,
  type PricingPageInput,
} from "../src/lib/pricing";

/**
 * Behaviours under test (T05.12, D97, D207-D210, D219, D225, D226):
 *
 * 1. Default pricing projection reads `plans.pro` from `@saas/config/plans`,
 *    formats monthly/yearly prices and monthly-equivalent in `en-US` currency,
 *    formats configured quotas with `en-US` grouping and ICU plurals, and
 *    emits message-layer tax, adaptive-currency, and no-trial labels without
 *    guessing exchange rates or inventing a comparison table/free tier.
 * 2. Supplying an alternate sample `Plan` config updates name, currency,
 *    prices (including fractional cents), limits, tax/FX policy labels, and
 *    toggled feature flags with zero code changes.
 * 3. Validation rejects empty headline/summary/CTA, empty or malformed FAQ
 *    entries, duplicate FAQ questions, blank closing CTA fields, and invalid
 *    plan amounts, currency codes, or negative/non-integer quotas.
 * 4. M8 publication gate keeps `src/pages/pricing.astro`, `routes.marketing.pricing`,
 *    and navigation links absent until `T13.01` and `O-S5-05` resolve.
 */

const SAMPLE_FAQS: readonly PricingFaqItem[] = [
  {
    question: "How does cancellation work?",
    answer: "Cancellation details arrive with approved billing copy.",
  },
  {
    question: "How are taxes handled?",
    answer: "Tax handling details arrive with approved billing copy.",
  },
];

const SIGN_UP_HREF = appHref(routes.app.signUp());

function buildPricingInput(
  overrides: Partial<PricingPageInput> = {},
): PricingPageInput {
  return {
    eyebrow: "Simple pricing",
    headline: "One Pro plan for every creator workflow",
    summary: "Pages, newsletter, quizzes, booking, and analytics in one plan.",
    cta: {
      label: "Get started",
      href: SIGN_UP_HREF,
    },
    faqs: SAMPLE_FAQS,
    ...overrides,
  };
}

interface PlanOverrides {
  readonly name?: string;
  readonly currency?: string;
  readonly trial?: boolean;
  readonly taxInclusive?: boolean;
  readonly adaptiveCurrencyInclusive?: boolean;
  readonly pricing?: {
    readonly monthly?: Partial<Plan["pricing"]["monthly"]>;
    readonly yearly?: Partial<Plan["pricing"]["yearly"]>;
  };
  readonly quotas?: Partial<Plan["quotas"]>;
  readonly features?: Partial<Plan["features"]>;
}

function buildCustomPlan(overrides: PlanOverrides = {}): Plan {
  return {
    ...plans.pro,
    ...overrides,
    pricing: {
      monthly: {
        ...plans.pro.pricing.monthly,
        ...overrides.pricing?.monthly,
      },
      yearly: {
        ...plans.pro.pricing.yearly,
        ...overrides.pricing?.yearly,
      },
    },
    quotas: {
      ...plans.pro.quotas,
      ...overrides.quotas,
    },
    features: {
      ...plans.pro.features,
      ...overrides.features,
    },
  };
}

describe("config-driven pricing view model", () => {
  it("projects D97 plans.pro values, en-US limits, and inclusive tax/FX labels by default", () => {
    const viewModel = buildPricingViewModel(buildPricingInput());

    expect(viewModel.planName).toBe("Pro");
    expect(viewModel.currency).toBe("USD");
    expect(viewModel.trialLabel).toBe("One paid plan — no free plan or trial");

    expect(viewModel.billingOptions.monthly).toStrictEqual({
      label: "Monthly",
      price: "$5",
      intervalLabel: "month",
      perIntervalLabel: "per month",
      summary: "$5 / month",
    });
    expect(viewModel.billingOptions.yearly).toStrictEqual({
      label: "Yearly",
      price: "$48",
      intervalLabel: "year",
      perIntervalLabel: "per year",
      summary: "$48 / year",
      equivalentPrice: "$4",
      equivalentLabel: "$4 / month equivalent",
    });

    expect(viewModel.policyNotes).toStrictEqual([
      "Taxes included in listed prices",
      "Base currency USD; local currency shown at checkout with no added conversion fee",
    ]);

    expect(viewModel.includedItems).toStrictEqual([
      "Unlimited creator pages",
      "Up to 50 saved versions per page",
      "Up to 5,000 newsletter subscribers",
      "20,000 marketing emails per month",
      "Up to 20 quizzes",
      "Up to 10 booking event types",
      "Page, link, and funnel analytics",
      "1 creator seat",
      "Custom CSS styling",
      "Custom embeds",
      "Uploaded custom fonts",
    ]);

    expect(viewModel.faqHeading).toBe("Billing FAQ");
    expect(viewModel.faqs).toStrictEqual(SAMPLE_FAQS);
    expect(viewModel.cta).toStrictEqual({
      label: "Get started",
      href: SIGN_UP_HREF,
    });
  });

  it("renders alternate plan config values, fractional cents, and toggled flags without code changes", () => {
    const samplePlan = buildCustomPlan({
      name: "Studio",
      currency: "EUR",
      trial: true,
      taxInclusive: false,
      adaptiveCurrencyInclusive: false,
      pricing: {
        monthly: { amountCents: 999, interval: "month" },
        yearly: { amountCents: 7200, interval: "year" },
      },
      quotas: {
        subscribers: 12500,
        marketingEmailsPerMonth: 50000,
        quizzes: 35,
        eventTypes: 15,
        versionsPerPage: 100,
      },
      features: {
        customCss: false,
        customEmbeds: true,
        uploadedFonts: false,
        pages: "unlimited",
        teamSeats: 3,
      },
    });

    const viewModel = buildPricingViewModel(
      buildPricingInput({
        plan: samplePlan,
        faqHeading: "Questions about Studio billing",
        closingCta: {
          headline: "Ready for Studio",
          summary: "Create your account to get started.",
          cta: {
            label: "Create account",
            href: SIGN_UP_HREF,
          },
        },
      }),
    );

    expect(viewModel.planName).toBe("Studio");
    expect(viewModel.currency).toBe("EUR");
    expect(viewModel.trialLabel).toBe("Includes a trial period");
    expect(viewModel.billingOptions.monthly).toStrictEqual({
      label: "Monthly",
      price: "€9.99",
      intervalLabel: "month",
      perIntervalLabel: "per month",
      summary: "€9.99 / month",
    });
    expect(viewModel.billingOptions.yearly).toStrictEqual({
      label: "Yearly",
      price: "€72",
      intervalLabel: "year",
      perIntervalLabel: "per year",
      summary: "€72 / year",
      equivalentPrice: "€6",
      equivalentLabel: "€6 / month equivalent",
    });
    expect(viewModel.policyNotes).toStrictEqual([
      "Applicable taxes calculated at checkout",
      "Billed in EUR at checkout",
    ]);
    expect(viewModel.includedItems).toStrictEqual([
      "Unlimited creator pages",
      "Up to 100 saved versions per page",
      "Up to 12,500 newsletter subscribers",
      "50,000 marketing emails per month",
      "Up to 35 quizzes",
      "Up to 15 booking event types",
      "Page, link, and funnel analytics",
      "3 creator seats",
      "Custom embeds",
    ]);
    expect(viewModel.faqHeading).toBe("Questions about Studio billing");
    expect(viewModel.closingCta).toStrictEqual({
      headline: "Ready for Studio",
      summary: "Create your account to get started.",
      cta: {
        label: "Create account",
        href: SIGN_UP_HREF,
      },
    });
  });

  it("handles zero-based monthly pricing cleanly and rounds non-divisible yearly equivalents", () => {
    const samplePlan = buildCustomPlan({
      pricing: {
        monthly: { amountCents: 0, interval: "month" },
        yearly: { amountCents: 5000, interval: "year" },
      },
      features: {
        customCss: true,
        customEmbeds: true,
        uploadedFonts: true,
        teamSeats: 1,
      },
    });

    const viewModel = buildPricingViewModel(
      buildPricingInput({ plan: samplePlan }),
    );
    expect(viewModel.billingOptions.monthly.price).toBe("$0");
    // 5000 / 12 = 416.67 cents -> rounded 417 cents -> $4.17
    expect(viewModel.billingOptions.yearly.equivalentPrice).toBe("$4.17");
    expect(viewModel.includedItems[0]).toBe("Unlimited creator pages");
  });

  it("pluralizes quota limits with ICU in en-US", () => {
    const samplePlan = buildCustomPlan({
      quotas: {
        subscribers: 1,
        marketingEmailsPerMonth: 1,
        quizzes: 1,
        eventTypes: 1,
        versionsPerPage: 1,
      },
      features: { teamSeats: 1 },
    });

    const viewModel = buildPricingViewModel(
      buildPricingInput({ plan: samplePlan }),
    );

    expect(viewModel.includedItems).toStrictEqual([
      "Unlimited creator pages",
      "Up to 1 saved version per page",
      "Up to 1 newsletter subscriber",
      "1 marketing email per month",
      "Up to 1 quiz",
      "Up to 1 booking event type",
      "Page, link, and funnel analytics",
      "1 creator seat",
      "Custom CSS styling",
      "Custom embeds",
      "Uploaded custom fonts",
    ]);
  });
});

describe("pricing input and config validation", () => {
  it("rejects empty headline, summary, or CTA fields", () => {
    expect(() =>
      buildPricingViewModel(buildPricingInput({ headline: "   " })),
    ).toThrow(/headline/iu);
    expect(() =>
      buildPricingViewModel(buildPricingInput({ summary: "" })),
    ).toThrow(/summary/iu);
    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          cta: { label: " ", href: SIGN_UP_HREF },
        }),
      ),
    ).toThrow(/cta\.label/iu);
    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          cta: { label: "Get started", href: "" },
        }),
      ),
    ).toThrow(/cta\.href/iu);
  });

  it("rejects empty FAQ lists, blank FAQ entries, and duplicate FAQ questions", () => {
    expect(() =>
      buildPricingViewModel(buildPricingInput({ faqs: [] })),
    ).toThrow(/faqs/iu);

    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          faqs: [{ question: "  ", answer: "Answer" }],
        }),
      ),
    ).toThrow(/question/iu);

    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          faqs: [{ question: "Question?", answer: "" }],
        }),
      ),
    ).toThrow(/answer/iu);

    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          faqs: [
            { question: "Can I cancel anytime?", answer: "First answer." },
            { question: "can i cancel anytime?", answer: "Second answer." },
          ],
        }),
      ),
    ).toThrow(/duplicate/iu);
  });

  it("rejects invalid closing CTA fields when provided", () => {
    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          closingCta: {
            headline: "",
            summary: "Summary",
            cta: { label: "Start", href: SIGN_UP_HREF },
          },
        }),
      ),
    ).toThrow(/closingCta\.headline/iu);
  });

  it("rejects invalid plan currency, negative or fractional cents, and negative quotas", () => {
    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          plan: buildCustomPlan({ currency: "US" }),
        }),
      ),
    ).toThrow(/currency/iu);

    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          plan: buildCustomPlan({
            pricing: {
              monthly: { amountCents: -100, interval: "month" },
              yearly: { amountCents: 4800, interval: "year" },
            },
          }),
        }),
      ),
    ).toThrow(/amountCents/iu);

    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          plan: buildCustomPlan({
            pricing: {
              monthly: { amountCents: 500, interval: "month" },
              yearly: { amountCents: 48.5, interval: "year" },
            },
          }),
        }),
      ),
    ).toThrow(/amountCents/iu);

    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          plan: buildCustomPlan({
            quotas: {
              ...plans.pro.quotas,
              subscribers: -1,
            },
          }),
        }),
      ),
    ).toThrow(/subscribers/iu);
  });

  it("rejects a configured billing interval without a message-layer label", () => {
    expect(() =>
      buildPricingViewModel(
        buildPricingInput({
          plan: buildCustomPlan({
            pricing: { monthly: { interval: "week" } },
          }),
        }),
      ),
    ).toThrow(/interval/iu);
  });
});

describe("pricing invariants (fast-check)", () => {
  it("rejects every negative monthly amount", () => {
    assert(
      property(integer({ max: -1 }), (amountCents) => {
        expect(() =>
          buildPricingViewModel(
            buildPricingInput({
              plan: buildCustomPlan({ pricing: { monthly: { amountCents } } }),
            }),
          ),
        ).toThrow(/amountCents/iu);
      }),
    );
  });

  it("rejects every fractional yearly amount", () => {
    assert(
      property(integer(), (wholeCents) => {
        const amountCents = wholeCents + 0.5;
        expect(() =>
          buildPricingViewModel(
            buildPricingInput({
              plan: buildCustomPlan({ pricing: { yearly: { amountCents } } }),
            }),
          ),
        ).toThrow(/amountCents/iu);
      }),
    );
  });
});

describe("T05.12 publication gate", () => {
  it("keeps production /pricing routes and nav links absent until T13.01 and O-S5-05 resolve", () => {
    const productionPricingPage = fileURLToPath(
      new URL("../src/pages/pricing.astro", import.meta.url),
    );
    const productionPricingDir = fileURLToPath(
      new URL("../src/pages/pricing", import.meta.url),
    );

    expect(existsSync(productionPricingPage)).toBe(false);
    expect(existsSync(productionPricingDir)).toBe(false);
    expect(Object.keys(routes.marketing)).toEqual([
      "home",
      "profilePattern",
      "profile",
      "report",
    ]);
    expect(
      [...HEADER_NAV_ITEMS, ...FOOTER_PRODUCT_ITEMS].some((item) =>
        item.href.includes("pricing"),
      ),
    ).toBe(false);
  });
});
