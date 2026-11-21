import type { Limits } from "./lib/types";

/**
 * Every numeric abuse/operations limit the tickets name (D86, D87, D113,
 * D114, D116, D119, D123, D140, D160-D162). Quotas are plan entitlements and
 * live in plans.ts; these are throttles and operational ceilings. Reminder
 * timing lives in defaults.ts (D77).
 */
export const limits = {
  rate: {
    // Better Auth owns /api/auth/*; both strict and burst values are config.
    auth: {
      signUp: { ip: 5, email: 3, window: "hour" },
      signIn: { ip: 10, email: 5, window: "15-minutes" },
      reset: { ip: 10, email: 3, window: "hour" },
    },
    newsletter: { perEmailPerCreator: 3, perIpBurst: 60, window: "hour" },
    contact: {
      perIpPerCreator: 5,
      perIpBurst: 30,
      perMinute: 1,
      window: "hour",
    },
    booking: { perEmail: 3, perIpBurst: 60, window: "hour" },
    quiz: { perIpPerQuiz: 30, perIpBurst: 120, window: "hour" },
    checkout: { perUser: 5, perUserBurst: 20, window: "hour" },
    redirect: { perMinutePerIp: 120, store: "memory" },
  },
  budget: {
    upstash: {
      rateLimitChecks: 250000,
      authLimiter: 75000,
      draftSync: 75000,
      clickBuffer: 50000,
      headroom: 50000,
    },
    alerts: { warnAtPercent: 70, criticalAtPercent: 90 },
    inngest: {
      executionsPerMonth: 50000,
      revisitAtExecutionsPerMonth: 25000,
      alerts: { warnAtPercent: 70, criticalAtPercent: 90 },
    },
  },
  analytics: {
    clickBuffer: { flushToUpstashSeconds: 60, flushToPostgresHours: 6 },
  },
  ops: {
    retention: {
      webhookEventsDays: 30,
      auditLogDays: 730,
      renderLogsDays: 7,
      sentryLookbackDays: 30,
      settingsDays: null,
      eventsDays: null,
      billingRecordsDays: null,
    },
    alerts: { warnAtPercent: 70, criticalAtPercent: 90 },
  },
  uploads: { imagesMib: 5, otherMib: 10, avatarsMib: 2 },
  blocksPerPage: 100,
  text: { pageTitle: 60, linkTitle: 80, bio: 160, buttonLabel: 40 },
  newAccount: { marketingEmailsPerDay: 50, firstDays: 7 },
  pause: { bounceRatePercent: 10, minSends: 100, window: "utc-calendar-month" },
  deletionGraceDays: 14,
  exportHours: 1,
} as const satisfies Limits;
