/**
 * Section container policy (T08.06, CUS-06, confirmed Spec 8 design).
 *
 * One level of named top-level sections groups the shipped blocks; at most
 * `sectionsMax` sections exist and every section container plus every child
 * block counts toward the existing `limits.blocksPerPage` block cap. The
 * layout vocabulary is the confirmed set (list, grid, cards, carousel,
 * banner): T08.06 owns only the container representation and carries the
 * per-section layout slot with the confirmed default `list`; T08.04 owns the
 * layout kinds' rendering, so no app or package renders a non-list layout
 * before that ticket ships. The page-level default for ungrouped blocks is
 * `ungroupedBlocksLayout`.
 *
 * The section name and navigation label bounds (60 characters each) have no
 * owner-approved number; they reuse the scale of the dashboard page title
 * cap and are recorded as O-S8-07 in the working decision log.
 */

/** The confirmed layout kinds a section may choose (T08.04 owns rendering). */
export const sectionLayoutKinds = [
  "list",
  "grid",
  "cards",
  "carousel",
  "banner",
] as const;
export type SectionLayoutKind = (typeof sectionLayoutKinds)[number];

/** The confirmed default layout for every section (T08.06/T08.04 handoff). */
export const defaultSectionLayout = "list" as const satisfies SectionLayoutKind;

/** The page-level default layout that governs ungrouped blocks. */
export const ungroupedBlocksLayout =
  "list" as const satisfies SectionLayoutKind;

/** At most this many named top-level sections per page. */
export const sectionsMax = 20;

/** Creator-facing section name bound (O-S8-07 open item). */
export const sectionNameMaxChars = 60;

/** Public in-flow navigation label bound (O-S8-07 open item). */
export const sectionNavLabelMaxChars = 60;
