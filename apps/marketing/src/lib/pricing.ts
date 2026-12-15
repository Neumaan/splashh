import { plans } from "@saas/config/plans";
import type { Formatters } from "@saas/i18n";

import {
  marketingFormatters,
  marketingTranslator,
  type MarketingTranslator,
} from "./i18n";

/**
 * Config-driven pricing view-model and validation contract (T05.12, D97,
 * D207-D210, D219, D226).
 *
 * Reads the single paid Pro plan from `@saas/config/plans` (or a caller-
 * supplied `Plan` configuration for tests), formats prices and quotas in
 * `en-US`, and derives interval, tax, and adaptive-currency labels from
 * `src/messages/en.json` without guessing exchange rates or claiming
 * unimplemented payment behavior. M8 publication stays gated on `T13.01` and
 * `O-S5-05` (approved billing FAQ and positioning copy).
 */

const CENTS_PER_UNIT = 100;
const MONTHS_PER_YEAR = 12;
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/u;

export interface PricingPlanConfig {
  readonly id: string;
  readonly name: string;
  readonly currency: string;
  readonly pricing: {
    readonly monthly: {
      readonly amountCents: number;
      readonly interval: string;
    };
    readonly yearly: {
      readonly amountCents: number;
      readonly interval: string;
    };
  };
  readonly trial: boolean;
  readonly taxInclusive: boolean;
  readonly adaptiveCurrencyInclusive: boolean;
  readonly quotas: {
    readonly subscribers: number;
    readonly marketingEmailsPerMonth: number;
    readonly quizzes: number;
    readonly eventTypes: number;
    readonly versionsPerPage: number;
  };
  readonly features: {
    readonly customCss: boolean;
    readonly customEmbeds: boolean;
    readonly uploadedFonts: boolean;
    readonly pages: string;
    readonly teamSeats: number;
  };
}

export interface PricingAction {
  readonly label: string;
  readonly href: string;
}

export interface PricingFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface PricingClosingCta {
  readonly headline: string;
  readonly summary: string;
  readonly cta: PricingAction;
}

export interface PricingPageInput {
  readonly plan?: PricingPlanConfig | undefined;
  readonly eyebrow?: string | undefined;
  readonly headline: string;
  readonly summary: string;
  readonly cta: PricingAction;
  readonly faqs: readonly PricingFaqItem[];
  readonly faqHeading?: string | undefined;
  readonly closingCta?: PricingClosingCta | undefined;
}

export interface PricingIntervalView {
  readonly label: string;
  readonly price: string;
  readonly intervalLabel: string;
  readonly perIntervalLabel: string;
  readonly summary: string;
}

export interface PricingYearlyIntervalView extends PricingIntervalView {
  readonly equivalentPrice: string;
  readonly equivalentLabel: string;
}

export interface PricingViewModel {
  readonly planName: string;
  readonly currency: string;
  readonly trialLabel: string;
  readonly billingOptions: {
    readonly monthly: PricingIntervalView;
    readonly yearly: PricingYearlyIntervalView;
  };
  readonly policyNotes: readonly string[];
  readonly includedItems: readonly string[];
  readonly faqHeading: string;
  readonly faqs: readonly PricingFaqItem[];
  readonly cta: PricingAction;
  readonly closingCta?: PricingClosingCta | undefined;
}

function assertNonEmpty(value: string, fieldName: string): void {
  if (value.trim().length === 0) {
    throw new Error(`Pricing ${fieldName} must not be empty.`);
  }
}

function assertNonNegativeInteger(value: number, fieldName: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`Pricing ${fieldName} must be a non-negative integer.`);
  }
}

function assertAction(action: PricingAction, prefix: string): void {
  assertNonEmpty(action.label, `${prefix}.label`);
  assertNonEmpty(action.href, `${prefix}.href`);
}

function validatePlanConfig(plan: PricingPlanConfig): void {
  assertNonEmpty(plan.name, "plan.name");
  if (!CURRENCY_CODE_PATTERN.test(plan.currency)) {
    throw new Error(
      "Pricing plan.currency must be a 3-letter ISO currency code.",
    );
  }
  assertNonNegativeInteger(
    plan.pricing.monthly.amountCents,
    "plan.pricing.monthly.amountCents",
  );
  assertNonNegativeInteger(
    plan.pricing.yearly.amountCents,
    "plan.pricing.yearly.amountCents",
  );
  assertNonNegativeInteger(plan.quotas.subscribers, "plan.quotas.subscribers");
  assertNonNegativeInteger(
    plan.quotas.marketingEmailsPerMonth,
    "plan.quotas.marketingEmailsPerMonth",
  );
  assertNonNegativeInteger(plan.quotas.quizzes, "plan.quotas.quizzes");
  assertNonNegativeInteger(plan.quotas.eventTypes, "plan.quotas.eventTypes");
  assertNonNegativeInteger(
    plan.quotas.versionsPerPage,
    "plan.quotas.versionsPerPage",
  );
  assertNonEmpty(plan.features.pages, "plan.features.pages");
  assertNonNegativeInteger(plan.features.teamSeats, "plan.features.teamSeats");
}

function validateFaqs(faqs: readonly PricingFaqItem[]): void {
  if (faqs.length === 0) {
    throw new Error("Pricing faqs must contain at least one entry.");
  }
  const seenQuestions = new Set<string>();
  for (const [index, item] of faqs.entries()) {
    assertNonEmpty(item.question, `faqs[${String(index)}].question`);
    assertNonEmpty(item.answer, `faqs[${String(index)}].answer`);
    const normalized = item.question.trim().toLowerCase();
    if (seenQuestions.has(normalized)) {
      throw new Error(
        `Pricing faqs contains duplicate question "${item.question}".`,
      );
    }
    seenQuestions.add(normalized);
  }
}

function validatePricingInput(
  input: PricingPageInput,
  plan: PricingPlanConfig,
): void {
  validatePlanConfig(plan);
  assertNonEmpty(input.headline, "headline");
  assertNonEmpty(input.summary, "summary");
  assertAction(input.cta, "cta");
  validateFaqs(input.faqs);
  if (input.faqHeading !== undefined) {
    assertNonEmpty(input.faqHeading, "faqHeading");
  }
  if (input.closingCta !== undefined) {
    assertNonEmpty(input.closingCta.headline, "closingCta.headline");
    assertNonEmpty(input.closingCta.summary, "closingCta.summary");
    assertAction(input.closingCta.cta, "closingCta.cta");
  }
}

function formatCents(
  amountCents: number,
  currency: string,
  formatters: Formatters,
): string {
  const majorUnits = amountCents / CENTS_PER_UNIT;
  const fractionOptions =
    amountCents % CENTS_PER_UNIT === 0
      ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
      : undefined;
  return formatters.formatCurrency(majorUnits, currency, fractionOptions);
}

function buildIncludedItems(
  plan: PricingPlanConfig,
  translator: MarketingTranslator,
  formatters: Formatters,
): readonly string[] {
  const pagesItem =
    plan.features.pages === "unlimited"
      ? translator.format("pricing.included.unlimitedPages")
      : translator.format("pricing.included.limitedPages", {
          pages: plan.features.pages,
        });

  const items: string[] = [
    pagesItem,
    translator.format("pricing.included.versionsPerPage", {
      count: formatters.formatNumber(plan.quotas.versionsPerPage),
    }),
    translator.format("pricing.included.subscribers", {
      count: formatters.formatNumber(plan.quotas.subscribers),
    }),
    translator.format("pricing.included.marketingEmailsPerMonth", {
      count: formatters.formatNumber(plan.quotas.marketingEmailsPerMonth),
    }),
    translator.format("pricing.included.quizzes", {
      count: formatters.formatNumber(plan.quotas.quizzes),
    }),
    translator.format("pricing.included.eventTypes", {
      count: formatters.formatNumber(plan.quotas.eventTypes),
    }),
    translator.format("pricing.included.analytics"),
    translator.format("pricing.included.teamSeats", {
      count: plan.features.teamSeats,
    }),
  ];

  if (plan.features.customCss) {
    items.push(translator.format("pricing.included.customCss"));
  }
  if (plan.features.customEmbeds) {
    items.push(translator.format("pricing.included.customEmbeds"));
  }
  if (plan.features.uploadedFonts) {
    items.push(translator.format("pricing.included.uploadedFonts"));
  }

  return items;
}

function buildBillingOptions(
  plan: PricingPlanConfig,
  translator: MarketingTranslator,
  formatters: Formatters,
): PricingViewModel["billingOptions"] {
  const monthInterval = translator.format("pricing.intervals.month");
  const yearInterval = translator.format("pricing.intervals.year");
  const monthlyPrice = formatCents(
    plan.pricing.monthly.amountCents,
    plan.currency,
    formatters,
  );
  const yearlyPrice = formatCents(
    plan.pricing.yearly.amountCents,
    plan.currency,
    formatters,
  );
  const yearlyEquivalentCents = Math.round(
    plan.pricing.yearly.amountCents / MONTHS_PER_YEAR,
  );
  const equivalentPrice = formatCents(
    yearlyEquivalentCents,
    plan.currency,
    formatters,
  );

  return {
    monthly: {
      label: translator.format("pricing.monthlyLabel"),
      price: monthlyPrice,
      intervalLabel: monthInterval,
      perIntervalLabel: translator.format("pricing.perInterval", {
        interval: monthInterval,
      }),
      summary: translator.format("pricing.pricePerInterval", {
        price: monthlyPrice,
        interval: monthInterval,
      }),
    },
    yearly: {
      label: translator.format("pricing.yearlyLabel"),
      price: yearlyPrice,
      intervalLabel: yearInterval,
      perIntervalLabel: translator.format("pricing.perInterval", {
        interval: yearInterval,
      }),
      summary: translator.format("pricing.pricePerInterval", {
        price: yearlyPrice,
        interval: yearInterval,
      }),
      equivalentPrice,
      equivalentLabel: translator.format("pricing.yearlyEquivalent", {
        price: equivalentPrice,
        interval: monthInterval,
      }),
    },
  };
}

function buildPolicyNotes(
  plan: PricingPlanConfig,
  translator: MarketingTranslator,
): readonly string[] {
  return [
    translator.format(
      plan.taxInclusive
        ? "pricing.policies.taxInclusive"
        : "pricing.policies.taxExclusive",
    ),
    plan.adaptiveCurrencyInclusive
      ? translator.format("pricing.policies.adaptiveCurrencyInclusive", {
          currency: plan.currency,
        })
      : translator.format("pricing.policies.billingCurrencyOnly", {
          currency: plan.currency,
        }),
  ];
}

/**
 * Projects a validated `PricingViewModel` from `@saas/config/plans` (or a
 * sample config for tests) and the marketing catalog/Intl formatters.
 */
export function buildPricingViewModel(
  input: PricingPageInput,
  translator: MarketingTranslator = marketingTranslator,
  formatters: Formatters = marketingFormatters,
): PricingViewModel {
  const plan: PricingPlanConfig = input.plan ?? plans.pro;
  validatePricingInput(input, plan);

  return {
    planName: plan.name,
    currency: plan.currency,
    trialLabel: translator.format(
      plan.trial
        ? "pricing.policies.trialIncluded"
        : "pricing.policies.noTrial",
    ),
    billingOptions: buildBillingOptions(plan, translator, formatters),
    policyNotes: buildPolicyNotes(plan, translator),
    includedItems: buildIncludedItems(plan, translator, formatters),
    faqHeading: input.faqHeading ?? translator.format("pricing.faqHeading"),
    faqs: input.faqs,
    cta: input.cta,
    closingCta: input.closingCta,
  };
}
