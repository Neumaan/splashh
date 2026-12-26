export {
  RESERVED_SLUGS,
  SLUG_MAX_LENGTH,
  SLUG_MIN_LENGTH,
  validateSlug,
} from "./lib/slug";
export type { SlugRejectionReason, SlugValidation } from "./lib/types";

/**
 * Only routes whose files exist are declared (D79, N3). The map grows with the
 * filesystem: the API routes below are mounted by `apps/api` (Specs 3–4).
 */
export const declaredPaths = {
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
} as const;

/** Typed builders by surface; no component ever writes a path literal. */
export const routes = {
  marketing: {
    home: () => declaredPaths.marketing.home,
    profilePattern: () => declaredPaths.marketing.profile,
    profile: (slug: string) =>
      declaredPaths.marketing.profile.replace("{slug}", slug),
    report: (slug?: string) =>
      slug === undefined
        ? declaredPaths.marketing.report
        : `${declaredPaths.marketing.report}?${new URLSearchParams({ slug }).toString()}`,
  },
  app: {
    home: () => declaredPaths.app.home,
    signIn: () => declaredPaths.app.signIn,
    signUp: () => declaredPaths.app.signUp,
    forgotPassword: () => declaredPaths.app.forgotPassword,
    resetPassword: () => declaredPaths.app.resetPassword,
    consent: () => declaredPaths.app.consent,
    reactivate: () => declaredPaths.app.reactivate,
    onboarding: () => declaredPaths.app.onboarding,
    settings: () => declaredPaths.app.settings,
    pages: () => declaredPaths.app.pages,
    pageEditor: (pageId: string) => `${declaredPaths.app.pages}/${pageId}/edit`,
    pageEditorPattern: () => `${declaredPaths.app.pages}/:pageId/edit`,
    media: () => declaredPaths.app.media,
  },
  api: {
    health: () => declaredPaths.api.health,
    rpc: () => declaredPaths.api.rpc,
    auth: () => declaredPaths.api.auth,
    inngest: () => declaredPaths.api.inngest,
    dodoWebhook: () => declaredPaths.api.dodoWebhook,
    resendWebhook: () => declaredPaths.api.resendWebhook,
    publicPage: () => declaredPaths.api.publicPage,
    publicPageViews: () => declaredPaths.api.publicPageViews,
    publicReports: () => declaredPaths.api.publicReports,
    publicReportToken: () => declaredPaths.api.publicReportToken,
  },
  public: {
    /** The `@` prefix is fixed; a slug never includes it (D95, D96). */
    creator: (slug: string) => `/@${slug}`,
    media: (assetId: string) => `/media/${assetId}`,
    shortLink: (code: string) => `/l/${code}`,
  },
} as const;

