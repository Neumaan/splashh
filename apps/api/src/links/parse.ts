import { load } from "cheerio";

/**
 * Pure metadata extraction for optional link previews (T07.04). Input HTML is
 * parsed with cheerio and reduced to bounded plain-text title plus a resolved
 * image URL. No markup from the page is ever returned to a client.
 */

export interface ParsedLinkMetadata {
  readonly title: string | null;
  readonly imageUrl: string | null;
}

const WHITESPACE_PATTERN = /\s+/gu;
// Control characters and replacement glyphs are stripped from fetched titles.
// oxlint-disable-next-line eslint/no-control-regex -- C0 controls must be removed from fetched metadata
const CONTROL_PATTERN = /[\u0000-\u001f\u007f\ufffd]/gu;
const META_SELECTOR = "meta";
const LINK_SELECTOR = "link";
const TITLE_SELECTOR = "title";

function normalizeText(raw: string, maxChars: number): string | null {
  const cleaned = raw
    .replace(CONTROL_PATTERN, " ")
    .replace(WHITESPACE_PATTERN, " ")
    .trim();
  if (cleaned.length === 0) {
    return null;
  }
  return cleaned.slice(0, maxChars).trim();
}

function attrValue(
  attributes: Readonly<Record<string, string>> | undefined,
  name: string,
): string | null {
  if (attributes === undefined) {
    return null;
  }
  for (const [key, value] of Object.entries(attributes)) {
    if (key.toLowerCase() === name) {
      return value;
    }
  }
  return null;
}

function findMeta(
  metas: readonly { readonly attributes: Readonly<Record<string, string>> }[],
  attribute: "property" | "name",
  value: string,
): string | null {
  const expected = value.toLowerCase();
  for (const meta of metas) {
    const key = attrValue(meta.attributes, attribute);
    if (key !== null && key.trim().toLowerCase() === expected) {
      const content = attrValue(meta.attributes, "content");
      if (content !== null && content.trim().length > 0) {
        return content;
      }
    }
  }
  return null;
}

function resolveImageUrl(raw: string | null, baseUrl: URL): string | null {
  if (raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

function isIconRel(rel: string | null): boolean {
  if (rel === null) {
    return false;
  }
  const tokens = rel
    .toLowerCase()
    .split(WHITESPACE_PATTERN)
    .filter((token) => token.length > 0);
  return tokens.includes("icon") || tokens.includes("apple-touch-icon");
}

function findFavicon(
  links: readonly { readonly attributes: Readonly<Record<string, string>> }[],
): string | null {
  for (const link of links) {
    if (!isIconRel(attrValue(link.attributes, "rel"))) {
      continue;
    }
    const href = attrValue(link.attributes, "href");
    if (href !== null && href.trim().length > 0) {
      return href;
    }
  }
  return null;
}

/**
 * Extracts the preview title in approved priority order: Open Graph title,
 * then the document `<title>`. Images prefer `og:image` (and `og:image:url`),
 * then the page favicon. Relative URLs resolve against the final response URL.
 */
export function parseLinkMetadata(
  html: string,
  baseUrl: URL,
  maxTitleChars: number,
): ParsedLinkMetadata {
  const $ = load(html);
  const metas: { readonly attributes: Readonly<Record<string, string>> }[] = [];
  $(META_SELECTOR).each((_index, element) => {
    metas.push({ attributes: element.attribs });
  });
  const links: { readonly attributes: Readonly<Record<string, string>> }[] = [];
  $(LINK_SELECTOR).each((_index, element) => {
    links.push({ attributes: element.attribs });
  });

  const ogTitle = findMeta(metas, "property", "og:title");
  const docTitle = $(TITLE_SELECTOR).first().text();
  const title =
    normalizeText(ogTitle ?? "", maxTitleChars) ??
    normalizeText(docTitle, maxTitleChars);

  const ogImage =
    findMeta(metas, "property", "og:image") ??
    findMeta(metas, "property", "og:image:url") ??
    findMeta(metas, "name", "og:image");
  const imageUrl =
    resolveImageUrl(ogImage, baseUrl) ??
    resolveImageUrl(findFavicon(links), baseUrl);

  return { title, imageUrl };
}
