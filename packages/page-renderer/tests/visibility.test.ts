import {
  formatScheduleForZone,
  PAGE_DOCUMENT_SCHEMA_VERSION,
  pageDocumentV1DraftSchema,
  parseScheduleInstant,
  type BlockPublish,
  type PageDocumentV1Draft,
  type PageDocumentV1Publish,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import * as fc from "fast-check";
import { describe, expect, expectTypeOf, it } from "vitest";

import {
  nextVisibilityTransition,
  renderableBlocks,
  visibleBlocks,
  type VisibilityDocument,
} from "../index";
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

  it("changes pinned ordering across start and end boundaries (D237)", () => {
    const blocks = [
      blockWith({ hidden: false, pinned: false }, "plain-a"),
      blockWith(
        { hidden: false, pinned: true, startsAt: START, endsAt: END },
        "pinned-windowed",
      ),
      blockWith({ hidden: false, pinned: false }, "plain-b"),
    ];
    const before = new Date(BASE_MS - HOUR_MS);
    const atStart = new Date(START);
    const atEnd = new Date(END);

    expect(visibleBlocks(blocks, before).map((block) => block.id)).toEqual([
      "plain-a",
      "plain-b",
    ]);
    expect(visibleBlocks(blocks, atStart).map((block) => block.id)).toEqual([
      "pinned-windowed",
      "plain-a",
      "plain-b",
    ]);
    expect(visibleBlocks(blocks, atEnd).map((block) => block.id)).toEqual([
      "plain-a",
      "plain-b",
    ]);

    expect(nextVisibilityTransition({ blocks }, before)).toBe(
      "2027-03-01T12:00:00.000Z",
    );
    expect(nextVisibilityTransition({ blocks }, atStart)).toBe(
      "2027-03-01T13:00:00.000Z",
    );
    expect(nextVisibilityTransition({ blocks }, atEnd)).toBeNull();
  });

  it("gives the same order at the same instant regardless of visitor zone", () => {
    const visitZones = [
      "Pacific/Honolulu",
      "UTC",
      "Europe/Berlin",
      "Asia/Tokyo",
    ] as const;
    fc.assert(
      fc.property(fc.constantFrom(...visitZones), (visitorZone) => {
        const start = parseScheduleInstant(
          "2027-03-01T09:00",
          "America/New_York",
        );
        const end = parseScheduleInstant(
          "2027-03-01T10:00",
          "America/New_York",
        );
        if (!start.ok || !end.ok) {
          throw new Error("fixture schedule did not resolve");
        }
        const blocks = [
          blockWith({ hidden: false, pinned: false }, "plain"),
          blockWith(
            {
              hidden: false,
              pinned: true,
              startsAt: start.instant,
              endsAt: end.instant,
            },
            "pinned-scheduled",
          ),
        ];
        expect(formatScheduleForZone(start.instant, visitorZone)).not.toBe(
          start.instant,
        );
        expect(
          visibleBlocks(blocks, new Date(start.instant)).map(
            (block) => block.id,
          ),
        ).toEqual(["pinned-scheduled", "plain"]);
        expect(
          visibleBlocks(blocks, new Date(end.instant)).map((block) => block.id),
        ).toEqual(["plain"]);
      }),
    );
  });
});

describe("nextVisibilityTransition — Spec 7 cache handoff (D237)", () => {
  it("returns the earliest strictly future non-hidden boundary", () => {
    const blocks = [
      blockWith(
        { hidden: false, pinned: false, startsAt: "2027-03-01T14:00:00Z" },
        "later-start",
      ),
      blockWith(
        { hidden: false, pinned: false, endsAt: "2027-03-01T13:00:00Z" },
        "earlier-end",
      ),
      blockWith({ hidden: false, pinned: false }, "unscheduled"),
    ];
    expect(nextVisibilityTransition({ blocks }, NOW)).toBe(
      "2027-03-01T13:00:00.000Z",
    );
  });

  it("returns null without future boundaries and ignores past or equal boundaries", () => {
    expect(nextVisibilityTransition([], NOW)).toBeNull();
    expect(
      nextVisibilityTransition(
        [blockWith({ hidden: false, pinned: false }, "plain")],
        NOW,
      ),
    ).toBeNull();
    expect(
      nextVisibilityTransition(
        [
          blockWith(
            {
              hidden: false,
              pinned: false,
              startsAt: "2027-03-01T11:00:00Z",
              endsAt: START,
            },
            "ended-at-now",
          ),
        ],
        NOW,
      ),
    ).toBeNull();
    expect(
      nextVisibilityTransition(
        [
          blockWith(
            { hidden: false, pinned: false, startsAt: START },
            "started-at-now",
          ),
        ],
        NOW,
      ),
    ).toBeNull();
  });

  it("ignores manually hidden blocks and their future boundaries", () => {
    const blocks = [
      blockWith(
        {
          hidden: true,
          pinned: false,
          startsAt: "2027-03-01T12:30:00Z",
          endsAt: "2027-03-01T13:30:00Z",
        },
        "hidden-scheduled",
      ),
      blockWith(
        {
          hidden: false,
          pinned: false,
          startsAt: "2027-03-01T14:00:00Z",
        },
        "visible-scheduled",
      ),
    ];
    expect(nextVisibilityTransition({ blocks }, NOW)).toBe(
      "2027-03-01T14:00:00.000Z",
    );
    expect(
      nextVisibilityTransition(
        [
          blockWith(
            {
              hidden: true,
              pinned: false,
              startsAt: "2027-03-01T13:00:00Z",
            },
            "hidden-only",
          ),
        ],
        NOW,
      ),
    ).toBeNull();
  });

  it("accepts an ISO instant as well as a Date", () => {
    const blocks = [
      blockWith(
        { hidden: false, pinned: false, endsAt: "2027-03-01T13:00:00Z" },
        "windowed",
      ),
    ];
    expect(nextVisibilityTransition({ blocks }, START)).toBe(
      "2027-03-01T13:00:00.000Z",
    );
  });

  it("does not treat Spec 8 publication time as a visibility boundary", () => {
    const blocks = [
      blockWith(
        { hidden: false, pinned: false, endsAt: "2027-03-01T13:00:00Z" },
        "windowed",
      ),
    ];
    const documentWithPublishedAt = {
      blocks,
      publishedAt: "2027-03-05T00:00:00.000Z",
    };
    expect(nextVisibilityTransition(documentWithPublishedAt, NOW)).toBe(
      "2027-03-01T13:00:00.000Z",
    );
    const plainWithPublishedAt = {
      blocks: [blockWith({ hidden: false, pinned: false }, "plain")],
      publishedAt: "2027-03-05T00:00:00.000Z",
    };
    expect(nextVisibilityTransition(plainWithPublishedAt, NOW)).toBeNull();
  });

  it("exposes a publish-only seam to Spec 7", () => {
    expectTypeOf<PageDocumentV1Publish>().toMatchTypeOf<VisibilityDocument>();
    expectTypeOf<PageDocumentV1Draft>().not.toMatchTypeOf<VisibilityDocument>();
  });

  it("expires cached public HTML by the computed transition (Spec 7 handoff)", () => {
    const document: VisibilityDocument = {
      blocks: [
        blockWith({ hidden: false, pinned: false }, "plain"),
        blockWith(
          { hidden: false, pinned: true, startsAt: START, endsAt: END },
          "pinned-windowed",
        ),
      ],
    };
    let cached:
      | { readonly ids: readonly string[]; readonly expiresAt: number }
      | undefined;
    let renders = 0;
    const publicHtmlAt = (at: Date): readonly string[] => {
      if (cached !== undefined && at.getTime() < cached.expiresAt) {
        return cached.ids;
      }
      renders += 1;
      const transition = nextVisibilityTransition(document, at);
      const defaultExpiry = at.getTime() + limits.cache.edgeTtlSeconds * 1_000;
      const scheduleExpiry =
        transition === null ? defaultExpiry : Date.parse(transition);
      const ids = visibleBlocks(document.blocks, at).map((block) => block.id);
      cached = {
        ids,
        expiresAt: Math.min(defaultExpiry, scheduleExpiry),
      };
      return ids;
    };

    const beforeStart = new Date(BASE_MS - HOUR_MS / 2);
    const justBeforeStart = new Date(BASE_MS - 60_000);
    const atStart = new Date(START);
    const inside = new Date(BASE_MS + HOUR_MS / 2);
    const atEnd = new Date(END);

    expect(publicHtmlAt(beforeStart)).toEqual(["plain"]);
    expect(cached?.expiresAt).toBe(Date.parse(START));
    expect(publicHtmlAt(justBeforeStart)).toEqual(["plain"]);
    expect(renders).toBe(1);
    expect(publicHtmlAt(atStart)).toEqual(["pinned-windowed", "plain"]);
    expect(renders).toBe(2);
    expect(publicHtmlAt(inside)).toEqual(["pinned-windowed", "plain"]);
    expect(renders).toBe(2);
    expect(publicHtmlAt(atEnd)).toEqual(["plain"]);
    expect(renders).toBe(3);
    expect(cached?.expiresAt).toBe(
      atEnd.getTime() + limits.cache.edgeTtlSeconds * 1_000,
    );
  });

  it("leaves public visibility and transitions untouched by draft edits", () => {
    const publishedBlocks = [
      blockWith({ hidden: false, pinned: false }, "plain"),
      blockWith(
        { hidden: false, pinned: true, startsAt: START, endsAt: END },
        "scheduled",
      ),
    ];
    const atStart = new Date(START);
    const publicIds = visibleBlocks(publishedBlocks, atStart).map(
      (block) => block.id,
    );
    const transition = nextVisibilityTransition(
      { blocks: publishedBlocks },
      atStart,
    );
    expect(publicIds).toEqual(["scheduled", "plain"]);
    expect(transition).toBe("2027-03-01T13:00:00.000Z");

    const editedDraft = pageDocumentV1DraftSchema.parse({
      schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
      blocks: [
        {
          id: "01980100-0000-7000-8000-000000000001",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "divider",
          data: {},
        },
        {
          id: "01980100-0000-7000-8000-000000000002",
          placement: {},
          visibility: { hidden: true, pinned: true },
          type: "divider",
          data: {},
        },
      ],
    });
    expect(
      visibleBlocks(renderableBlocks(editedDraft.blocks), atStart).map(
        (block) => block.id,
      ),
    ).toEqual(["01980100-0000-7000-8000-000000000001"]);
    expect(
      visibleBlocks(publishedBlocks, atStart).map((block) => block.id),
    ).toEqual(publicIds);
    expect(nextVisibilityTransition({ blocks: publishedBlocks }, atStart)).toBe(
      transition,
    );
  });

  it("matches the visibility transition reference over generated blocks", () => {
    const instantIso = fc
      .integer({ min: -24, max: 24 })
      .map((hours: number) =>
        new Date(BASE_MS + hours * HOUR_MS).toISOString(),
      );
    const optionalInstant = fc.option(instantIso, { nil: undefined });
    const arbitrarySpec = fc.record({
      hidden: fc.boolean(),
      pinned: fc.boolean(),
      startsAt: optionalInstant,
      endsAt: optionalInstant,
    });
    fc.assert(
      fc.property(
        fc.array(arbitrarySpec, { maxLength: 30 }),
        optionalInstant,
        (specs, nowIso) => {
          const blocks = specs.map((spec, index) =>
            blockWith(spec, `b${index}`),
          );
          const now = new Date(nowIso ?? new Date(BASE_MS).toISOString());
          const expected = (() => {
            let earliest = Infinity;
            for (const block of blocks) {
              if (block.visibility.hidden) {
                continue;
              }
              for (const boundary of [
                block.visibility.startsAt,
                block.visibility.endsAt,
              ]) {
                if (boundary === undefined) {
                  continue;
                }
                const at = Date.parse(boundary);
                if (at > now.getTime() && at < earliest) {
                  earliest = at;
                }
              }
            }
            return earliest === Infinity
              ? null
              : new Date(earliest).toISOString();
          })();
          expect(nextVisibilityTransition({ blocks }, now)).toBe(expected);
        },
      ),
    );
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
