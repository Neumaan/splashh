/**
 * Curated Link block visuals (D235, T06.05): the Phosphor icon keys a Link
 * block may show as its decorative visual instead of a ready uploaded
 * thumbnail. Product curation lives here so neither the contract nor a
 * component owns the allow-list; `@saas/ui/icons` supplies each icon and the
 * renderer maps every key exhaustively (checked by its tests).
 */
export const linkIconKeys = [
  "link",
  "globe",
  "envelope",
  "share-network",
  "calendar",
  "credit-card",
  "chart-bar",
  "file-text",
  "image",
  "users",
  "house",
  "question",
] as const;

export type LinkIconKey = (typeof linkIconKeys)[number];
