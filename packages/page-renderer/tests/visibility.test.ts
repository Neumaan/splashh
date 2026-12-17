import type { BlockPublish } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { renderableBlocks, visibleBlocks } from "../index";
import { PUBLISHED_BLOCKS, SAFE_DRAFT_DOCUMENT } from "./fixtures.ts";

/**
 * Behaviours under test — the D237 visibility seam v1 (T06.04):
 *
 * - `renderableBlocks` keeps publish-complete blocks only: an incomplete
 *   draft block is dropped, never guessed at (preview renders validated
 *   content only).
 * - `visibleBlocks` drops manually hidden blocks and out-of-window blocks
 *   with an inclusive start and an exclusive end (D237).
 * - The first `limits.pinnedBlocks` visible pinned blocks are promoted
 *   stably to the front and the tail keeps its saved order.
 */

interface VisibilitySpec {
  readonly hidden: boolean;
  readonly pinned: boolean;
  readonly startsAt?: string | undefined;
  readonly endsAt?: string | undefined;
}

const BASE_MS = new Date("2027-03-01T12:00:00Z").getTime();
const HOUR_MS = 3_600_000;
const START = "2027-03-01T12:00:00Z";
const END = "2027-03-01T13:00:00Z";
const NOW = new Date("2027-03-01T12:00:00Z");

function blockWith(visibility: VisibilitySpec, id: string): BlockPublish {
  return {
    id,
    placement: {},
    visibility: {
      hidden: visibility.hidden,
      pinned: visibility.pinned,
      startsAt: visibility.startsAt,
      endsAt: visibility.endsAt,
    },
    type: "divider",
    data: {},
  };
}

/** The D237 reference: start inclusive, end exclusive, hide always wins. */
function referenceVisible(
  blocks: readonly BlockPublish[],
  now: Date,
): readonly BlockPublish[] {
  return blocks.filter((block) => {
    if (block.visibility.hidden) {
      return false;
    }
    if (
      block.visibility.startsAt !== undefined &&
      now.getTime() < Date.parse(block.visibility.startsAt)
    ) {
      return false;
    }
    if (
      block.visibility.endsAt !== undefined &&
      now.getTime() >= Date.parse(block.visibility.endsAt)
    ) {
      return false;
    }
    return true;
  });
}

describe("renderableBlocks", () => {
  it("keeps publish-complete draft blocks and drops incomplete ones", () => {
    const renderable = renderableBlocks(SAFE_DRAFT_DOCUMENT.blocks);
    expect(renderable.map((block) => block.type)).toEqual(["text"]);
  });

  it("returns an empty list when blocks are absent", () => {
    expect(renderableBlocks(undefined)).toEqual([]);
  });

  it("keeps publish documents intact", () => {
    const renderable = renderableBlocks(PUBLISHED_BLOCKS);
    expect(renderable.map((block) => block.type)).toEqual(
      PUBLISHED_BLOCKS.map((block) => block.type),
    );
  });
});

describe("visibleBlocks — windows and manual hide (D237)", () => {
  it("hides a manually hidden block even inside its window", () => {
    const blocks = [
      blockWith(
        { hidden: true, pinned: false, startsAt: START, endsAt: END },
        "hidden-1",
      ),
    ];
    expect(visibleBlocks(blocks, NOW)).toEqual([]);
  });

  it("treats the start as inclusive and the end as exclusive", () => {
    const windowed = blockWith(
      { hidden: false, pinned: false, startsAt: START, endsAt: END },
      "windowed",
    );
    expect(visibleBlocks([windowed], new Date(START))).toEqual([windowed]);
    expect(visibleBlocks([windowed], new Date(END))).toEqual([]);
  });

  it("keeps blocks before a start and after an end hidden", () => {
    const windowed = blockWith(
      { hidden: false, pinned: false, startsAt: START, endsAt: END },
      "windowed",
    );
    expect(visibleBlocks([windowed], new Date("2027-02-01T00:00:00Z"))).toEqual(
      [],
    );
    expect(visibleBlocks([windowed], new Date("2027-04-01T00:00:00Z"))).toEqual(
      [],
    );
  });

  it("accepts an ISO string instant as well as a Date", () => {
    const plain = blockWith({ hidden: false, pinned: false }, "plain");
    expect(visibleBlocks([plain], START)).toEqual([plain]);
  });
});

describe("visibleBlocks — pinned partition (D237)", () => {
  it("promotes the first visible pinned blocks stably to the front", () => {
    const pinned = [
      blockWith({ hidden: false, pinned: true }, "pinned-1"),
      blockWith({ hidden: false, pinned: true }, "pinned-2"),
      blockWith({ hidden: false, pinned: false }, "plain-1"),
      blockWith({ hidden: false, pinned: true }, "pinned-3"),
    ];
    expect(visibleBlocks(pinned, NOW).map((block) => block.id)).toEqual([
      "pinned-1",
      "pinned-2",
      "pinned-3",
      "plain-1",
    ]);
  });

  it("caps promotion at the configured pinned-block limit", () => {
    const pinned = Array.from({ length: limits.pinnedBlocks + 2 }, (_, index) =>
      blockWith({ hidden: false, pinned: true }, `pinned-${index}`),
    );
    const plain = blockWith({ hidden: false, pinned: false }, "plain");
    const ordered = visibleBlocks([plain, ...pinned], NOW);
    expect(
      ordered.slice(0, limits.pinnedBlocks).map((block) => block.id),
    ).toEqual(pinned.slice(0, limits.pinnedBlocks).map((block) => block.id));
    expect(ordered).toHaveLength(pinned.length + 1);
  });

  it("keeps a hidden pinned block out of the promoted group", () => {
    const blocks = [
      blockWith({ hidden: true, pinned: true }, "hidden-pinned"),
      blockWith({ hidden: false, pinned: false }, "plain"),
    ];
    expect(visibleBlocks(blocks, NOW).map((block) => block.id)).toEqual([
      "plain",
    ]);
  });
});

describe("visibleBlocks — properties", () => {
  const instantIso = fc
    .integer({ min: -24, max: 24 })
    .map((hours: number) => new Date(BASE_MS + hours * HOUR_MS).toISOString());
  const optionalInstant = fc.option(instantIso, { nil: undefined });
  const arbitrarySpec = fc.record({
    hidden: fc.boolean(),
    pinned: fc.boolean(),
    startsAt: optionalInstant,
    endsAt: optionalInstant,
  });

  it("matches the D237 reference and the stable pinned partition", () => {
    fc.assert(
      fc.property(
        fc.array(arbitrarySpec, { maxLength: 30 }),
        optionalInstant,
        (specs, nowIso) => {
          const blocks = specs.map((spec, index) =>
            blockWith(spec, `b${index}`),
          );
          const now = new Date(nowIso ?? new Date(BASE_MS).toISOString());
          const ordered = visibleBlocks(blocks, now);
          const visible = referenceVisible(blocks, now);

          expect(ordered.map((block) => block.id).toSorted()).toEqual(
            visible.map((block) => block.id).toSorted(),
          );
          const head = visible
            .filter((block) => block.visibility.pinned)
            .slice(0, limits.pinnedBlocks);
          expect(
            ordered.slice(0, head.length).map((block) => block.id),
          ).toEqual(head.map((block) => block.id));
          const headIds = new Set(head.map((block) => block.id));
          expect(ordered.slice(head.length).map((block) => block.id)).toEqual(
            visible
              .filter((block) => !headIds.has(block.id))
              .map((block) => block.id),
          );
        },
      ),
    );
  });
});
