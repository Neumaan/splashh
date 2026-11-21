export { RESERVED_SLUGS, validateSlug } from "./lib/slug";
export type { SlugRejectionReason, SlugValidation } from "./lib/types";

/**
 * Only routes whose files exist are declared (D79, N3). The map grows with the
 * filesystem: API routes arrive with Spec 3, not before.
 */
export const declaredPaths = {
  marketing: { home: "/" },
  app: { home: "/" },
  api: {},
} as const;

/** Typed builders by surface; no component ever writes a path literal. */
export const routes = {
  marketing: {
    home: () => declaredPaths.marketing.home,
  },
  app: {
    home: () => declaredPaths.app.home,
  },
  api: {},
  public: {
    /** The `@` prefix is fixed; a slug never includes it (D95, D96). */
    creator: (slug: string) => `/@${slug}`,
    shortLink: (code: string) => `/l/${code}`,
  },
} as const;
