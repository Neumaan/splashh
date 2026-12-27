import {
  publicPageSlugSchema,
  publicReportTokenSchema,
  type PublicPageSnapshot,
  type PublicReportToken,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { safeFetch } from "@saas/errors";

import { marketingTranslator, type MarketingMessageKey } from "./i18n";
import {
  loadPublicProfileSnapshot,
  profileUnavailableHeaders,
  type ProfileFetcher,
  type ProfileFetchResponse,
} from "./profile";

type AbuseReportCategory = (typeof limits.abuseReports.categories)[number];

export const REPORT_CATEGORY_KEYS = {
  "phishing-malware": "report.categories.phishingMalware",
  "scam-spam": "report.categories.scamSpam",
  impersonation: "report.categories.impersonation",
  harassment: "report.categories.harassment",
  "prohibited-content": "report.categories.prohibitedContent",
  other: "report.categories.other",
} as const satisfies Record<AbuseReportCategory, MarketingMessageKey>;

export interface ReportCategoryOption {
  readonly value: AbuseReportCategory;
  readonly label: string;
}

export function reportCategoryOptions(): readonly ReportCategoryOption[] {
  return limits.abuseReports.categories.map((value) => ({
    value,
    label: marketingTranslator.format(REPORT_CATEGORY_KEYS[value]),
  }));
}

export function publicReportEndpoint(apiOrigin: string): string {
  return `${apiOrigin.replace(/\/+$/u, "")}${routes.api.publicReports()}`;
}

export function publicReportTokenUrl(apiOrigin: string, slug: string): string {
  const origin = apiOrigin.replace(/\/+$/u, "");
  const query = new URLSearchParams({ slug }).toString();
  return `${origin}${routes.api.publicReportToken()}?${query}`;
}

export function reportTargetOptions(
  blocks: readonly { readonly id: string; readonly type: string }[],
): readonly { readonly value: string; readonly label: string }[] {
  const options: { value: string; label: string }[] = [
    {
      value: "page",
      label: marketingTranslator.format("report.targetPage"),
    },
  ];
  let blockNumber = 0;
  let linkNumber = 0;
  for (const block of blocks) {
    if (block.type === "link") {
      linkNumber += 1;
      options.push({
        value: `link:${block.id}`,
        label: marketingTranslator.format("report.targetLink", {
          number: linkNumber,
        }),
      });
    } else {
      blockNumber += 1;
      options.push({
        value: `block:${block.id}`,
        label: marketingTranslator.format("report.targetBlock", {
          number: blockNumber,
        }),
      });
    }
  }
  return options;
}

const defaultFetcher: ProfileFetcher = {
  get: (url) =>
    safeFetch.get(url, {
      throwHttpErrors: false,
    }),
};

export type ReportTokenResult =
  | { readonly status: "ok"; readonly token: PublicReportToken }
  | { readonly status: "not-found" }
  | { readonly status: "unavailable" };

const NOT_FOUND_STATUS = 404;

/**
 * Reads the server-minted native form challenge (submission + timing token,
 * honeypot field name, category/details/follow-up bounds) through the public
 * API. A malformed or unreachable challenge defers intake: the report page
 * renders no form rather than a form that cannot submit.
 */
export async function loadReportToken(
  apiOrigin: string,
  rawSlug: string,
  fetcher: ProfileFetcher = defaultFetcher,
): Promise<ReportTokenResult> {
  const slugResult = publicPageSlugSchema.safeParse(rawSlug);
  if (!slugResult.success || slugResult.data !== rawSlug) {
    return { status: "not-found" };
  }
  let response: ProfileFetchResponse;
  try {
    response = await fetcher.get(
      publicReportTokenUrl(apiOrigin, slugResult.data),
    );
  } catch {
    return { status: "unavailable" };
  }
  if (response.status === NOT_FOUND_STATUS) {
    return { status: "not-found" };
  }
  if (!response.ok) {
    return { status: "unavailable" };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "unavailable" };
  }
  const parsed = publicReportTokenSchema.safeParse(payload);
  if (!parsed.success) {
    return { status: "unavailable" };
  }
  return { status: "ok", token: parsed.data };
}

export type ReportPageResult =
  | {
      readonly status: "ok";
      readonly snapshot: PublicPageSnapshot;
      readonly token: PublicReportToken;
    }
  | { readonly status: "not-found" }
  | { readonly status: "unavailable" };

export interface ReportPageResolution {
  readonly result: ReportPageResult;
  readonly httpStatus: number;
  readonly headers: Readonly<Record<string, string>>;
}

export const REPORT_HTTP_OK = 200;
export const REPORT_HTTP_NOT_FOUND = 404;
export const REPORT_HTTP_SERVICE_UNAVAILABLE = 503;

/**
 * Resolves one `/report` request: strict public snapshot, then the server
 * challenge. Missing pages and unavailable intake stay distinct; the form is
 * only rendered when both the public snapshot and operator-backed intake exist.
 */
function notFoundResolution(
  headers: Readonly<Record<string, string>>,
): ReportPageResolution {
  return {
    result: { status: "not-found" },
    httpStatus: REPORT_HTTP_NOT_FOUND,
    headers,
  };
}

function unavailableResolution(
  headers: Readonly<Record<string, string>>,
): ReportPageResolution {
  return {
    result: { status: "unavailable" },
    httpStatus: REPORT_HTTP_SERVICE_UNAVAILABLE,
    headers,
  };
}

export async function resolveReportPage(input: {
  readonly apiOrigin: string;
  readonly slug: string;
  readonly fetcher?: ProfileFetcher | undefined;
}): Promise<ReportPageResolution> {
  const headers = profileUnavailableHeaders(input.apiOrigin);
  if (input.slug.length === 0) {
    return notFoundResolution(headers);
  }
  const snapshot = await loadPublicProfileSnapshot(
    input.apiOrigin,
    input.slug,
    input.fetcher,
  );
  if (snapshot.status === "not-found") {
    return notFoundResolution(headers);
  }
  if (snapshot.status === "unavailable") {
    return unavailableResolution(headers);
  }
  const token = await loadReportToken(
    input.apiOrigin,
    snapshot.snapshot.slug,
    input.fetcher,
  );
  if (token.status === "not-found") {
    return notFoundResolution(headers);
  }
  if (token.status === "unavailable") {
    return unavailableResolution(headers);
  }
  return {
    result: {
      status: "ok",
      snapshot: snapshot.snapshot,
      token: token.token,
    },
    httpStatus: REPORT_HTTP_OK,
    headers,
  };
}
