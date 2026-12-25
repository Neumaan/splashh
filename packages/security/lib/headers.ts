/**
 * Shared security headers and CSP policy now live in the dependency-free
 * `@saas/config` leaf (so `apps/marketing` can import them without crossing
 * into `@saas/security`). This entry re-exports them to preserve the existing
 * `@saas/security` surface.
 */
export { contentSecurityPolicy, securityHeaders } from "@saas/config/headers";
