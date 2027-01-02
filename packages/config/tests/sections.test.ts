import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import { defaultThemePreset } from "../themes";
import {
  bannerBlockKinds,
  cardsBlockKinds,
  carouselBlockKinds,
  defaultSectionLayout,
  gridBlockKinds,
  listBlockKinds,
  sectionColumnCounts,
  sectionColumnMinimumPx,
  sectionColumnGapPx,
  sectionLayoutBlockKinds,
  sectionLayoutKinds,
  sectionNameMaxChars,
  sectionsMax,
  sectionNavLabelMaxChars,
  ungroupedBlocksLayout,
} from "../sections";

/**
 * T08.06 (CUS-06): the section container product values. The 20-section cap,
 * the shared three-pin budget and the confirmed `list` default are decided;
 * the section name and navigation label bounds are recorded as O-S8-07 in the
 * working decision log until an owner ruling fixes other numbers.
 *
 * T08.04 (CUS-04): the layout-kind compatibility vocabulary and the
 * grid/cards column bounds. The 624 px / 560 px behaviour in the binding
 * requirements is derived here — three columns at the default 12 px theme gap
 * need `3 * 200 + 2 * 12 = 624` px of container, and a 560 px container fits
 * at most two — so the arithmetic below recomputes the binding numbers from
 * the config values instead of asserting copied literals.
 */
describe("sections config (T08.06)", () => {
  it("holds the decided section caps and bounds", () => {
    expect(sectionsMax).toBe(20);
    expect(sectionNameMaxChars).toBe(60);
    expect(sectionNavLabelMaxChars).toBe(60);
    expect(sectionNameMaxChars).toBeLessThanOrEqual(limits.text.pageTitle * 2);
    expect(sectionsMax).toBeLessThan(limits.blocksPerPage);
  });

  it("keeps the confirmed layout vocabulary with list as both defaults", () => {
    expect(sectionLayoutKinds).toStrictEqual([
      "list",
      "grid",
      "cards",
      "carousel",
      "banner",
    ]);
    expect(defaultSectionLayout).toBe("list");
    expect(ungroupedBlocksLayout).toBe("list");
    expect(sectionLayoutKinds).toContain(defaultSectionLayout);
    expect(sectionLayoutKinds).toContain(ungroupedBlocksLayout);
  });
});

describe("sections config — layout kinds (T08.04)", () => {
  it("maps every layout kind to the blocks it accepts", () => {
    expect(listBlockKinds).toStrictEqual([
      "link",
      "header",
      "text",
      "divider",
      "image",
      "social-icons",
      "video",
      "music",
    ]);
    expect(gridBlockKinds).toStrictEqual(["link", "image"]);
    expect(cardsBlockKinds).toStrictEqual(["link", "image"]);
    expect(carouselBlockKinds).toStrictEqual(["link", "image"]);
    expect(bannerBlockKinds).toStrictEqual(["image", "text"]);
    expect(sectionLayoutBlockKinds).toStrictEqual({
      list: listBlockKinds,
      grid: gridBlockKinds,
      cards: cardsBlockKinds,
      carousel: carouselBlockKinds,
      banner: bannerBlockKinds,
    });
  });

  it("keeps the grid and cards column bounds decided by this ticket", () => {
    expect(sectionColumnCounts).toStrictEqual({
      grid: { default: 2, max: 3 },
      cards: { default: 2, max: 3 },
    });
    for (const kind of ["grid", "cards"] as const) {
      const counts = sectionColumnCounts[kind];
      expect(counts.default).toBeLessThan(counts.max);
      expect(counts.default).toBeGreaterThanOrEqual(1);
    }
  });

  it("holds the 200 px minimum track and derives the binding breakpoints", () => {
    expect(sectionColumnMinimumPx).toBe(200);
    expect(sectionColumnGapPx).toBe(defaultThemePreset.light.controls.blockGap);
    // Binding numbers recomputed from the config values (not literals):
    // three columns at the configured gap need 3 * 200 + 2 * 12 = 624 px;
    // 560 px fits two columns (2 * 200 + 1 * 12 = 412 px) but not three.
    expect(widthForColumns(3)).toBe(624);
    expect(widthForColumns(2)).toBeLessThanOrEqual(560);
    expect(widthForColumns(3)).toBeGreaterThan(560);
  });
});

/** The container width `count` minimum tracks need at the configured gap. */
function widthForColumns(count: number): number {
  return count * sectionColumnMinimumPx + (count - 1) * sectionColumnGapPx;
}
