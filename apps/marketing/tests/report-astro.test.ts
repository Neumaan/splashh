// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { build } from "astro";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Build/artifact contract for the T07.06 report page fixture: the production
 * ReportPage component renders a zero-script native form with the strict
 * snapshot/challenge fields, configured categories and limits, and explicit
 * no-form not-found/unavailable states.
 */

const FIXTURE_ROOT = fileURLToPath(
  new URL("./fixtures/report/", import.meta.url),
);
const FIXTURE_DIST = join(FIXTURE_ROOT, "dist");
const BUILD_TIMEOUT_MS = 120_000;

function readState(state: string): string {
  return readFileSync(join(FIXTURE_DIST, state, "index.html"), "utf8");
}

let okHtml = "";
let notFoundHtml = "";
let unavailableHtml = "";

beforeAll(async () => {
  await build({ root: FIXTURE_ROOT, logLevel: "silent" });
  okHtml = readState("ok");
  notFoundHtml = readState("not-found");
  unavailableHtml = readState("unavailable");
}, BUILD_TIMEOUT_MS);

describe("built report page fixture", () => {
  it("renders the native zero-script report form with strict fields", () => {
    expect(okHtml).not.toMatch(/<script\b/iu);
    expect(okHtml).toContain("data-report-form");
    expect(okHtml).toContain('method="post"');
    expect(okHtml).toContain(
      `action="${site.urls.api}${routes.api.publicReports()}"`,
    );
    expect(okHtml).toContain('name="slug" value="asha"');
    expect(okHtml).toContain(
      'name="revisionId" value="01980200-0000-7000-8000-0000000000aa"',
    );
    expect(okHtml).toContain(
      'name="submissionToken" value="fixture-submission-token"',
    );
    expect(okHtml).toContain('name="timingToken" value="fixture-timing-token"');
    expect(okHtml).toContain(`name="${limits.abuseReports.honeypotField}"`);
    expect(okHtml).toContain('name="target"');
    expect(okHtml).toContain(">Whole page</option>");
    expect(okHtml).toContain(">Link 1</option>");
    expect(okHtml).toContain(">Block 1</option>");
    expect(okHtml).toContain('name="category"');
    for (const label of [
      "Phishing or malware",
      "Scam or spam",
      "Impersonation",
      "Harassment",
      "Prohibited content",
      "Other",
    ]) {
      expect(okHtml).toContain(`>${label}</option>`);
    }
    expect(okHtml).toContain(
      `maxlength="${limits.abuseReports.detailsMaxChars}"`,
    );
    expect(okHtml).toContain('name="reportedDestination"');
    expect(okHtml).toContain(
      `maxlength="${limits.abuseReports.reportedDestinationMaxChars}"`,
    );
    expect(okHtml).toContain('name="followUpRef"');
    expect(okHtml).toContain(
      `maxlength="${limits.abuseReports.followUpRefMaxChars}"`,
    );
    expect(okHtml).toContain(`maxlength="${limits.auth.emailMaxChars}"`);
    expect(okHtml).toContain(
      `${limits.abuseReports.followUpWindowHours} hours`,
    );
    expect(okHtml).toContain("Use this form to report prohibited content");
    expect(okHtml).not.toContain("Information is currently unavailable.");
  });

  it("renders explicit no-form not-found and unavailable states", () => {
    expect(notFoundHtml).not.toContain("<form");
    expect(notFoundHtml).not.toContain("data-report-form");
    expect(notFoundHtml).not.toMatch(/<script\b/iu);
    expect(notFoundHtml).toContain("Page not found");
    expect(notFoundHtml).toContain("no longer available");

    expect(unavailableHtml).not.toContain("<form");
    expect(unavailableHtml).not.toContain("data-report-form");
    expect(unavailableHtml).not.toMatch(/<script\b/iu);
    expect(unavailableHtml).toContain("Reporting unavailable");
    expect(unavailableHtml).toContain("temporarily unavailable");
  });

  it("marks the page noindex and links back home from unavailable states", () => {
    for (const html of [okHtml, notFoundHtml, unavailableHtml]) {
      expect(html).toContain('name="robots" content="noindex, nofollow"');
    }
    expect(notFoundHtml).toContain(`href="${routes.marketing.home()}"`);
    expect(unavailableHtml).toContain(`href="${routes.marketing.home()}"`);
  });
});
