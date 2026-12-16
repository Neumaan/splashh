import { gzipSync } from "node:zlib";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const SMALL_WIDTH = 320;
export const MOBILE_WIDTH = 360;
export const TABLET_WIDTH = 768;
export const DESKTOP_WIDTH = 1280;
export const VIEWPORT_HEIGHT = 800;
export const REFLOW_WIDTHS = [
  SMALL_WIDTH,
  MOBILE_WIDTH,
  TABLET_WIDTH,
  DESKTOP_WIDTH,
] as const;
export const MIN_TARGET_PX = 44;
export const DOUBLED_TEXT_SCALE = 2;
export const TEXT_SCALES = [1, DOUBLED_TEXT_SCALE] as const;
export const PERCENT_SCALE = 100;
export const MATRIX_TIMEOUT_MS = 90_000;
export const GZIP_LEVEL = 9;
export const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;
const MARKETING_CONTROL_SELECTOR = "header a, summary, main a, footer a";

export interface ColdRouteResources {
  readonly bytes: { script: number; stylesheet: number; font: number };
  readonly graph: { url: string; kind: string; bytes: number }[];
  readonly failures: string[];
}

export async function applyComputedTextScale(
  page: Page,
  selector: string,
  factor: number,
  verifyDoubled = false,
): Promise<void> {
  // Doubled computed text is a simulation; actual browser zoom and
  // browser text-resizing acceptance still require release evidence.
  const sizes = await page.locator(selector).evaluateAll((elements, scale) => {
    const metrics = elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        font: Number.parseFloat(style.fontSize),
        line: Number.parseFloat(style.lineHeight),
      };
    });
    return elements.map((element, index) => {
      const metric = metrics[index];
      if (!(element instanceof HTMLElement) || metric === undefined) {
        throw new Error("Missing text metrics");
      }
      element.style.fontSize = `${String(metric.font * scale)}px`;
      if (Number.isFinite(metric.line)) {
        element.style.lineHeight = `${String(metric.line * scale)}px`;
      }
      return {
        before: metric.font,
        after: Number.parseFloat(getComputedStyle(element).fontSize),
      };
    });
  }, factor);
  if (verifyDoubled) {
    for (const size of sizes) {
      expect(size.after).toBe(size.before * factor);
    }
  }
}

export async function resetInlineTextScale(
  page: Page,
  selector: string,
): Promise<void> {
  await page.locator(selector).evaluateAll((elements) => {
    for (const element of elements) {
      if (element instanceof HTMLElement) {
        element.style.removeProperty("font-size");
        element.style.removeProperty("line-height");
      }
    }
  });
}

export async function expectNoReflowOverflow(
  page: Page,
  controlSelector: string,
  contextLabel: string,
): Promise<void> {
  const overflow = await page.evaluate((selector) => {
    const viewport = document.documentElement.clientWidth;
    return {
      page: document.documentElement.scrollWidth > viewport,
      controls: [...document.querySelectorAll(selector)]
        .filter((element) => {
          const bounds = element.getBoundingClientRect();
          return (
            bounds.width > 0 &&
            (bounds.left < 0 ||
              bounds.right > viewport ||
              element.scrollWidth > element.clientWidth)
          );
        })
        .map((element) => element.textContent?.trim()),
    };
  }, controlSelector);
  expect(overflow, contextLabel).toEqual({ page: false, controls: [] });
}

export async function expectZeroAxeViolations(page: Page): Promise<void> {
  const axe = await new AxeBuilder({ page }).withTags([...WCAG_TAGS]).analyze();
  expect(axe.violations).toEqual([]);
}

/** Shared 320/360/768/1280 reflow + axe matrix for marketing templates. */
export async function checkViewportReflowAndAxe(
  page: Page,
  width: number,
  textSelector: string,
  controlSelector: string = MARKETING_CONTROL_SELECTOR,
): Promise<void> {
  await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
  for (const scale of TEXT_SCALES) {
    await applyComputedTextScale(page, textSelector, scale);
    await expectNoReflowOverflow(
      page,
      controlSelector,
      `${String(width)}px at ${String(scale * PERCENT_SCALE)}% text`,
    );
    await resetInlineTextScale(page, "[style]");
  }
  if (width === SMALL_WIDTH || width === DESKTOP_WIDTH) {
    await expectZeroAxeViolations(page);
  }
}

export async function collectColdRouteResources(
  page: Page,
  url: string,
  includeInlineScripts: boolean,
): Promise<ColdRouteResources> {
  const bytes = { script: 0, stylesheet: 0, font: 0 };
  const graph: { url: string; kind: string; bytes: number }[] = [];
  const reads: Promise<void>[] = [];
  const failures: string[] = [];

  page.on("requestfailed", (request) => failures.push(request.url()));
  page.on("response", (response) => {
    if (!response.ok()) failures.push(response.url());
    const resource = response.request().resourceType();
    const mime = response.headers()["content-type"] ?? "";
    // A modulepreload may be classified as "other"; count it as JavaScript.
    const kind = /javascript/u.test(mime) ? "script" : resource;
    if (kind !== "script" && kind !== "stylesheet" && kind !== "font") return;
    reads.push(
      (async () => {
        const body = await response.body();
        const size =
          kind === "font"
            ? body.byteLength
            : gzipSync(body, { level: GZIP_LEVEL }).byteLength;
        bytes[kind] += size;
        graph.push({ url: response.url(), kind, bytes: size });
      })(),
    );
  });

  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await Promise.all(reads);

  if (includeInlineScripts) {
    const inline = await page
      .locator("script:not([src])")
      .evaluateAll((scripts) =>
        scripts
          .filter(
            (script) => script.getAttribute("type") !== "application/ld+json",
          )
          .map((script) => script.textContent ?? "")
          .join("\n"),
      );
    if (inline.length > 0) {
      bytes.script += gzipSync(inline, { level: GZIP_LEVEL }).byteLength;
    }
  }

  return { bytes, graph, failures };
}
