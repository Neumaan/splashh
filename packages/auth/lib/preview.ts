/**
 * D30: `workers.dev` and `onrender.com` are public suffixes, so a cookie set
 * by the preview API is not sent to the preview app. Previews authenticate with
 * a bearer token instead. That token must never be enabled on a custom domain.
 *
 * Matching is on a label boundary: `evilworkers.dev` and
 * `app.workers.dev.example.com` are not preview hosts.
 */
const PREVIEW_SUFFIXES = [".workers.dev", ".onrender.com"] as const;

export function isPreviewHost(hostname: string): boolean {
  if (hostname.trim() !== hostname) {
    return false;
  }
  const normalised = hostname.toLowerCase().replace(/\.$/, "");
  return PREVIEW_SUFFIXES.some((suffix) => normalised.endsWith(suffix));
}
