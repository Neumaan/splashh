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
 *
 * T08.04 (CUS-04) adds the layout-kind policy this ticket owns: the
 * per-kind block compatibility vocabulary (list supports every shipped
 * block; grid/cards/carousel support Link and Image only; banner contains
 * exactly one Image or Text block), and the grid/cards column bounds — two
 * columns by default, three at most, with minimum 200 px tracks fitted to
 * the actual container width and the configured gap (three columns at the
 * default 12 px gap need 624 px; 560 px fits two). The column gap follows
 * the default preset's block gap so the derived 624/560 breakpoints stay
 * honest when a preset changes.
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

// --- layout-kind policy (T08.04, CUS-04) ------------------------------------

/**
 * The shipped M1 block kinds (D229 catalog) as this package needs them for
 * layout compatibility. The contract owns the authoritative enum
 * (`blockTypeNames` in `@saas/api-contract`); this leaf copy exists because
 * `@saas/config` may not import it, and `tests/sections.test.ts` pins the
 * two lists against each other through `sectionLayoutBlockKinds.list`.
 */
export const sectionBlockKindNames = [
  "link",
  "header",
  "text",
  "divider",
  "image",
  "social-icons",
  "video",
  "music",
] as const;
export type SectionBlockKind = (typeof sectionBlockKindNames)[number];

/** Every shipped block kind the list layout accepts. */
export const listBlockKinds: readonly SectionBlockKind[] = [
  ...sectionBlockKindNames,
];

/** Grid supports Link and Image blocks only (T08.04 binding text). */
export const gridBlockKinds: readonly SectionBlockKind[] = ["link", "image"];

/** Cards supports Link and Image blocks only (T08.04 binding text). */
export const cardsBlockKinds: readonly SectionBlockKind[] = ["link", "image"];

/** Carousel supports Link and Image blocks only (T08.04 binding text). */
export const carouselBlockKinds: readonly SectionBlockKind[] = [
  "link",
  "image",
];

/** Banner contains exactly one Image or Text block (T08.04 binding text). */
export const bannerBlockKinds: readonly SectionBlockKind[] = ["image", "text"];

/** The per-kind accepted block vocabulary, shared by contract and editor. */
export const sectionLayoutBlockKinds = {
  list: listBlockKinds,
  grid: gridBlockKinds,
  cards: cardsBlockKinds,
  carousel: carouselBlockKinds,
  banner: bannerBlockKinds,
} as const satisfies Record<SectionLayoutKind, readonly SectionBlockKind[]>;

/** The grid/cards column-count bounds: two default, three maximum. */
export const sectionColumnCounts = {
  grid: { default: 2, max: 3 },
  cards: { default: 2, max: 3 },
} as const satisfies Record<"grid" | "cards", { default: number; max: number }>;

/** Minimum fitted column track width in px (200, T08.04 binding text). */
export const sectionColumnMinimumPx = 200;

/**
 * The configured gap the column fit uses. It follows the default preset's
 * block gap so `3 * 200 + 2 * gap = 624` stays the binding number for three
 * columns and a 560 px container still fits exactly two.
 */
export { defaultThemePresetBlockGap as sectionColumnGapPx } from "./themes";
