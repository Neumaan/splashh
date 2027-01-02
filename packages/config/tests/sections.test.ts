import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import {
  defaultSectionLayout,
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
