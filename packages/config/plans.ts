import type { Plan, PlanEntitlements, PlanId } from "./lib/types";

export type { Plan, PlanId } from "./lib/types";

/**
 * The one paid plan (D75, D76, D97, D98, D109, D115). Prices and interval
 * values live here; the translated price, interval and tax/FX labels belong to
 * the message layer (Spec 5). Two Dodo product ids come from validated env.
 */
export const plans = {
  pro: {
    id: "pro",
    name: "Pro",
    currency: "USD",
    pricing: {
      monthly: {
        amountCents: 500,
        interval: "month",
        dodoProductIdEnv: "DODO_PRODUCT_ID_PRO_MONTHLY",
      },
      yearly: {
        amountCents: 4800,
        interval: "year",
        dodoProductIdEnv: "DODO_PRODUCT_ID_PRO_YEARLY",
      },
    },
    trial: false,
    taxInclusive: true,
    adaptiveCurrencyInclusive: true,
    quotas: {
      subscribers: 5000,
      marketingEmailsPerMonth: 20000,
      quizzes: 20,
      eventTypes: 10,
      versionsPerPage: 50,
    },
    features: {
      customCss: true,
      customEmbeds: true,
      uploadedFonts: true,
      pages: "unlimited",
      teamSeats: 1,
    },
    quotaPolicy: {
      warnAtPercent: 80,
      hardBlockAtPercent: 100,
      resetsAt: "utc-calendar-month",
      countsSubscribers: "active-and-pending",
      countsEmail: "marketing-only",
      quizzesPer: "creator",
      eventTypesPer: "creator",
      versionsPer: "page",
    },
  },
} as const satisfies Record<PlanId, Plan>;

const ENTITLEMENTS = new Map<string, PlanEntitlements>(
  Object.values(plans).map((plan) => [
    plan.id,
    {
      quotas: plan.quotas,
      features: plan.features,
      quotaPolicy: plan.quotaPolicy,
    },
  ]),
);

/**
 * Pure lookup for the shape an enforcement spec will consume. An unknown id is
 * a normal `undefined`, not a thrown error: config knows the closed union but
 * must not assume every value arriving from a row is current.
 */
export function entitlementsFor(planId: string): PlanEntitlements | undefined {
  return ENTITLEMENTS.get(planId);
}
