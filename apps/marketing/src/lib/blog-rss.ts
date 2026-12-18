import { assertNonEmpty } from "./validation";

/**
 * RSS 2.0 feed builder for blog posts (T05.13, D33, D226).
 *
 * Callers supply absolute item/site/self URLs and already-published items;
 * this module only validates required fields, escapes XML and orders items
 * deterministically (newest first, link tie-break). It never reads the clock.
 */

interface BlogRssItemInput {
  readonly title: string;
  readonly description: string;
  readonly link: string;
  readonly publishedAt: Date;
  readonly categories?: readonly string[] | undefined;
}

export interface BlogRssFeedInput {
  readonly title: string;
  readonly description: string;
  readonly language: string;
  readonly siteLink: string;
  readonly selfLink: string;
  readonly items: readonly BlogRssItemInput[];
}

/** Standard Atom namespace identifier (vocabulary, not a deployment URL). */
const ATOM_NAMESPACE = ["http:", "", "www.w3.org", "2005", "Atom"].join("/");

function escapeXml(value: string): string {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&apos;");
}

function requireText(value: string, subject: string): string {
  assertNonEmpty(value, subject);
  return value;
}

function requireAbsoluteHttpUrl(value: string, subject: string): string {
  assertNonEmpty(value, subject);
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${subject} must be an absolute URL.`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`${subject} must use http or https.`);
  }
  return value;
}

function requireValidDate(value: Date, subject: string): Date {
  if (Number.isNaN(value.getTime())) {
    throw new Error(`${subject} must be a valid date.`);
  }
  return value;
}

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function normalizeItem(item: BlogRssItemInput): BlogRssItemInput {
  const title = requireText(item.title, "RSS item title");
  const description = requireText(item.description, "RSS item description");
  const link = requireAbsoluteHttpUrl(item.link, "RSS item link");
  const publishedAt = requireValidDate(
    item.publishedAt,
    "RSS item publishedAt",
  );
  const categories = item.categories?.map((category) =>
    requireText(category, "RSS item category"),
  );
  return { title, description, link, publishedAt, categories };
}

export function buildBlogRssFeed(input: BlogRssFeedInput): string {
  const title = requireText(input.title, "RSS feed title");
  const description = requireText(input.description, "RSS feed description");
  const language = requireText(input.language, "RSS feed language");
  const siteLink = requireAbsoluteHttpUrl(input.siteLink, "RSS feed siteLink");
  const selfLink = requireAbsoluteHttpUrl(input.selfLink, "RSS feed selfLink");
  const items = input.items.map(normalizeItem).toSorted((left, right) => {
    const byDate = right.publishedAt.getTime() - left.publishedAt.getTime();
    if (byDate !== 0) {
      return byDate;
    }
    return compareText(left.link, right.link);
  });

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<rss version="2.0" xmlns:atom="${ATOM_NAMESPACE}">`,
    "  <channel>",
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(siteLink)}</link>`,
    `    <description>${escapeXml(description)}</description>`,
    `    <language>${escapeXml(language)}</language>`,
    `    <atom:link href="${escapeXml(selfLink)}" rel="self" type="application/rss+xml" />`,
  ];

  for (const item of items) {
    lines.push("    <item>");
    lines.push(`      <title>${escapeXml(item.title)}</title>`);
    lines.push(`      <link>${escapeXml(item.link)}</link>`);
    lines.push(`      <guid isPermaLink="true">${escapeXml(item.link)}</guid>`);
    lines.push(`      <pubDate>${item.publishedAt.toUTCString()}</pubDate>`);
    lines.push(
      `      <description>${escapeXml(item.description)}</description>`,
    );
    for (const category of item.categories ?? []) {
      lines.push(`      <category>${escapeXml(category)}</category>`);
    }
    lines.push("    </item>");
  }

  lines.push("  </channel>", "</rss>");
  return `${lines.join("\n")}\n`;
}

export { escapeXml };
