/**
 * One set of security headers, two places that emit them: static responses on
 * Workers get them from `_headers`, and the API gets the same set from
 * `@fastify/helmet`. Keeping the values here is what stops the two from
 * drifting; a header that exists in only one place is worse than none.
 *
 * Header names are case-insensitive on the wire, but the spec fixes the
 * canonical casing, so these are written exactly as a reviewer would expect to
 * see them in a response dump.
 */
export const securityHeaders = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
} as const satisfies Readonly<Record<string, string>>;

type ContentSecurityPolicyOptions = {
  /** The API origin this surface is allowed to call, for example `https://api.example.com`. */
  apiOrigin: string;
  /**
   * Exact frame origins a surface may embed once its feature gate allows it
   * (D236 scoped `frame-src`). Omitted while no frame is permitted.
   */
  frameSources?: readonly string[] | undefined;
};

/**
 * The policy for HTML surfaces only — the marketing site and the SPA. The API
 * returns JSON and needs none.
 *
 * `style-src` carries `'unsafe-inline'` because Astro inlines critical and
 * scoped CSS. That is not licence to add it to `script-src`: creator pages ship
 * zero JS, so inline scripts stay disallowed. `img-src https:` is deliberate;
 * avatars and unfurled images are remote. `frame-src` is emitted only when the
 * caller supplies exact frame origins, so a surface without an activated embed
 * keeps the eight-directive policy.
 */
export function contentSecurityPolicy(
  options: ContentSecurityPolicyOptions,
): string {
  const directives = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    `connect-src 'self' ${options.apiOrigin}`,
  ];
  if (options.frameSources !== undefined && options.frameSources.length > 0) {
    directives.push(`frame-src ${options.frameSources.join(" ")}`);
  }
  directives.push(
    "frame-ancestors 'self'",
    "base-uri 'none'",
    "form-action 'self'",
  );
  return directives.join("; ");
}
