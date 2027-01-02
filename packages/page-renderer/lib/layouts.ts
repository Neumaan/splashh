import {
  sectionColumnGapPx,
  sectionColumnMinimumPx,
  sectionColumnCounts,
} from "@saas/config/sections";

/**
 * T08.04 layout-kind helpers (CUS-04): the pure column-fitting arithmetic
 * the stylesheet's container queries need and the renderer's column-count
 * resolution. Grid/cards offer two (default) or three columns, and the fit
 * drops to fewer columns when the actual container cannot hold
 * `columns * minimum + (columns - 1) * gap` pixels — three columns at the
 * default 12 px gap need 624 px, and a 560 px container fits two.
 */

/** The largest column count any layout offers (from the config bounds). */
const MAX_SECTION_COLUMNS = Math.max(
  ...(["grid", "cards"] as const).map(
    (layout) => sectionColumnCounts[layout].max,
  ),
);

/**
 * The number of `columns` that fit a `containerPx`-wide container with the
 * configured gap, never more than requested and never fewer than one: the
 * smallest `n <= requested` with `n * minimum + (n - 1) * gap <= container`.
 * A single column may shrink on narrow screens, so one column always fits.
 */
export function fitSectionColumns(
  requested: number,
  containerPx: number,
): number {
  for (
    let columns = Math.max(1, Math.min(requested, MAX_SECTION_COLUMNS));
    ;
    columns -= 1
  ) {
    if (columns <= 1) {
      return 1;
    }
    const needed =
      columns * sectionColumnMinimumPx + (columns - 1) * sectionColumnGapPx;
    if (needed <= containerPx) {
      return columns;
    }
  }
}

/** The container width at which `columns` tracks first fit, in px. */
export function sectionColumnsWidth(columns: number): number {
  return columns * sectionColumnMinimumPx + (columns - 1) * sectionColumnGapPx;
}
