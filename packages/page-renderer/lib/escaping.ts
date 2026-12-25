/**
 * Explicit escaping layer for public creator content (Spec 7, T07.01).
 *
 * React's server renderer escapes text nodes and attribute values, so creator
 * text rendered through `PageRenderer` never becomes markup. This module adds
 * the two host-controlled sinks React does not cover: CSS custom-property
 * values injected from a future T08.01 theme document, and any host that needs
 * to interpolate a plain string into an HTML attribute. The rules are
 * deliberately allowlist-first: CSS values reject every character that could
 * end a declaration or open a function/URL, and HTML escapes all five special
 * characters.
 */

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtmlText(value: string): string {
  return value.replace(
    /[&<>"']/gu,
    (character) => HTML_ESCAPES[character] ?? "",
  );
}

const FORBIDDEN_CSS_VALUE = /[;{}<>()\\"'`\n\r\0]/u;
const MAX_THEME_VALUE_CHARS = 120;

/**
 * Returns a safe CSS custom-property value or `undefined` when the candidate
 * could break out of its declaration or reference a URL/function. The allowed
 * character set covers colours, lengths, font stacks and radius tokens.
 */
export function escapeCssCustomPropertyValue(
  value: string,
): string | undefined {
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_THEME_VALUE_CHARS ||
    FORBIDDEN_CSS_VALUE.test(trimmed)
  ) {
    return undefined;
  }
  return trimmed;
}
