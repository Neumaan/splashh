export { RESERVED_SLUGS, validateSlug } from "./lib/slug";
export type { SlugRejectionReason, SlugValidation } from "./lib/types";

/**
 * Only routes whose files exist are declared (D79, N3). The map grows with the
 * filesystem: the API routes below are mounted by `apps/api` (Spec 3).
 */
export const declaredPaths = {
  marketing: { home: "/" },
  app: { home: "/" },
  api: {
    health: "/health",
    rpc: "/api/rpc",
    inngest: "/api/inngest",
    dodoWebhook: "/api/webhooks/dodo",
    resendWebhook: "/api/webhooks/resend",
  },
} as const;

/** Typed builders by surface; no component ever writes a path literal. */
export const routes = {
  marketing: {
    home: () => declaredPaths.marketing.home,
  },
  app: {
    home: () => declaredPaths.app.home,
  },
  api: {
    health: () => declaredPaths.api.health,
    rpc: () => declaredPaths.api.rpc,
    inngest: () => declaredPaths.api.inngest,
    dodoWebhook: () => declaredPaths.api.dodoWebhook,
    resendWebhook: () => declaredPaths.api.resendWebhook,
  },
  public: {
    /** The `@` prefix is fixed; a slug never includes it (D95, D96). */
    creator: (slug: string) => `/@${slug}`,
    shortLink: (code: string) => `/l/${code}`,
  },
} as const;
