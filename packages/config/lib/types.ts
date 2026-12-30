/**
 * Shapes for the shared config entries. These are types only — config has no
 * runtime validator (D80) and no runtime dependency at all. Social network
 * policy types live beside their values in `social.ts`.
 */

export type PlanId = "pro";

export type SlugRejectionReason =
  | "too-short"
  | "too-long"
  | "bad-characters"
  | "leading-hyphen"
  | "trailing-hyphen"
  | "double-hyphen"
  | "all-digits"
  | "reserved";

export type SlugValidation =
  | { readonly valid: true }
  | { readonly valid: false; readonly reason: SlugRejectionReason };

export interface SiteImageAsset {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface SitePwaIcon {
  /** Approved exported icon path; `pwaIcons` stays empty until O-S5-02 lands. */
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose?: "any" | "maskable" | "monochrome" | "any maskable";
}

export interface SiteAssets {
  /** Approved brand artwork; `null` until O-S5-02 is signed off. */
  readonly wordmark: SiteImageAsset | null;
  readonly symbol: SiteImageAsset | null;
  /** Default social card; `null` keeps the meta tag absent, never a stand-in image. */
  readonly defaultOgImage: SiteImageAsset | null;
  readonly favicon: string | null;
  readonly appleTouchIcon: string | null;
  readonly pwaIcons: readonly SitePwaIcon[];
}

export interface SitePwa {
  readonly manifestPath: string;
  readonly serviceWorkerPath: string;
  readonly offlineFallbackPath: string;
  readonly scope: string;
  readonly startUrl: string;
  readonly display: "standalone" | "minimal-ui" | "fullscreen";
  readonly cacheNamePrefix: string;
  readonly updateChannelName: string;
  readonly clientLockPrefix: string;
  /** Token names resolved from `@saas/ui/tokens.css` at build time. */
  readonly themeColorToken: string;
  readonly backgroundColorToken: string;
}

export interface SiteLegalIdentity {
  /** Operator verification (D220/O-S5-03); automated checks cannot prove it. */
  readonly verified: boolean;
  readonly legalName: string | null;
  readonly postalAddress: string | null;
}

export interface Site {
  readonly name: string;
  readonly appName: string;
  readonly urls: {
    readonly marketing: string;
    readonly app: string;
    readonly api: string;
    readonly www: string;
    readonly status: string;
  };
  readonly wwwRedirect: {
    readonly from: string;
    readonly to: string;
    readonly status: number;
  };
  readonly supportEmail: string;
  readonly socialLinks: readonly {
    readonly label: string;
    readonly url: string;
  }[];
  readonly tagline: string;
  readonly assets: SiteAssets;
  readonly pwa: SitePwa;
  readonly legalIdentity: SiteLegalIdentity;
  readonly emailSenders: {
    readonly transactional: string;
    readonly marketing: string;
  };
  readonly languages: {
    readonly default: string;
    readonly supported: readonly string[];
    readonly formattingLocale: string;
    readonly direction: "ltr" | "rtl";
  };
  readonly theme: {
    readonly modes: readonly ("system" | "light" | "dark")[];
    readonly defaultMode: "system" | "light" | "dark";
    readonly cookieName: string;
    readonly cookieDomain: string;
    readonly cookieMaxAgeDays: number;
  };
  readonly fonts: {
    readonly heading: string;
    readonly body: string;
  };
  readonly endpoints: {
    readonly r2Endpoint: (accountId: string) => string;
    readonly posthog: string;
    readonly webRisk: string;
  };
}

interface PlanQuotas {
  readonly subscribers: number;
  readonly marketingEmailsPerMonth: number;
  readonly quizzes: number;
  readonly eventTypes: number;
  readonly versionsPerPage: number;
}

interface PlanFeatures {
  readonly customCss: boolean;
  readonly customEmbeds: boolean;
  readonly uploadedFonts: boolean;
  readonly pages: "unlimited";
  readonly teamSeats: number;
}

interface PlanQuotaPolicy {
  readonly warnAtPercent: number;
  readonly hardBlockAtPercent: number;
  readonly resetsAt: "utc-calendar-month";
  readonly countsSubscribers: "active-and-pending";
  readonly countsEmail: "marketing-only";
  readonly quizzesPer: "creator";
  readonly eventTypesPer: "creator";
  readonly versionsPer: "page";
}

export interface Plan {
  readonly id: PlanId;
  readonly name: string;
  readonly currency: string;
  readonly pricing: {
    readonly monthly: {
      readonly amountCents: number;
      readonly interval: string;
      readonly dodoProductIdEnv: string;
    };
    readonly yearly: {
      readonly amountCents: number;
      readonly interval: string;
      readonly dodoProductIdEnv: string;
    };
  };
  readonly trial: boolean;
  readonly taxInclusive: boolean;
  readonly adaptiveCurrencyInclusive: boolean;
  readonly quotas: PlanQuotas;
  readonly features: PlanFeatures;
  readonly quotaPolicy: PlanQuotaPolicy;
}

export interface PlanEntitlements {
  readonly quotas: PlanQuotas;
  readonly features: PlanFeatures;
  readonly quotaPolicy: PlanQuotaPolicy;
}

export interface Limits {
  readonly abuseReports: {
    readonly categories: readonly (
      | "phishing-malware"
      | "scam-spam"
      | "impersonation"
      | "harassment"
      | "prohibited-content"
      | "other"
    )[];
    readonly outcomes: readonly (
      "no_action" | "link_disabled" | "page_suspended"
    )[];
    readonly detailsMaxChars: number;
    readonly submissionTokenMaxChars: number;
    readonly targetIdMaxChars: number;
    readonly followUpRefMaxChars: number;
    readonly rate: {
      readonly perIp: number;
      readonly window: string;
      readonly windowSeconds: number;
    };
    readonly followUpWindowHours: number;
    readonly retentionReceiptDays: number;
    readonly retentionResolutionDays: number;
    readonly upcomingExpiryHours: number;
    readonly reasonMaxChars: number;
    readonly reportedDestinationMaxChars: number;
    readonly turnstileTokenMaxChars: number;
    readonly timingTokenMaxChars: number;
    readonly honeypotMaxChars: number;
    readonly honeypotField: string;
    readonly operatorListLimit: number;
    readonly accountErasureReason: string;
  };
  readonly rate: {
    readonly warnWindowSeconds: number;
    readonly auth: {
      readonly signUp: {
        readonly ip: number;
        readonly email: number;
        readonly window: string;
      };
      readonly signIn: {
        readonly ip: number;
        readonly email: number;
        readonly window: string;
      };
      readonly reset: {
        readonly ip: number;
        readonly email: number;
        readonly window: string;
      };
    };
    readonly newsletter: {
      readonly perEmailPerCreator: number;
      readonly perIpBurst: number;
      readonly window: string;
    };
    readonly contact: {
      readonly perIpPerCreator: number;
      readonly perIpBurst: number;
      readonly perMinute: number;
      readonly window: string;
    };
    readonly booking: {
      readonly perEmail: number;
      readonly perIpBurst: number;
      readonly window: string;
    };
    readonly quiz: {
      readonly perIpPerQuiz: number;
      readonly perIpBurst: number;
      readonly window: string;
    };
    readonly checkout: {
      readonly perUser: number;
      readonly perUserBurst: number;
      readonly window: string;
    };
    readonly redirect: {
      readonly perMinutePerIp: number;
      readonly windowSeconds: number;
      readonly store: "memory" | "upstash";
    };
    readonly slugCheck: {
      readonly perMinutePerUser: number;
    };
  };
  readonly auth: {
    readonly passwordMinLength: number;
    readonly passwordMaxLength: number;
    readonly resetTokenTtlMinutes: number;
    readonly sessionDays: number;
    readonly sessionRefreshHours: number;
    readonly cookieCacheMinutes: number;
    readonly recentAuthMinutes: number;
    readonly reauthOtpTtlMinutes: number;
    readonly reauthOtpMaxAttempts: number;
    readonly reauthOtpDigits: number;
    readonly totpDigits: number;
    readonly totpPeriodSeconds: number;
    readonly backupCodesCount: number;
    readonly backupCodeLength: number;
    readonly signInWindowMinutes: number;
    readonly slugCooldownDays: number;
    readonly exportThrottleHours: number;
    readonly exportDownloadLinkHours: number;
    readonly sessionIdMaxChars: number;
    readonly nameMaxChars: number;
    readonly emailMaxChars: number;
    readonly termsVersionMaxChars: number;
    readonly otpMinLength: number;
    readonly otpMaxLength: number;
  };
  readonly budget: {
    readonly upstash: {
      readonly rateLimitChecks: number;
      readonly authLimiter: number;
      readonly draftSync: number;
      readonly clickBuffer: number;
      readonly headroom: number;
    };
    readonly alerts: {
      readonly warnAtPercent: number;
      readonly criticalAtPercent: number;
    };
    readonly inngest: {
      readonly executionsPerMonth: number;
      readonly revisitAtExecutionsPerMonth: number;
      readonly alerts: {
        readonly warnAtPercent: number;
        readonly criticalAtPercent: number;
      };
    };
  };
  readonly analytics: {
    readonly clickBuffer: {
      readonly flushToUpstashSeconds: number;
      readonly flushToPostgresHours: number;
      readonly flushCron: string;
    };
  };
  /** T07.03 confirmed design: short-link code, cache and safety policy. */
  readonly shortLinks: {
    readonly codeLength: number;
    readonly lookupCacheTtlSeconds: number;
    readonly maxAllocationAttempts: number;
    readonly safetyRecheckHours: number;
    readonly safetyAllowVerdictHours: number;
    readonly signalMaxChars: number;
  };
  /** T07.05 confirmed design: link-safety schedules, freshness and appeal bounds. */
  readonly safety: {
    readonly recheckCron: string;
    readonly recheckHours: number;
    readonly allowVerdictHours: number;
    readonly recheckBatchSize: number;
    readonly supplementalRefreshCron: string;
    readonly supplementalDegradedAfterHours: number;
    readonly primaryFreshnessFallbackMinutes: number;
    readonly primaryFreshnessCeilingHours: number;
    readonly appealNoteMaxChars: number;
    readonly appealDecisionReasonMaxChars: number;
    readonly reasonCodeMaxChars: number;
    readonly supplementalFeedMaxBytes: number;
    readonly supplementalVersionMaxChars: number;
    readonly hashMaxHostSuffixes: number;
    readonly hashMaxPathComponents: number;
    readonly liveCheckDebounceMs: number;
    readonly appealsBatchSize: number;
  };
  readonly db: {
    readonly poolMax: number;
    readonly connectTimeoutMs: number;
    readonly idleTimeoutMs: number;
    readonly queryTimeoutMs: number;
  };
  readonly security: {
    readonly hstsMaxAgeSeconds: number;
    readonly preflightMaxAgeSeconds: number;
  };
  readonly ops: {
    readonly retention: {
      readonly webhookEventsDays: number;
      readonly auditLogDays: number;
      readonly renderLogsDays: number;
      readonly sentryLookbackDays: number;
      /** `null` means forever, never an arbitrary expiry (D98, D140). */
      readonly settingsDays: number | null;
      readonly eventsDays: number | null;
      readonly billingRecordsDays: number | null;
    };
    readonly alerts: {
      readonly warnAtPercent: number;
      readonly criticalAtPercent: number;
    };
    readonly jobs: {
      readonly maintenanceCron: string;
      readonly retries: number;
    };
    readonly neon: {
      readonly computeHoursPerMonth: number;
    };
    readonly errorMaxChars: number;
  };
  readonly webhooks: {
    readonly replayWindowSeconds: number;
    readonly bodyLimitBytes: number;
    readonly providerEventIdMaxLength: number;
    readonly eventTypeMaxLength: number;
    readonly stuckAfterHours: number;
  };
  readonly cache: {
    readonly edgeTtlSeconds: number;
    readonly browserTtlSeconds: number;
    readonly purgeTimeoutMs: number;
    /** Spec 7: max public HTML lifetime from last successful verification. */
    readonly verifiedPublicCeilingSeconds: number;
    /** Spec 3 / D18a: short commit SHA length and missing-deploy fallback. */
    readonly deployIdLength: number;
    readonly deployIdFallback: string;
    /** Spec 7 / D134: tracking parameters normalized out of cache keys. */
    readonly normalizedQueryParameters: readonly string[];
    readonly normalizedQueryPrefixes: readonly string[];
  };
  /** Spec 7 / D223: first-party visibility beacon bounds. */
  readonly publicBeacon: {
    readonly maxScriptGzipBytes: number;
    readonly maxRequestsPerVisit: number;
    readonly maxSourceChars: number;
  };
  /** Spec 8 / CUS-02: complete first-party scene timing script bounds. */
  readonly publicScene: {
    readonly maxScriptGzipBytes: number;
  };
  /** T07.07: QR payload, output, filename, and generation-cache bounds. */
  readonly qr: {
    readonly maxPayloadBytes: number;
    readonly maxOutputBytes: number;
    readonly filenameMaxChars: number;
    readonly cacheEntries: number;
    readonly cacheTtlSeconds: number;
  };
  readonly publish: {
    readonly automaticBudgetSeconds: number;
    readonly publicHtmlPermissionSeconds: number;
    readonly destinationRecheckHours: number;
    readonly destinationEvidenceHours: number;
  };
  /** T07.04 optional metadata preview cache, rolling quotas and fetch bounds. */
  readonly linkPreview: {
    readonly metadataCacheSeconds: number;
    readonly robotsPermissionSeconds: number;
    readonly manualPerMinutePerDestination: number;
    readonly manualPerHourPerCreator: number;
    readonly automaticPerHourPerCreator: number;
    readonly timeoutMs: number;
    readonly maxBytesMib: number;
    readonly maxRedirects: number;
  };
  readonly uploads: {
    readonly imagesMib: number;
    readonly otherMib: number;
    readonly avatarsMib: number;
  };
  /** T08.03/CUS-03: static-WOFF2 font uploads and isolated processing bounds. */
  readonly fonts: {
    readonly uploadMib: number;
    readonly decodedMib: number;
    readonly processingTimeoutMs: number;
    readonly processingMemoryMib: number;
    readonly uploadContentType: string;
  };
  readonly blocksPerPage: number;
  /** D237: the maximum number of visible pinned blocks leading the render. */
  readonly pinnedBlocks: number;
  readonly text: {
    readonly pageTitle: number;
    readonly linkTitle: number;
    readonly bio: number;
    readonly buttonLabel: number;
  };
  /** D234: Pages management batch size and search input cap. */
  readonly pages: {
    readonly batchSize: number;
    readonly searchMaxChars: number;
    readonly slugInputMaxChars: number;
    readonly etagMaxChars: number;
  };
  /** Client HTTP transport defaults shared across apps. */
  readonly http: {
    readonly requestTimeoutMs: number;
  };
  /** D237: page-builder schedule input and creator-zone bounds. */
  readonly schedule: {
    readonly timeZoneMaxChars: number;
    readonly inputMaxChars: number;
  };
  /** D228/D234/D238/D239: image media pipeline, quota and library bounds. */
  readonly media: {
    readonly maxPixels: number;
    readonly maxDimension: number;
    readonly variantWidths: {
      readonly image: readonly number[];
      readonly avatar: readonly number[];
    };
    /** D238: 96/192/384 WebP widths for avatars and library thumbnails. */
    readonly thumbnailWidths: readonly number[];
    readonly previewWidth: number;
    readonly allowedFormats: readonly string[];
    /** D238: placement crop ratios, shared with the page-document contract. */
    readonly cropRatios: readonly ["original", "1:1", "4:5", "16:9"];
    readonly storageBudgetMib: number;
    readonly assetCeiling: number;
    readonly listBatchSize: number;
    readonly searchMaxChars: number;
    readonly unconfirmedCleanupHours: number;
    readonly uploadAccessTtlSeconds: number;
    readonly previewAccessTtlSeconds: number;
    readonly webpQuality: number;
    readonly filenameMaxChars: number;
    readonly contentTypeMaxChars: number;
    readonly cursorMaxChars: number;
    readonly holdScopeIdMaxChars: number;
    readonly failureReasonMaxChars: number;
  };
  /** D232: page-editor undo history and local recovery bounds. */
  readonly editor: {
    readonly undoActions: number;
    readonly typingGroupMs: number;
    readonly pendingInputEntries: number;
    /** D231: cadence for changed validated drafts to be backed up (ms). */
    readonly backupIntervalMs: number;
  };
  /** D233: bounds of the versioned page document contract. */
  readonly content: {
    readonly documentJsonKib: number;
    readonly nodesPerBlock: number;
    readonly destinationChars: number;
    readonly linksPerPlacement: number;
    readonly displayName: number;
    readonly header: number;
    readonly textBlock: number;
    readonly imageAlt: number;
    readonly imageCaption: number;
    readonly reviewFieldMaxChars: number;
  };
  readonly themes: {
    /** Private named theme snapshots per creator (CUS-01). */
    readonly perCreator: number;
    /** Private theme name cap, user-visible characters. */
    readonly nameMaxChars: number;
  };
  readonly newAccount: {
    readonly marketingEmailsPerDay: number;
    readonly firstDays: number;
  };
  readonly pause: {
    readonly bounceRatePercent: number;
    readonly minSends: number;
    readonly window: string;
  };
  readonly deletionGraceDays: number;
  readonly exportHours: number;
  readonly budgets: {
    readonly kibBytes: number;
    readonly initialDashboardJsKib: number;
    readonly ordinaryMarketingJsKib: number;
    readonly initialCssKib: number;
    readonly initialFontsKib: number;
  };
}

export interface Defaults {
  readonly doubleOptIn: boolean;
  readonly reminder: {
    readonly count: number;
    readonly hoursBefore: number;
  };
  readonly confirmationTtlHours: number;
  readonly timingToken: {
    readonly minFillSeconds: number;
    readonly maxAgeSeconds: number;
  };
  readonly unsubscribe: {
    readonly immediate: boolean;
    readonly creatorCanReverse: boolean;
  };
  readonly badge: {
    readonly visible: boolean;
    readonly removable: boolean;
  };
  readonly analyticsRetentionDays: number | null;
  readonly turnstile: {
    readonly verifyUrl: string;
    readonly timeoutMs: number;
  };
  readonly flags: {
    readonly customDomains: boolean;
    readonly cloudflareEdgeRateLimit: boolean;
    readonly botFightMode: boolean;
  };
  readonly legal: {
    readonly minimumAge: number;
    readonly termsVersion: string;
  };
  readonly ui: {
    readonly toastDurationMs: number;
    readonly themeMode: "system" | "light" | "dark";
  };
}
