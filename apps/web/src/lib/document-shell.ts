import { site } from "@saas/config/site";

/**
 * Rewrites the static HTML shell with the configured language and direction
 * before React mounts (D207, ADR 0013). The static `index.html` owns neither
 * value, so config remains the single source of truth.
 */
export function injectDocumentLanguage(html: string): string {
  return html.replace(
    /<html[^>]*>/u,
    `<html lang="${site.languages.default}" dir="${site.languages.direction}">`,
  );
}
