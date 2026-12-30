import { describe, expect, it } from "vitest";

import { defaults } from "../defaults";
import { limits } from "../limits";
import { plans, entitlementsFor } from "../plans";
import { declaredPaths, routes, RESERVED_SLUGS, validateSlug } from "../routes";
import { site } from "../site";

/**
 * Config is data, so its "behaviour" is that the decided values are present and
 * that the shape stays valid. Every expected number/string below comes from the
 * decision log (D76, D77, D86, D95-D98, D99, D108, D113, D114, D116, D117,
 * D119, D123, D140, D156-D162), never from running the code.
 */

function checkImageAsset(asset: (typeof site.assets)["wordmark"]): void {
  if (asset === null) {
    return;
  }
  expect(asset.src.startsWith("/") || URL.canParse(asset.src)).toBe(true);
  expect(Number.isInteger(asset.width)).toBe(true);
  expect(Number.isInteger(asset.height)).toBe(true);
  expect(asset.width).toBeGreaterThan(0);
  expect(asset.height).toBeGreaterThan(0);
}

function checkLegalIdentity(identity: typeof site.legalIdentity): void {
  if (identity.verified) {
    expect(identity.legalName?.trim()).not.toBeFalsy();
    expect(identity.postalAddress?.trim()).not.toBeFalsy();
    return;
  }
  expect(identity).toStrictEqual({
    verified: false,
    legalName: null,
    postalAddress: null,
  });
}

describe("site — D95, D108, D117, D156-D158", () => {
  it("holds the decided identity and URLs", () => {
    expect(site.name).toBe("Splashh");
    expect(site.appName).toBe("splashh-api");
    expect(site.urls.marketing).toBe("https://splashh.me");
    expect(site.urls.app).toBe("https://app.splashh.me");
    expect(site.urls.api).toBe("https://api.splashh.me");
    expect(site.urls.www).toBe("https://www.splashh.me");
    expect(site.wwwRedirect).toStrictEqual({
      from: "https://www.splashh.me",
      to: "https://splashh.me",
      status: 301,
    });
    expect(site.supportEmail).toBe("support@splashh.me");
    expect(site.socialLinks).toEqual([]);
  });

  it("holds the tagline, both sender names, theme policy, fonts and the language set", () => {
    expect(site.tagline).toBe("Everything you are, in one place.");
    expect(site.emailSenders.transactional).toBe("Splashh");
    expect(site.emailSenders.marketing).toBe("Splashh");
    expect(site.languages).toStrictEqual({
      default: "en",
      supported: ["en"],
      formattingLocale: "en-US",
      direction: "ltr",
    });
    expect(site.theme).toStrictEqual({
      modes: ["system", "light", "dark"],
      defaultMode: "system",
      cookieName: "splashh_theme",
      cookieDomain: ".splashh.me",
      cookieMaxAgeDays: 365,
    });
    expect(site.fonts).toStrictEqual({
      heading: "Bricolage Grotesque",
      body: "DM Sans",
    });
  });

  it("derives both sender names from the product name", () => {
    expect(site.emailSenders.transactional).toBe(site.name);
    expect(site.emailSenders.marketing).toBe(site.name);
  });

  it("keeps approved-asset references absent or fully sized (D219, O-S5-02)", () => {
    checkImageAsset(site.assets.wordmark);
    checkImageAsset(site.assets.symbol);
    checkImageAsset(site.assets.defaultOgImage);
    expect(site.assets.favicon).toBeNull();
    expect(site.assets.appleTouchIcon).toBeNull();
  });

  it("gates verified legal identity on complete, unverified-absent values (D220, O-S5-03)", () => {
    checkLegalIdentity(site.legalIdentity);
  });

  it("builds R2, PostHog and Web Risk provider endpoints from config", () => {
    expect(site.endpoints.r2Endpoint("acct123")).toBe(
      "https://acct123.r2.cloudflarestorage.com",
    );
    expect(site.endpoints.posthog).toBe("https://us.i.posthog.com");
    expect(site.endpoints.webRisk).toBe("https://webrisk.googleapis.com");
  });
});

describe("plans — D75, D76, D97, D98, D109, D115", () => {
  it("exposes exactly one pro plan with the decided prices", () => {
    expect(Object.keys(plans)).toEqual(["pro"]);
    expect(plans.pro.id).toBe("pro");
    expect(plans.pro.name).toBe("Pro");
    expect(plans.pro.currency).toBe("USD");
    expect(plans.pro.pricing.monthly.amountCents).toBe(500);
    expect(plans.pro.pricing.monthly.interval).toBe("month");
    expect(plans.pro.pricing.yearly.amountCents).toBe(4800);
    expect(plans.pro.pricing.yearly.interval).toBe("year");
    expect(plans.pro.pricing.monthly.dodoProductIdEnv).toBe(
      "DODO_PRODUCT_ID_PRO_MONTHLY",
    );
    expect(plans.pro.pricing.yearly.dodoProductIdEnv).toBe(
      "DODO_PRODUCT_ID_PRO_YEARLY",
    );
  });

  it("has no trial and no custom-domain field", () => {
    expect(plans.pro.trial).toBe(false);
    expect(plans.pro).not.toHaveProperty("customDomain");
    expect(plans.pro.taxInclusive).toBe(true);
    expect(plans.pro.adaptiveCurrencyInclusive).toBe(true);
  });

  it("holds every decided quota and feature", () => {
    expect(plans.pro.quotas).toStrictEqual({
      subscribers: 5000,
      marketingEmailsPerMonth: 20000,
      quizzes: 20,
      eventTypes: 10,
      versionsPerPage: 50,
    });
    expect(plans.pro.features).toStrictEqual({
      customCss: true,
      customEmbeds: true,
      uploadedFonts: true,
      pages: "unlimited",
      teamSeats: 1,
    });
  });

  it("warns at 80 percent, hard blocks at the write and resets in UTC", () => {
    expect(plans.pro.quotaPolicy).toStrictEqual({
      warnAtPercent: 80,
      hardBlockAtPercent: 100,
      resetsAt: "utc-calendar-month",
      countsSubscribers: "active-and-pending",
      countsEmail: "marketing-only",
      quizzesPer: "creator",
      eventTypesPer: "creator",
      versionsPer: "page",
    });
  });

  it("resolves entitlements with a pure lookup and refuses unknown ids", () => {
    expect(entitlementsFor("pro")).toStrictEqual({
      quotas: plans.pro.quotas,
      features: plans.pro.features,
      quotaPolicy: plans.pro.quotaPolicy,
    });
    expect(entitlementsFor("unknown")).toBeUndefined();
  });

  it("keys each plan by its own id and resolves every key through entitlementsFor", () => {
    const entries = Object.entries(plans);
    expect(entries).toHaveLength(1);
    for (const [key, plan] of entries) {
      expect(plan.id).toBe(key);
      expect(entitlementsFor(key)).toStrictEqual({
        quotas: plan.quotas,
        features: plan.features,
        quotaPolicy: plan.quotaPolicy,
      });
    }
  });
});

describe("routes — D79, D95, D96, D185", () => {
  it("declares the marketing/app files and the Spec 3 + Spec 4 API paths", () => {
    expect(declaredPaths).toStrictEqual({
      marketing: { home: "/", profile: "/@{slug}", report: "/report" },
      app: {
        home: "/",
        signIn: "/sign-in",
        signUp: "/sign-up",
        forgotPassword: "/forgot-password",
        resetPassword: "/reset-password",
        consent: "/consent",
        reactivate: "/reactivate",
        onboarding: "/onboarding",
        settings: "/settings",
        pages: "/pages",
        media: "/media",
      },
      api: {
        health: "/health",
        rpc: "/api/rpc",
        auth: "/api/auth",
        inngest: "/api/inngest",
        dodoWebhook: "/api/webhooks/dodo",
        resendWebhook: "/api/webhooks/resend",
        publicPage: "/api/public/pages",
        publicPageViews: "/api/public/page-views",
        publicReports: "/api/public/reports",
        publicReportToken: "/api/public/reports/token",
      },
    });
    expect(routes.marketing.home()).toBe("/");
    expect(routes.marketing.profilePattern()).toBe("/@{slug}");
    expect(routes.marketing.profile("asha")).toBe("/@asha");
    expect(routes.marketing.report()).toBe("/report");
    expect(routes.marketing.report("asha")).toBe("/report?slug=asha");
    expect(routes.app.home()).toBe("/");
    expect(routes.app.signIn()).toBe("/sign-in");
    expect(routes.app.signUp()).toBe("/sign-up");
    expect(routes.app.forgotPassword()).toBe("/forgot-password");
    expect(routes.app.resetPassword()).toBe("/reset-password");
    expect(routes.app.consent()).toBe("/consent");
    expect(routes.app.reactivate()).toBe("/reactivate");
    expect(routes.app.onboarding()).toBe("/onboarding");
    expect(routes.app.settings()).toBe("/settings");
    expect(routes.app.pages()).toBe("/pages");
    expect(routes.app.media()).toBe("/media");
    expect(routes.api.health()).toBe("/health");
    expect(routes.api.rpc()).toBe("/api/rpc");
    expect(routes.api.auth()).toBe("/api/auth");
    expect(routes.api.inngest()).toBe("/api/inngest");
    expect(routes.api.dodoWebhook()).toBe("/api/webhooks/dodo");
    expect(routes.api.resendWebhook()).toBe("/api/webhooks/resend");
    expect(routes.api.publicPage()).toBe("/api/public/pages");
    expect(routes.api.publicPageViews()).toBe("/api/public/page-views");
    expect(routes.api.publicReports()).toBe("/api/public/reports");
    expect(routes.api.publicReportToken()).toBe("/api/public/reports/token");
  });

  it("builds the public namespace with the fixed @ and /l/ prefixes", () => {
    expect(routes.public.creator("asha")).toBe("/@asha");
    expect(routes.public.shortLink("a1b2c3d4")).toBe("/l/a1b2c3d4");
  });

  it("keeps declared paths unique, leading-slash and without trailing slashes", () => {
    const surfaces: readonly (readonly string[])[] = [
      Object.values(declaredPaths.marketing),
      Object.values(declaredPaths.app),
      Object.values(declaredPaths.api),
    ];
    for (const paths of surfaces) {
      expect(new Set(paths).size).toBe(paths.length);
      for (const path of paths) {
        expect(path.startsWith("/")).toBe(true);
        if (path !== "/") {
          expect(path.endsWith("/")).toBe(false);
        }
      }
    }
  });

  it("keeps reserved names disjoint from declared route segments", () => {
    // API paths may use reserved words by design (`/api`, `/health`); the
    // disjointness rule protects creator slugs, not the API surface (D96).
    const allPaths: readonly string[] = [
      ...Object.values(declaredPaths.marketing),
      ...Object.values(declaredPaths.app),
    ];
    const segments = allPaths.flatMap((path) =>
      path.split("/").filter((part) => part !== ""),
    );
    expect(RESERVED_SLUGS.filter((slug) => segments.includes(slug))).toEqual(
      [],
    );
  });

  it("holds exactly the brand, impersonation and system names from D96", () => {
    expect(RESERVED_SLUGS).toEqual([
      "admin",
      "administrator",
      "root",
      "mod",
      "moderator",
      "staff",
      "team",
      "official",
      "verified",
      "support",
      "help",
      "security",
      "abuse",
      "billing",
      "payments",
      "legal",
      "privacy",
      "terms",
      "dmca",
      "copyright",
      "splashh",
      "splash",
      "www",
      "mail",
      "email",
      "api",
      "app",
    ]);
    for (const slug of RESERVED_SLUGS) {
      expect(slug).toBe(slug.toLowerCase());
      expect(slug).toMatch(/^[a-z0-9-]+$/u);
    }
  });

  it.each([
    { slug: "asha", valid: true },
    { slug: "my-page", valid: true },
    { slug: "abc", valid: true },
    { slug: "a123456789012345678901234567b", valid: true },
    { slug: "a1", valid: false },
    { slug: "ab", valid: false },
    { slug: "1234567890123456789012345678901", valid: false },
    { slug: "-asha", valid: false },
    { slug: "asha-", valid: false },
    { slug: "ash--a", valid: false },
    { slug: "123", valid: false },
    { slug: "Asha", valid: false },
    { slug: "ash_a", valid: false },
    { slug: "admin", valid: false },
    { slug: "ADMIN", valid: false },
  ])("validates $slug as $valid", ({ slug, valid }) => {
    expect(validateSlug(slug).valid).toBe(valid);
  });

  it.each([
    { slug: "ab", reason: "too-short" },
    { slug: "a".repeat(31), reason: "too-long" },
    { slug: "Asha", reason: "bad-characters" },
    { slug: "ash_a", reason: "bad-characters" },
    { slug: "-asha", reason: "leading-hyphen" },
    { slug: "asha-", reason: "trailing-hyphen" },
    { slug: "ash--a", reason: "double-hyphen" },
    { slug: "123", reason: "all-digits" },
    { slug: "admin", reason: "reserved" },
    { slug: "SPLASHH", reason: "bad-characters" },
  ] as const)("gives $slug the reason $reason", ({ slug, reason }) => {
    expect(validateSlug(slug)).toStrictEqual({ valid: false, reason });
  });

  it("returns no reason field for an accepted slug", () => {
    expect(validateSlug("asha-brown")).toStrictEqual({ valid: true });
  });

  it("keeps the length limits exact at 3, 30 and 31 characters", () => {
    expect(validateSlug("abc")).toStrictEqual({ valid: true });
    expect(validateSlug(`${"a".repeat(29)}b`)).toStrictEqual({ valid: true });
    expect(validateSlug(`${"a".repeat(30)}b`)).toStrictEqual({
      valid: false,
      reason: "too-long",
    });
  });
});

describe("limits — D86, D87, D113, D114, D116, D119, D123, D140, D160-D162", () => {
  it("holds both the real limits and the per-IP bursts", () => {
    expect(limits.rate.auth.signUp).toStrictEqual({
      ip: 5,
      email: 3,
      window: "hour",
    });
    expect(limits.rate.auth.signIn).toStrictEqual({
      ip: 10,
      email: 5,
      window: "15-minutes",
    });
    expect(limits.rate.auth.reset).toStrictEqual({
      ip: 10,
      email: 3,
      window: "hour",
    });
    expect(limits.rate.newsletter).toStrictEqual({
      perEmailPerCreator: 3,
      perIpBurst: 60,
      window: "hour",
    });
    expect(limits.rate.contact).toStrictEqual({
      perIpPerCreator: 5,
      perIpBurst: 30,
      perMinute: 1,
      window: "hour",
    });
    expect(limits.rate.booking).toStrictEqual({
      perEmail: 3,
      perIpBurst: 60,
      window: "hour",
    });
    expect(limits.rate.quiz).toStrictEqual({
      perIpPerQuiz: 30,
      perIpBurst: 120,
      window: "hour",
    });
    expect(limits.rate.checkout).toStrictEqual({
      perUser: 5,
      perUserBurst: 20,
      window: "hour",
    });
    expect(limits.rate.redirect).toStrictEqual({
      perMinutePerIp: 120,
      windowSeconds: 60,
      store: "memory",
    });
    expect(limits.rate.warnWindowSeconds).toBe(60);
    expect(limits.rate.slugCheck).toStrictEqual({
      perMinutePerUser: 30,
    });
  });

  it("holds the T07.06 visitor-report categories, caps, rate and retention limits", () => {
    expect(limits.abuseReports).toStrictEqual({
      categories: [
        "phishing-malware",
        "scam-spam",
        "impersonation",
        "harassment",
        "prohibited-content",
        "other",
      ],
      outcomes: ["no_action", "link_disabled", "page_suspended"],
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
    });
  });

  it("holds the Spec 4 auth, session, slug and export limits (D188-D193, D201-D202)", () => {
    expect(limits.auth).toStrictEqual({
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
    });
  });

  it("holds the Upstash and Inngest budgets with their alert points", () => {
    expect(limits.budget.upstash).toStrictEqual({
      rateLimitChecks: 250000,
      authLimiter: 75000,
      draftSync: 75000,
      clickBuffer: 50000,
      headroom: 50000,
    });
    expect(limits.budget.alerts).toStrictEqual({
      warnAtPercent: 70,
      criticalAtPercent: 90,
    });
    expect(limits.budget.inngest).toStrictEqual({
      executionsPerMonth: 50000,
      revisitAtExecutionsPerMonth: 25000,
      alerts: { warnAtPercent: 70, criticalAtPercent: 90 },
    });
  });

  it("holds the click-buffer and ops-retention windows", () => {
    const clickBuffer = limits.analytics.clickBuffer;
    expect(clickBuffer).toStrictEqual({
      flushToUpstashSeconds: 60,
      flushToPostgresHours: 6,
      flushCron: "0 */6 * * *",
    });
    const cronHourMatch = /^0 \*\/(\d+) \* \* \*$/u.exec(clickBuffer.flushCron);
    expect(Number(cronHourMatch?.[1])).toBe(clickBuffer.flushToPostgresHours);
    expect(limits.ops.retention).toStrictEqual({
      webhookEventsDays: 30,
      auditLogDays: 730,
      renderLogsDays: 7,
      sentryLookbackDays: 30,
      settingsDays: null,
      eventsDays: null,
      billingRecordsDays: null,
    });
    expect(limits.ops.alerts).toStrictEqual({
      warnAtPercent: 70,
      criticalAtPercent: 90,
    });
  });

  it("holds the T07.03 short-link code, cache and safety windows", () => {
    // `safetyRecheckHours` is the T07.05 provider recheck cadence seam; T07.03
    // enforces the 24-hour allow expiry and fails closed until T07.05 writes
    // evidence, without inventing a provider schedule (decisions_H T07.03).
    expect(limits.shortLinks).toStrictEqual({
      codeLength: 8,
      lookupCacheTtlSeconds: 300,
      maxAllocationAttempts: 5,
      safetyRecheckHours: 6,
      safetyAllowVerdictHours: 24,
      signalMaxChars: 256,
    });
  });

  it("holds the T07.05 link-safety schedules, freshness ceilings and appeal bounds", () => {
    expect(limits.safety).toStrictEqual({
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
    });
    const recheckCronMatch = /^0 \*\/(\d+) \* \* \*$/u.exec(
      limits.safety.recheckCron,
    );
    expect(Number(recheckCronMatch?.[1])).toBe(limits.safety.recheckHours);
    expect(limits.safety.recheckHours).toBe(
      limits.publish.destinationRecheckHours,
    );
    expect(limits.safety.allowVerdictHours).toBe(
      limits.publish.destinationEvidenceHours,
    );
  });

  it("holds the platform pool, webhook, cache and transport-security values", () => {
    expect(limits.db).toStrictEqual({
      poolMax: 5,
      connectTimeoutMs: 10_000,
      idleTimeoutMs: 10_000,
      queryTimeoutMs: 15_000,
    });
    expect(limits.security).toStrictEqual({
      hstsMaxAgeSeconds: 31_536_000,
      preflightMaxAgeSeconds: 600,
    });
    expect(limits.webhooks).toStrictEqual({
      replayWindowSeconds: 300,
      bodyLimitBytes: 262_144,
      providerEventIdMaxLength: 255,
      eventTypeMaxLength: 120,
      stuckAfterHours: 24,
    });
    expect(limits.cache).toStrictEqual({
      edgeTtlSeconds: 86_400,
      browserTtlSeconds: 0,
      purgeTimeoutMs: 8000,
      verifiedPublicCeilingSeconds: 300,
      deployIdLength: 7,
      deployIdFallback: "unknown",
      normalizedQueryParameters: ["src", "fbclid", "igsh"],
      normalizedQueryPrefixes: ["utm_"],
    });
    expect(limits.publicBeacon).toStrictEqual({
      maxScriptGzipBytes: 1024,
      maxRequestsPerVisit: 1,
      maxSourceChars: 2048,
    });
    expect(limits.publicScene).toStrictEqual({
      maxScriptGzipBytes: 1024,
    });
  });

  it("holds the T07.07 QR payload, output and cache bounds", () => {
    expect(limits.qr).toStrictEqual({
      maxPayloadBytes: 2048,
      maxOutputBytes: 524_288,
      filenameMaxChars: 128,
      cacheEntries: 128,
      cacheTtlSeconds: 3600,
    });
  });

  it("holds upload, block and text maxima from D160", () => {
    expect(limits.uploads.imagesMib).toBe(5);
    expect(limits.uploads.otherMib).toBe(10);
    expect(limits.uploads.avatarsMib).toBe(2);
    expect(limits.blocksPerPage).toBe(100);
    expect(limits.text).toStrictEqual({
      pageTitle: 60,
      linkTitle: 80,
      bio: 160,
      buttonLabel: 40,
    });
  });

  it("holds the Spec 6 pinned, editor and recovery bounds (D232, D237)", () => {
    expect(limits.pinnedBlocks).toBe(3);
    expect(limits.editor).toStrictEqual({
      undoActions: 100,
      typingGroupMs: 1000,
      pendingInputEntries: 200,
      backupIntervalMs: 600_000,
    });
  });

  it("holds the D233 page-document content contract bounds", () => {
    expect(limits.content).toStrictEqual({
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
    });
  });

  it("holds the D234 Pages management batch and search bounds", () => {
    expect(limits.pages).toStrictEqual({
      batchSize: 20,
      searchMaxChars: 100,
      slugInputMaxChars: 64,
      etagMaxChars: 512,
    });
  });

  it("holds the D237 schedule input and creator-zone bounds", () => {
    expect(limits.schedule).toStrictEqual({
      timeZoneMaxChars: 100,
      inputMaxChars: 64,
    });
  });

  it("holds the Spec 6 media pipeline and library bounds (D234, D238, D239)", () => {
    expect(limits.media).toStrictEqual({
      maxPixels: 40_000_000,
      maxDimension: 8_192,
      variantWidths: {
        image: [320, 640, 960, 1440, 1920],
        avatar: [96, 192, 384],
      },
      thumbnailWidths: [96, 192, 384],
      previewWidth: 640,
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
    });
  });

  it("holds the T07.04 link-preview cache, quota and fetch bounds", () => {
    expect(limits.linkPreview).toStrictEqual({
      metadataCacheSeconds: 3_600,
      robotsPermissionSeconds: 3_600,
      manualPerMinutePerDestination: 1,
      manualPerHourPerCreator: 30,
      automaticPerHourPerCreator: 60,
      timeoutMs: 8_000,
      maxBytesMib: 2,
      maxRedirects: 3,
    });
  });

  it("holds new-account sending, pause, grace and export values", () => {
    expect(limits.newAccount).toStrictEqual({
      marketingEmailsPerDay: 50,
      firstDays: 7,
    });
    expect(limits.pause).toStrictEqual({
      bounceRatePercent: 10,
      minSends: 100,
      window: "utc-calendar-month",
    });
    expect(limits.deletionGraceDays).toBe(14);
    expect(limits.exportHours).toBe(1);
    expect(limits.budgets).toStrictEqual({
      kibBytes: 1024,
      initialDashboardJsKib: 250,
      ordinaryMarketingJsKib: 20,
      initialCssKib: 50,
      initialFontsKib: 200,
    });
    expect(limits.fonts).toStrictEqual({
      uploadMib: 2,
      decodedMib: 10,
      processingTimeoutMs: 10_000,
      processingMemoryMib: 256,
      uploadContentType: "font/woff2",
    });
  });

  it("uses positive integers for every numeric ceiling", () => {
    const numbers = [
      limits.uploads.imagesMib,
      limits.fonts.uploadMib,
      limits.fonts.decodedMib,
      limits.fonts.processingTimeoutMs,
      limits.fonts.processingMemoryMib,
      limits.uploads.otherMib,
      limits.uploads.avatarsMib,
      limits.blocksPerPage,
      limits.pinnedBlocks,
      limits.editor.undoActions,
      limits.editor.typingGroupMs,
      limits.editor.pendingInputEntries,
      limits.deletionGraceDays,
      limits.exportHours,
      limits.budget.upstash.rateLimitChecks,
      limits.budget.inngest.executionsPerMonth,
      ...Object.values(limits.text),
      ...Object.values(limits.content),
      ...Object.values(limits.pages),
      ...Object.values(limits.schedule),
      limits.media.maxPixels,
      limits.media.maxDimension,
      limits.media.previewWidth,
      limits.media.storageBudgetMib,
      limits.media.assetCeiling,
      limits.media.listBatchSize,
      limits.media.searchMaxChars,
      limits.media.unconfirmedCleanupHours,
      limits.media.uploadAccessTtlSeconds,
      limits.media.previewAccessTtlSeconds,
      limits.media.webpQuality,
      limits.media.filenameMaxChars,
      limits.media.contentTypeMaxChars,
      limits.media.cursorMaxChars,
      limits.media.holdScopeIdMaxChars,
      limits.media.failureReasonMaxChars,
      ...limits.media.variantWidths.image,
      ...limits.media.variantWidths.avatar,
      ...limits.media.thumbnailWidths,
      limits.ops.retention.webhookEventsDays,
      limits.ops.retention.auditLogDays,
      limits.ops.retention.renderLogsDays,
      limits.ops.retention.sentryLookbackDays,
      ...Object.values(limits.shortLinks),
      limits.safety.recheckHours,
      limits.safety.allowVerdictHours,
      limits.safety.recheckBatchSize,
      limits.safety.supplementalDegradedAfterHours,
      limits.safety.primaryFreshnessFallbackMinutes,
      limits.safety.primaryFreshnessCeilingHours,
      limits.safety.appealNoteMaxChars,
      limits.safety.appealDecisionReasonMaxChars,
      limits.safety.reasonCodeMaxChars,
      limits.safety.supplementalFeedMaxBytes,
      limits.safety.supplementalVersionMaxChars,
      limits.safety.hashMaxHostSuffixes,
      limits.safety.hashMaxPathComponents,
      limits.safety.liveCheckDebounceMs,
      limits.safety.appealsBatchSize,
      ...Object.values(limits.qr),
      limits.analytics.clickBuffer.flushToUpstashSeconds,
      limits.analytics.clickBuffer.flushToPostgresHours,
      limits.cache.verifiedPublicCeilingSeconds,
      limits.publicBeacon.maxScriptGzipBytes,
      limits.publicBeacon.maxRequestsPerVisit,
      limits.publicBeacon.maxSourceChars,
      limits.publicScene.maxScriptGzipBytes,
    ];
    for (const value of numbers) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
  });
});

describe("defaults — D77, D98, D99, D117, D135", () => {
  it("holds the decided product defaults", () => {
    expect(defaults.doubleOptIn).toBe(true);
    expect(defaults.reminder).toStrictEqual({ count: 1, hoursBefore: 12 });
    expect(defaults.confirmationTtlHours).toBe(8);
    expect(defaults.timingToken).toStrictEqual({
      minFillSeconds: 2,
      maxAgeSeconds: 1800,
    });
    expect(defaults.unsubscribe).toStrictEqual({
      immediate: true,
      creatorCanReverse: false,
    });
    expect(defaults.badge).toStrictEqual({ visible: true, removable: true });
    expect(defaults.analyticsRetentionDays).toBeNull();
    expect(defaults.turnstile.verifyUrl).toBe(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    );
    expect(defaults.turnstile.timeoutMs).toBe(2500);
    expect(defaults.legal).toStrictEqual({
      minimumAge: 18,
      termsVersion: "2026-12-01",
    });
    expect(defaults.ui).toStrictEqual({
      toastDurationMs: 8000,
      themeMode: "system",
    });
  });

  it("keeps static flags here and leaves runtime switches to the settings table", () => {
    expect(defaults.flags).toStrictEqual({
      customDomains: false,
      cloudflareEdgeRateLimit: false,
      botFightMode: false,
    });
    expect(defaults).not.toHaveProperty("settings");
  });
});
