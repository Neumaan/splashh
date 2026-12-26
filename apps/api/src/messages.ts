import { site } from "@saas/config/site";
import {
  assertValidCatalog,
  createTranslator,
  type MessageKey,
  type Translator,
} from "@saas/i18n";

import enCatalog from "./messages/en.json";

type ApiCatalog = typeof enCatalog;
export type ApiMessageKey = MessageKey<ApiCatalog>;
export type ApiTranslator = Translator<ApiCatalog>;

assertValidCatalog(enCatalog);

/**
 * The API owns this English catalog for the native HTML report-form result
 * pages (T07.06). JSON clients keep the structured error envelope; native form
 * submissions receive accessible HTML whose text comes only from here.
 */
export const apiTranslator: ApiTranslator = createTranslator({
  englishCatalog: enCatalog,
  locale: site.languages.default,
  defaultLocale: site.languages.default,
  supportedLocales: site.languages.supported,
});

/** Escapes untrusted text before it enters an HTML result document. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&#39;");
}

export interface ReportResultDocument {
  readonly title: string;
  readonly heading: string;
  readonly message: string;
  readonly detailLabel?: string | undefined;
  readonly detailValue?: string | undefined;
  readonly detailNote?: string | undefined;
}

/**
 * Renders the minimal no-script HTML page returned to a native form POST. No
 * inline script, style or external resource is emitted, so the response keeps
 * the public-page script constraints.
 */
export function renderReportResultDocument(
  input: ReportResultDocument,
): string {
  const lang = escapeHtml(site.languages.default);
  const dir = escapeHtml(site.languages.direction);
  const title = escapeHtml(input.title);
  const heading = escapeHtml(input.heading);
  const message = escapeHtml(input.message);
  const home = escapeHtml(site.urls.marketing);
  const productName = escapeHtml(site.name);
  const backLabel = escapeHtml(
    apiTranslator.format("reportResult.backLabel", { productName }),
  );
  const detail =
    input.detailLabel === undefined || input.detailValue === undefined
      ? ""
      : `<p><strong>${escapeHtml(input.detailLabel)}</strong>: <code>${escapeHtml(input.detailValue)}</code></p>${
          input.detailNote === undefined
            ? ""
            : `<p>${escapeHtml(input.detailNote)}</p>`
        }`;
  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body>
<main>
<h1>${heading}</h1>
<p>${message}</p>
${detail}
<p><a href="${home}">${backLabel}</a></p>
</main>
</body>
</html>`;
}
