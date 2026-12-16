import { site } from "@saas/config/site";

import { assertBrowserDsn } from "./src/observability/sentry-guard";

function readMetaContent(name: string): string | undefined {
  if (typeof document === "undefined") {
    return undefined;
  }
  const value = document
    .querySelector(`meta[name="${name}"]`)
    ?.getAttribute("content")
    ?.trim();
  return value !== undefined && value.length > 0 ? value : undefined;
}

/**
 * Production marketing deployments must configure PUBLIC_SENTRY_DSN, while a
 * localhost preview of the same build keeps monitoring optional. Checking the
 * validated DSN before loading the envelope sender keeps zero-DSN cold builds
 * tiny and keeps full production cold loads well inside the 20 KiB JS budget (D223).
 */
export function startMarketingBrowserSentry(): void {
  const deployed =
    import.meta.env.PROD &&
    typeof window !== "undefined" &&
    window.location.hostname === new URL(site.urls.marketing).hostname;
  const dsn = assertBrowserDsn(readMetaContent("public-sentry-dsn"), deployed);
  if (dsn === undefined) {
    return;
  }

  const release = readMetaContent("public-sentry-release");
  const environment = import.meta.env.PROD ? "production" : "development";
  void import("./src/observability/sentry-browser").then(
    ({ attachBrowserSentry }) => {
      attachBrowserSentry({ dsn, release, environment, required: deployed });
      return undefined;
    },
  );
}
