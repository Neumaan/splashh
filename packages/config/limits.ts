import type { Limits } from "./lib/types";

// Spec 7 / T07.06: the approved visitor report categories and retention policy.
export const abuseReportOutcomes = [
  "no_action",
  "link_disabled",
  "page_suspended",
] as const;

export const abuseReportCategories = [
  "phishing-malware",
  "scam-spam",
  "impersonation",
  "harassment",
  "prohibited-content",
  "other",
] as const;

const MEDIA_WIDTH_320 = 320;
const MEDIA_WIDTH_640 = 640;
const MEDIA_WIDTH_960 = 960;
const MEDIA_WIDTH_1440 = 1440;
const MEDIA_WIDTH_1920 = 1920;
const MEDIA_WIDTH_96 = 96;
const MEDIA_WIDTH_192 = 192;
const MEDIA_WIDTH_384 = 384;
const MEDIA_IMAGE_VARIANT_WIDTHS = [
  MEDIA_WIDTH_320,
  MEDIA_WIDTH_640,
  MEDIA_WIDTH_960,
  MEDIA_WIDTH_1440,
  MEDIA_WIDTH_1920,
] as const;
const MEDIA_THUMBNAIL_VARIANT_WIDTHS = [
  MEDIA_WIDTH_96,
  MEDIA_WIDTH_192,
  MEDIA_WIDTH_384,
] as const;

/**
 * Every numeric abuse/operations limit the tickets name (D86, D87, D113,
 * D114, D116, D119, D123, D140, D160-D162). Quotas are plan entitlements and
 * live in plans.ts; these are throttles and operational ceilings. Reminder
 * timing lives in defaults.ts (D77).
 */
export const limits = {
  // T07.06 visitor reports and moderation. Five attempts per trusted IP per
  // rolling hour; 90-day receipt retention / 30-day resolution retention;
  // follow-ups append for 24 hours after the first submission.
  abuseReports: {
    categories: abuseReportCategories,
    outcomes: abuseReportOutcomes,
    detailsMaxChars: 2000,
    submissionTokenMaxChars: 256,
    targetIdMaxChars: 128,
    followUpRefMaxChars: 256,
    rate: { perIp: 5, window: "rolling-hour", windowSeconds: 3600 },
    followUpWindowHours: 24,
    retentionReceiptDays: 90,
    retentionResolutionDays: 30,
    upcomingExpiryHours: 72,
    reasonMaxChars: 1000,
    reportedDestinationMaxChars: 2048,
    turnstileTokenMaxChars: 4096,
    timingTokenMaxChars: 2048,
    honeypotMaxChars: 256,
    honeypotField: "website",
    operatorListLimit: 100,
    accountErasureReason: "creator-account-erasure",
  },
  rate: {
    // D87: fail-open limiter warnings emit at most once per minute.
    warnWindowSeconds: 60,
    // Auth throttling values are config-owned (Clerk hosts /sign-in and /sign-up).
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
    redirect: {
      perMinutePerIp: 120,
      windowSeconds: 60,
      store: "memory",
    },
    slugCheck: { perMinutePerUser: 30 },
  },
  auth: {
    passwordMinLength: 15,
    passwordMaxLength: 128,
    resetTokenTtlMinutes: 60,
    sessionDays: 30,
    sessionRefreshHours: 24,
    cookieCacheMinutes: 5,
    recentAuthMinutes: 10,
    reauthOtpTtlMinutes: 10,
    reauthOtpMaxAttempts: 5,
    reauthOtpDigits: 6,
    totpDigits: 6,
    totpPeriodSeconds: 30,
    backupCodesCount: 10,
    backupCodeLength: 10,
    signInWindowMinutes: 15,
    slugCooldownDays: 30,
    exportThrottleHours: 24,
    exportDownloadLinkHours: 24,
    sessionIdMaxChars: 128,
    nameMaxChars: 100,
    emailMaxChars: 254,
    termsVersionMaxChars: 32,
    otpMinLength: 6,
    otpMaxLength: 24,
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
    clickBuffer: {
      // D113: instance memory â†’ Upstash every 60 seconds â†’ Postgres every 6
      // hours. The cron matches the hour window; both values are config.
      flushToUpstashSeconds: 60,
      flushToPostgresHours: 6,
      flushCron: "0 */6 * * *",
    },
  },
  // T07.03 confirmed design (2026-12-21): eight-character codes, short lookup
  // cache, bounded collision retries, six-hour safety rechecks and 24-hour
  // allow-verdict expiry.
  shortLinks: {
    codeLength: 8,
    lookupCacheTtlSeconds: 300,
    maxAllocationAttempts: 5,
    safetyRecheckHours: 6,
    safetyAllowVerdictHours: 24,
    signalMaxChars: 256,
  },
  // T07.05 confirmed design (2026-12-21): 6-hour destination recheck, 24-hour
  // allow lifespan, hourly supplemental feed refresh, 24-hour supplemental
  // degradation window, primary list freshness ceilings, and appeal bounds.
  safety: {
    recheckCron: "0 */6 * * *",
    recheckHours: 6,
    allowVerdictHours: 24,
    recheckBatchSize: 100,
    supplementalRefreshCron: "0 * * * *",
    supplementalDegradedAfterHours: 24,
    primaryFreshnessFallbackMinutes: 30,
    primaryFreshnessCeilingHours: 24,
    appealNoteMaxChars: 1000,
    appealDecisionReasonMaxChars: 500,
    reasonCodeMaxChars: 64,
    supplementalFeedMaxBytes: 5_242_880,
    supplementalVersionMaxChars: 128,
    hashMaxHostSuffixes: 5,
    hashMaxPathComponents: 4,
    liveCheckDebounceMs: 600,
    appealsBatchSize: 20,
  },
  db: {
    // Neon Free: five connections fit the pooler and the CU budget (D128).
    poolMax: 5,
    connectTimeoutMs: 10_000,
    idleTimeoutMs: 10_000,
    queryTimeoutMs: 15_000,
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
    jobs: { maintenanceCron: "0 5 * * *", retries: 3 },
    neon: { computeHoursPerMonth: 100 },
    errorMaxChars: 2000,
  },
  webhooks: {
    replayWindowSeconds: 300,
    bodyLimitBytes: 262_144,
    providerEventIdMaxLength: 255,
    eventTypeMaxLength: 120,
    // D149: a row still `received`/`processing` after this is alerted once.
    stuckAfterHours: 24,
  },
  // D133 and D153: transport security durations live here, not in a route.
  security: { hstsMaxAgeSeconds: 31_536_000, preflightMaxAgeSeconds: 600 },
  // D134/Spec 7: edge metadata cache stays bounded by the verified permission,
  // browser responses revalidate, and public HTML can only be served for five
  // minutes after its last successful public-status verification (accounting
  // for inherited Age).
  cache: {
    edgeTtlSeconds: 86_400,
    browserTtlSeconds: 0,
    purgeTimeoutMs: 8000,
    verifiedPublicCeilingSeconds: 300,
    // D18a/Spec 3: the deploy id is the short commit SHA shared by the
    // marketing build and the API purge URL.
    deployIdLength: 7,
    deployIdFallback: "unknown",
    // Spec 7 / D134/T07.01/T07.07: source and campaign parameters stay out of
    // the cache key (`src=qr` included) while the visitor URL keeps them for
    // arrival attribution.
    normalizedQueryParameters: ["src", "fbclid", "igsh"],
    normalizedQueryPrefixes: ["utm_"],
  },
  // D223/Spec 7: complete first-party beacon script (wrappers included) fits
  // 1 KiB gzip; an eligible public document sends at most one analytics request.
  publicBeacon: {
    maxScriptGzipBytes: 1024,
    maxRequestsPerVisit: 1,
    maxSourceChars: 2048,
  },
  // T07.07 confirmed design: bounded URL payload and cached QR render output.
  qr: {
    maxPayloadBytes: 2048,
    maxOutputBytes: 524_288,
    filenameMaxChars: 128,
    cacheEntries: 128,
    cacheTtlSeconds: 3600,
  },
  // Spec 7 confirmed publication policy (T07.02/T07.05/T07.11): automatic
  // attempts have a 60-second budget, published HTML permission is five
  // minutes, and destination evidence is rechecked every six hours with a
  // 24-hour allow lifespan.
  publish: {
    automaticBudgetSeconds: 60,
    publicHtmlPermissionSeconds: 300,
    destinationRecheckHours: 6,
    destinationEvidenceHours: 24,
  },
  // Spec 7 confirmed optional metadata previews policy (T07.04): one-hour
  // metadata and robots permission caches, manual refresh limited per
  // creator/destination minute and per creator hour, automatic work limited
  // per creator hour, and shared guarded-fetch bounds.
  linkPreview: {
    metadataCacheSeconds: 3_600,
    robotsPermissionSeconds: 3_600,
    manualPerMinutePerDestination: 1,
    manualPerHourPerCreator: 30,
    automaticPerHourPerCreator: 60,
    timeoutMs: 8_000,
    maxBytesMib: 2,
    maxRedirects: 3,
  },
  uploads: { imagesMib: 5, otherMib: 10, avatarsMib: 2 },
  // T08.03/CUS-03: static-WOFF2 font uploads and isolated processing bounds.
  fonts: {
    uploadMib: 2,
    decodedMib: 10,
    processingTimeoutMs: 10_000,
    processingMemoryMib: 256,
    uploadContentType: "font/woff2",
  },
  blocksPerPage: 100,
  // D237: at most this many visible pinned blocks lead the render.
  pinnedBlocks: 3,
  text: { pageTitle: 60, linkTitle: 80, bio: 160, buttonLabel: 40 },
  // D234: Pages list batch size and the owner-scoped search input cap.
  pages: {
    batchSize: 20,
    searchMaxChars: 100,
    slugInputMaxChars: 64,
    etagMaxChars: 512,
  },
  // Client HTTP transport defaults shared across apps.
  http: {
    requestTimeoutMs: 10_000,
  },
  // D237: page-builder schedule input and creator-zone bounds.
  schedule: { timeZoneMaxChars: 100, inputMaxChars: 64 },
  // D228/D234/D238/D239: image media pipeline, storage quota and library bounds.
  media: {
    maxPixels: 40_000_000,
    maxDimension: 8_192,
    variantWidths: {
      image: MEDIA_IMAGE_VARIANT_WIDTHS,
      avatar: MEDIA_THUMBNAIL_VARIANT_WIDTHS,
    },
    thumbnailWidths: MEDIA_THUMBNAIL_VARIANT_WIDTHS,
    previewWidth: MEDIA_WIDTH_640,
    allowedFormats: ["jpeg", "png", "webp", "avif"],
    cropRatios: ["original", "1:1", "4:5", "16:9"],
    storageBudgetMib: 500,
    assetCeiling: 1_000,
    listBatchSize: 24,
    searchMaxChars: 100,
    unconfirmedCleanupHours: 24,
    uploadAccessTtlSeconds: 300,
    previewAccessTtlSeconds: 300,
    webpQuality: 80,
    filenameMaxChars: 255,
    contentTypeMaxChars: 128,
    cursorMaxChars: 256,
    holdScopeIdMaxChars: 128,
    failureReasonMaxChars: 64,
  },
  // D232: the page-editor recovery bounds. The pending-input entry count has
  // no decided value; 200 covers two fields per block at the 100-block cap
  // and is recorded as an open item against T06.04. D231: changed validated
  // drafts are backed up every ten minutes.
  editor: {
    undoActions: 100,
    typingGroupMs: 1000,
    pendingInputEntries: 200,
    backupIntervalMs: 600_000,
  },
  // D233: the page-document content contract bounds. The 256 KiB cap covers
  // the serialized document itself, excluding any request envelope.
  content: {
    documentJsonKib: 256,
    nodesPerBlock: 1000,
    destinationChars: 2048,
    linksPerPlacement: 20,
    displayName: 80,
    header: 120,
    textBlock: 10_000,
    imageAlt: 300,
    imageCaption: 500,
    reviewFieldMaxChars: 256,
  },
  // CUS-01 (Spec 8): private named theme snapshots per creator and the
  // user-visible name cap.
  themes: {
    perCreator: 50,
    nameMaxChars: 80,
  },
  // CUS-02 (Spec 8): the complete first-party scene timing script (wrappers
  // included) fits 1 KiB gzip with no dependencies, requests or visitor
  // storage. Distinct from the Spec 7 analytics beacon budget.
  publicScene: {
    maxScriptGzipBytes: 1024,
  },
  newAccount: { marketingEmailsPerDay: 50, firstDays: 7 },
  pause: { bounceRatePercent: 10, minSends: 100, window: "utc-calendar-month" },
  deletionGraceDays: 14,
  exportHours: 1,
  // D223 / N7: initial cold-route transfer ceilings (1 KiB = 1024 bytes).
  budgets: {
    kibBytes: 1024,
    initialDashboardJsKib: 250,
    ordinaryMarketingJsKib: 20,
    initialCssKib: 50,
    initialFontsKib: 200,
  },
} as const satisfies Limits;
