import * as fc from "fast-check";
import { describe, expect, expectTypeOf, it } from "vitest";
import { limits } from "@saas/config/limits";

import draftFixture from "./fixtures/page-document/v1-draft.json";
import futureFixture from "./fixtures/page-document/future-v2.json";
import publishFixture from "./fixtures/page-document/v1-published.json";
import {
  blockDraftSchema,
  blockDraftSchemas,
  blockPlacementSchema,
  blockPublishSchema,
  blockPublishSchemas,
  blockVisibilitySchema,
  countVisibleTextCharacters,
  futurePageDocumentSchema,
  imageCropSchema,
  imageFocalPointSchema,
  imageRoleSchema,
  linkDestinationKind,
  linkDestinationSchema,
  normalizeEmailDestination,
  normalizePhoneDestination,
  pageDocumentPublishSchema,
  pageDocumentSchema,
  pageDocumentV1DraftSchema,
  pageDocumentV1PublishSchema,
  PAGE_DOCUMENT_SCHEMA_VERSION,
  socialNetworkSchema,
  textNodesSchema,
  type BlockType,
  type FuturePageDocument,
  type PageDocument,
  type PageDocumentV1Draft,
  type SocialNetwork,
} from "../index";

/**
 * Table-driven and property coverage for the versioned page document contract
 * (T06.01, D233, D234, D235). Every expected bound is read from
 * `@saas/config/limits`, never restated as a local number of record.
 */

const CAP_BYTES = limits.content.documentJsonKib * limits.budgets.kibBytes;
const BLOCK_ID = "01980300-0000-7000-8000-000000000001";
const ASSET_ID = "01980300-0000-7000-8000-0000000000ff";
const MAX_BLOCKS = limits.blocksPerPage;

type RunInput =
  | { readonly type: "text"; readonly value: string }
  | {
      readonly type: "link";
      readonly destination: string;
      readonly label: string;
    };
type ParagraphInput = {
  readonly type: "paragraph";
  readonly children: RunInput[];
};
type ListInput = {
  readonly type: "list";
  readonly ordered: boolean;
  readonly items: ListItemInput[];
};
type NodeInput = ParagraphInput | ListInput;
type ListItemInput = {
  readonly children: RunInput[];
  readonly sublist?: ListInput | undefined;
};

function run(value: string): RunInput {
  return { type: "text", value };
}

function paragraph(children: readonly RunInput[]): ParagraphInput {
  return { type: "paragraph", children: [...children] };
}

function listItem(
  children: readonly RunInput[],
  sublist?: ListInput,
): ListItemInput {
  return sublist === undefined
    ? { children: [...children] }
    : { children: [...children], sublist };
}

function list(items: readonly ListItemInput[], ordered = false): ListInput {
  return { type: "list", ordered, items: [...items] };
}

/** A list nested `depth` levels deep, the outer list being level one. */
function listToDepth(depth: number): ListInput {
  let node: ListInput = list([listItem([run("leaf")])]);
  for (let level = 1; level < depth; level += 1) {
    node = list([listItem([run(`level ${level + 1}`)], node)]);
  }
  return node;
}

function block(type: string, data: unknown): Record<string, unknown> {
  return {
    id: BLOCK_ID,
    placement: {},
    visibility: { hidden: false, pinned: false },
    type,
    data,
  };
}

function publishDocument(blocks: readonly unknown[]): Record<string, unknown> {
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    profile: { displayName: "Asha Brown" },
    blocks: [...blocks],
  };
}

function publishedLink(data: unknown) {
  const result = blockPublishSchema.safeParse(block("link", data));
  if (!result.success || result.data.type !== "link") {
    throw new Error("expected a valid published link block");
  }
  return result.data;
}

function draftedLink(data: unknown) {
  const result = blockDraftSchema.safeParse(block("link", data));
  if (!result.success || result.data.type !== "link") {
    throw new Error("expected a valid draft link block");
  }
  return result.data;
}

function parsesInBothContexts(type: string, data: unknown): boolean {
  const envelope = block(type, data);
  return (
    blockPublishSchema.safeParse(envelope).success &&
    blockDraftSchema.safeParse(envelope).success
  );
}

function textBlockOfLength(length: number): Record<string, unknown> {
  return block("text", {
    nodes: [paragraph([run("a".repeat(length))])],
  });
}

function draftWithTextBlocks(
  fullBlocks: number,
  lastLength: number,
): Record<string, unknown> {
  const blocks = Array.from({ length: fullBlocks }, () =>
    textBlockOfLength(limits.content.textBlock),
  );
  if (lastLength > 0) {
    blocks.push(textBlockOfLength(lastLength));
  }
  return {
    schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
    blocks,
  };
}

function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** A text draft whose serialized JSON is exactly `target` bytes. */
function textDraftOfExactBytes(target: number): Record<string, unknown> {
  let fullBlocks = 0;
  let lastLength = target - jsonBytes(draftWithTextBlocks(fullBlocks, 1)) + 1;
  while (lastLength > limits.content.textBlock) {
    fullBlocks += 1;
    lastLength = target - jsonBytes(draftWithTextBlocks(fullBlocks, 1)) + 1;
  }
  expect(lastLength).toBeGreaterThanOrEqual(1);
  return draftWithTextBlocks(fullBlocks, lastLength);
}

function paragraphs(count: number): NodeInput[] {
  return Array.from({ length: count }, () => paragraph([run("a")]));
}

function dividers(count: number): Record<string, unknown>[] {
  return Array.from({ length: count }, () => block("divider", {}));
}

const publishBlockCases: ReadonlyArray<readonly [string, unknown]> = [
  [
    "link",
    { title: "Latest album", destination: "https://asha.example/album" },
  ],
  [
    "link",
    {
      title: "Email us",
      destination: "mailto:hello@asha.example",
      icon: "envelope",
    },
  ],
  [
    "link",
    {
      title: "Portfolio",
      destination: "https://asha.example/portfolio",
      thumbnailAssetId: ASSET_ID,
      highlight: true,
    },
  ],
  [
    "link",
    {
      title: "Shop",
      destination: "http://shop.example/",
      openInNewTab: true,
    },
  ],
  ["header", { text: "Selected work" }],
  ["text", { nodes: [paragraph([run("Hello")])] }],
  ["divider", {}],
  [
    "image",
    { assetId: ASSET_ID, alt: "A microphone", caption: "Studio, 2026" },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      alt: "A microphone",
      caption: "Studio, 2027",
      destination: "tel:+1234567890123",
    },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      role: "decorative",
      alt: "",
      crop: {
        ratio: "4:5",
        focalPoint: { x: 0.5, y: 0.25 },
      },
      destination: "https://asha.example/microphone",
    },
  ],
  [
    "social-icons",
    {
      items: [
        { network: "instagram", url: "https://instagram.com/asha" },
        { network: "email", url: "mailto:hello@asha.example" },
        { network: "phone", url: "tel:+12345678901" },
        { network: "website", url: "http://asha.example" },
      ],
    },
  ],
  ["video", { url: "https://www.youtube.com/watch?v=01980300abc" }],
  ["music", { url: "https://open.spotify.com/track/0198030012345678901234" }],
];

const invalidBlockDataCases: ReadonlyArray<readonly [string, unknown]> = [
  ["link", { title: "", destination: "https://asha.example/album" }],
  [
    "link",
    {
      title: "l".repeat(limits.text.linkTitle + 1),
      destination: "https://asha.example/album",
    },
  ],
  ["link", { title: "Album", destination: "javascript:alert(1)" }],
  [
    "link",
    { title: "Album", destination: "https://user:secret@asha.example/album" },
  ],
  [
    "link",
    {
      title: "Album",
      destination: "https://asha.example/album",
      icon: "rocket",
    },
  ],
  [
    "link",
    {
      title: "Album",
      destination: "https://asha.example/album",
      icon: "link",
      thumbnailAssetId: ASSET_ID,
    },
  ],
  [
    "link",
    {
      title: "Album",
      destination: "https://asha.example/album",
      thumbnailAssetId: "not-a-uuid",
    },
  ],
  [
    "link",
    {
      title: "Email",
      destination: "mailto:hello@asha.example",
      openInNewTab: true,
    },
  ],
  [
    "link",
    {
      title: "Call",
      destination: "tel:+1234567890123",
      openInNewTab: true,
    },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      alt: "A microphone",
      destination: "javascript:alert(1)",
    },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      alt: "A microphone",
      destination: "https://user:secret@asha.example/photo.webp",
    },
  ],
  ["header", { text: "" }],
  ["header", { text: "h".repeat(limits.content.header + 1) }],
  ["text", { nodes: [] }],
  ["text", { nodes: [paragraph([run("")])] }],
  [
    "text",
    { nodes: [paragraph([run("t".repeat(limits.content.textBlock + 1))])] },
  ],
  ["image", { assetId: "not-a-uuid", alt: "A microphone" }],
  ["image", { assetId: ASSET_ID, alt: "" }],
  [
    "image",
    { assetId: ASSET_ID, alt: "a".repeat(limits.content.imageAlt + 1) },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      alt: "A microphone",
      caption: "c".repeat(limits.content.imageCaption + 1),
    },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      role: "decorative",
      alt: "A microphone",
    },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      alt: "A microphone",
      crop: { ratio: "4:5", focalPoint: { x: 1.5, y: 0.5 } },
    },
  ],
  [
    "image",
    {
      assetId: ASSET_ID,
      alt: "A microphone",
      destination: "javascript:alert(1)",
    },
  ],
  ["social-icons", { items: [] }],
  [
    "social-icons",
    { items: [{ network: "instagram", url: "https://asha.example/asha" }] },
  ],
  [
    "social-icons",
    {
      items: [
        { network: "instagram", url: "https://instagram.com.evil.test/a" },
      ],
    },
  ],
  [
    "social-icons",
    { items: [{ network: "website", url: "mailto:hello@asha.example" }] },
  ],
  [
    "social-icons",
    { items: [{ network: "website", url: "tel:+12345678901" }] },
  ],
  [
    "social-icons",
    { items: [{ network: "email", url: "https://asha.example" }] },
  ],
  ["social-icons", { items: [{ network: "phone", url: "tel:+123 456 789" }] }],
  [
    "social-icons",
    {
      items: Array.from(
        { length: limits.content.linksPerPlacement + 1 },
        () => ({
          network: "instagram",
          url: "https://instagram.com/asha",
        }),
      ),
    },
  ],
  [
    "social-icons",
    { items: [{ network: "myspace", url: "https://asha.example" }] },
  ],
  ["video", { url: "http://www.youtube.com/watch?v=01980300abc" }],
  ["video", { url: "https://www.youtube.com/watch?v=01980300" }],
  ["video", { url: "https://www.youtube.com/watch?list=PL123" }],
  ["video", { url: "https://www.youtube.com/embed/01980300abc" }],
  ["video", { url: "https://vimeo.com/channels/staffpicks/123456" }],
  [
    "video",
    { url: "https://www.youtube.com/watch?v=01980300abc&v=01980300abc" },
  ],
  ["music", { url: "notaurl" }],
  ["music", { url: "http://open.spotify.com/track/0198030012345678901234" }],
  ["music", { url: "https://open.spotify.com/track/01980300" }],
  ["music", { url: "https://music.apple.com/us/album/slug" }],
  ["music", { url: "https://soundcloud.com/user/tracks" }],
];

describe("page document block catalog", () => {
  it.each(publishBlockCases)(
    "publishes a complete %s block and keeps it draftable",
    (type, data) => {
      const envelope = block(type, data);
      expect(blockPublishSchema.safeParse(envelope).success).toBe(true);
      expect(blockDraftSchema.safeParse(envelope).success).toBe(true);
    },
  );

  it.each([
    "link",
    "header",
    "text",
    "image",
    "social-icons",
    "video",
    "music",
  ])("keeps an incomplete %s block as a safe draft", (type) => {
    expect(blockDraftSchema.safeParse(block(type, {})).success).toBe(true);
  });

  it.each([
    "link",
    "header",
    "text",
    "image",
    "social-icons",
    "video",
    "music",
  ])("refuses an incomplete %s block at publish", (type) => {
    expect(blockPublishSchema.safeParse(block(type, {})).success).toBe(false);
  });

  it("publishes and drafts the empty divider data", () => {
    expect(blockPublishSchema.safeParse(block("divider", {})).success).toBe(
      true,
    );
    expect(blockDraftSchema.safeParse(block("divider", {})).success).toBe(true);
    expect(
      blockDraftSchema.safeParse(block("divider", { unexpected: true }))
        .success,
    ).toBe(false);
  });

  it.each(invalidBlockDataCases)(
    "rejects a present but invalid %s value in both contexts",
    (type, data) => {
      const envelope = block(type, data);
      expect(blockDraftSchema.safeParse(envelope).success).toBe(false);
      expect(blockPublishSchema.safeParse(envelope).success).toBe(false);
    },
  );

  it("requires the block envelope on every block", () => {
    const withoutId: Record<string, unknown> = { ...block("divider", {}) };
    delete withoutId["id"];
    expect(blockDraftSchema.safeParse(withoutId).success).toBe(false);

    const badId = { ...block("divider", {}), id: "not-a-uuid" };
    expect(blockDraftSchema.safeParse(badId).success).toBe(false);

    expect(
      blockDraftSchema.safeParse({
        ...block("divider", {}),
        visibility: { hidden: "yes" },
      }).success,
    ).toBe(false);
  });

  it("defaults visibility to visible and unpinned", () => {
    expect(blockVisibilitySchema.parse({})).toEqual({
      hidden: false,
      pinned: false,
    });
    expect(
      blockVisibilitySchema.safeParse({
        startsAt: "2027-01-01T09:00:00Z",
        endsAt: "2027-02-01T09:00:00Z",
      }).success,
    ).toBe(true);
    expect(
      blockVisibilitySchema.safeParse({ startsAt: "2027-01-01T09:00:00+02:00" })
        .success,
    ).toBe(false);
  });

  it("accepts only the three placements", () => {
    for (const alignment of ["left", "center", "right"] as const) {
      expect(blockPlacementSchema.safeParse({ alignment }).success).toBe(true);
    }
    expect(blockPlacementSchema.safeParse({}).success).toBe(true);
    expect(blockPlacementSchema.safeParse({ alignment: "top" }).success).toBe(
      false,
    );
  });
});

describe("structured text bounds", () => {
  it("counts nodes recursively across the per-block cap", () => {
    expect(textNodesSchema.safeParse(paragraphs(0)).success).toBe(true);
    expect(
      textNodesSchema.safeParse(
        paragraphs(Math.floor(limits.content.nodesPerBlock / 2)),
      ).success,
    ).toBe(true);
    expect(
      textNodesSchema.safeParse(
        paragraphs(Math.floor(limits.content.nodesPerBlock / 2) + 1),
      ).success,
    ).toBe(false);
  });

  it("accepts three levels of list nesting and refuses the fourth", () => {
    expect(textNodesSchema.safeParse([listToDepth(1)]).success).toBe(true);
    expect(textNodesSchema.safeParse([listToDepth(2)]).success).toBe(true);
    expect(textNodesSchema.safeParse([listToDepth(3)]).success).toBe(true);
    expect(textNodesSchema.safeParse([listToDepth(4)]).success).toBe(false);
  });

  it("requires at least one node at publish through the block data", () => {
    expect(
      blockPublishSchema.safeParse(block("text", { nodes: [] })).success,
    ).toBe(false);
    expect(blockDraftSchema.safeParse(block("text", {})).success).toBe(true);
  });

  it("caps the sum of visible text and link-label characters per block", () => {
    expect(limits.content.textBlock).toBeGreaterThan(limits.text.linkTitle);
    const atCap = paragraph([
      run("a".repeat(limits.content.textBlock - 5)),
      {
        type: "link",
        destination: "https://asha.example",
        label: "abcde",
      },
    ]);
    expect(countVisibleTextCharacters([atCap])).toBe(limits.content.textBlock);
    expect(textNodesSchema.safeParse([atCap]).success).toBe(true);

    const half = Math.floor(limits.content.textBlock / 2);
    const first = paragraph([run("a".repeat(half))]);
    const second = paragraph([
      run("b".repeat(limits.content.textBlock - half)),
    ]);
    const overSecond = paragraph([
      run("b".repeat(limits.content.textBlock - half + 1)),
    ]);
    expect(textNodesSchema.safeParse([first, second]).success).toBe(true);
    expect(textNodesSchema.safeParse([first, overSecond]).success).toBe(false);
    expect(countVisibleTextCharacters([first, overSecond])).toBe(
      limits.content.textBlock + 1,
    );
  });

  it("keeps every inline run bounded", () => {
    const overLength = [
      paragraph([run("x".repeat(limits.content.textBlock + 1))]),
    ];
    expect(textNodesSchema.safeParse(overLength).success).toBe(false);
    const inlineLink = [
      paragraph([
        {
          type: "link" as const,
          destination: "https://asha.example/notes",
          label: "l".repeat(limits.text.linkTitle + 1),
        },
      ]),
    ];
    expect(textNodesSchema.safeParse(inlineLink).success).toBe(false);
  });
});

describe("image placements (D235, D238)", () => {
  it("allows a meaningful image with missing alt as a safe draft but not publish", () => {
    const draftEnvelope = block("image", { assetId: ASSET_ID });
    expect(blockDraftSchema.safeParse(draftEnvelope).success).toBe(true);
    expect(blockPublishSchema.safeParse(draftEnvelope).success).toBe(false);
  });

  it("accepts decorative empty alt and refuses non-empty decorative alt", () => {
    expect(
      blockPublishSchema.safeParse(
        block("image", { assetId: ASSET_ID, role: "decorative", alt: "" }),
      ).success,
    ).toBe(true);
    expect(
      blockPublishSchema.safeParse(
        block("image", {
          assetId: ASSET_ID,
          role: "decorative",
          alt: "Unused",
        }),
      ).success,
    ).toBe(false);
  });

  it("models role, crop ratios and bounded focal points", () => {
    expect(imageRoleSchema.options).toEqual(["meaningful", "decorative"]);
    for (const ratio of ["original", "1:1", "4:5", "16:9"] as const) {
      expect(imageCropSchema.safeParse({ ratio }).success).toBe(true);
    }
    expect(imageCropSchema.safeParse({ ratio: "3:2" }).success).toBe(false);
    expect(imageFocalPointSchema.safeParse({ x: 0, y: 1 }).success).toBe(true);
    expect(imageFocalPointSchema.safeParse({ x: 0, y: 1.1 }).success).toBe(
      false,
    );
    expect(
      imageFocalPointSchema.safeParse({ x: 0.5, y: 0.5, z: 1 }).success,
    ).toBe(false);
  });

  it("accepts an optional shared destination on a linked image", () => {
    for (const destination of [
      "https://asha.example/album",
      "mailto:hello@asha.example",
      "tel:+12345678901",
    ]) {
      expect(
        blockPublishSchema.safeParse(
          block("image", {
            assetId: ASSET_ID,
            alt: "A microphone",
            destination,
          }),
        ).success,
      ).toBe(true);
    }
  });
});

describe("social icons destinations (D235)", () => {
  it("validates each named network against its own hosts", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["instagram", "https://www.instagram.com/asha"],
      ["youtube", "https://youtube.com/@asha"],
      ["tiktok", "https://www.tiktok.com/@asha"],
      ["linkedin", "https://www.linkedin.com/in/asha"],
      ["x", "https://x.com/asha"],
      ["facebook", "https://www.facebook.com/asha"],
      ["threads", "https://www.threads.net/@asha"],
      ["github", "https://github.com/asha"],
      ["spotify", "https://open.spotify.com/artist/asha"],
    ];
    for (const [network, url] of cases) {
      expect(
        blockPublishSchema.safeParse(
          block("social-icons", { items: [{ network, url }] }),
        ).success,
      ).toBe(true);
      expect(
        blockPublishSchema.safeParse(
          block("social-icons", {
            items: [{ network, url: "https://elsewhere.example/asha" }],
          }),
        ).success,
      ).toBe(false);
    }
  });

  it("normalizes explicit email and phone input from tolerated formatting", () => {
    expect(normalizeEmailDestination(" hello@asha.example ")).toBe(
      "mailto:hello@asha.example",
    );
    expect(normalizeEmailDestination("mailto:hello@asha.example")).toBe(
      "mailto:hello@asha.example",
    );
    expect(normalizeEmailDestination("hello@asha.example?subject=hi")).toBe(
      undefined,
    );
    expect(normalizeEmailDestination("a@asha.example,b@asha.example")).toBe(
      undefined,
    );
    expect(normalizePhoneDestination("+1 (234) 567-8901")).toBe(
      "tel:+12345678901",
    );
    expect(normalizePhoneDestination("+44.20.7946.0958")).toBe(
      "tel:+442079460958",
    );
    expect(normalizePhoneDestination("1234567890")).toBe(undefined);
    expect(normalizePhoneDestination("+12 34")).toBe(undefined);
  });

  it("keeps an unfinished social placement draftable but not publishable", () => {
    const newItem = block("social-icons", {
      items: [{ network: "instagram" }],
    });
    expect(blockDraftSchema.safeParse(newItem).success).toBe(true);
    expect(blockPublishSchema.safeParse(newItem).success).toBe(false);

    const invalidPair = block("social-icons", {
      items: [{ network: "instagram", url: "https://elsewhere.example/asha" }],
    });
    expect(blockDraftSchema.safeParse(invalidPair).success).toBe(false);
  });

  it("keeps independent ordered placements", () => {
    const first = blockPublishSchema.safeParse(
      block("social-icons", {
        items: [
          { network: "github", url: "https://github.com/asha" },
          { network: "website", url: "https://asha.example" },
        ],
      }),
    );
    const second = blockPublishSchema.safeParse(
      block("social-icons", {
        items: [{ network: "email", url: "mailto:hello@asha.example" }],
      }),
    );
    expect(first.success && first.data.type === "social-icons").toBe(true);
    expect(second.success && second.data.type === "social-icons").toBe(true);
    if (first.success && first.data.type === "social-icons") {
      expect(first.data.data.items.map((item) => item.network)).toEqual([
        "github",
        "website",
      ]);
    }
  });
});

describe("link destinations (D235)", () => {
  it.each([
    "https://asha.example/album",
    "http://asha.example/album",
    "mailto:hello@asha.example",
    "tel:+1234567890123",
    "tel:+1234567",
    "tel:+123456789012345",
  ])("accepts a well-formed destination %s", (destination) => {
    expect(linkDestinationSchema.safeParse(destination).success).toBe(true);
  });

  it.each([
    "javascript:alert(1)",
    "ftp://asha.example/file",
    "https://user:secret@asha.example/album",
    "http://user@asha.example",
    "mailto:hello@asha.example?subject=hi",
    "mailto:hello@asha.example#body",
    "mailto:hello@asha.example,ben@example.com",
    "mailto:hello@asha.example;ben@example.com",
    "tel:+123456",
    "tel:+1234567890123456",
    "tel:1234567890123",
    "tel:+123 456 789",
    "tel:+123-456-7890",
    "not a destination",
  ])("rejects destination %s", (destination) => {
    expect(linkDestinationSchema.safeParse(destination).success).toBe(false);
  });

  it("rejects a serialized destination over the character cap", () => {
    const long = `https://asha.example/${"a".repeat(limits.content.destinationChars)}`;
    expect(linkDestinationSchema.safeParse(long).success).toBe(false);
  });

  it("classifies valid destinations and never classifies an invalid one", () => {
    expect(linkDestinationKind("https://asha.example/album")).toBe("web");
    expect(linkDestinationKind("http://asha.example")).toBe("web");
    expect(linkDestinationKind("mailto:hello@asha.example")).toBe("email");
    expect(linkDestinationKind("tel:+1234567890123")).toBe("phone");
    expect(linkDestinationKind("https:asha.example")).toBeNull();
    expect(linkDestinationKind("javascript:alert(1)")).toBeNull();

    fc.assert(
      fc.property(fc.string({ maxLength: 48 }), (candidate) => {
        const accepted = linkDestinationSchema.safeParse(candidate).success;
        expect(linkDestinationKind(candidate) !== null).toBe(accepted);
      }),
    );
  });
});

describe("link block fields (D235, T06.05)", () => {
  it("defaults highlight and open-in-new-tab off", () => {
    const published = publishedLink({
      title: "Latest album",
      destination: "https://asha.example/album",
    });
    expect(published.data.highlight).toBe(false);
    expect(published.data.openInNewTab).toBe(false);

    const draft = draftedLink({});
    expect(draft.data.highlight).toBe(false);
    expect(draft.data.openInNewTab).toBe(false);
    expect(draft.data.title).toBeUndefined();
    expect(draft.data.destination).toBeUndefined();
  });

  it("accepts one visual: a curated icon or a ready thumbnail", () => {
    const icon = publishedLink({
      title: "Email",
      destination: "mailto:hello@asha.example",
      icon: "envelope",
    });
    expect(icon.data.icon).toBe("envelope");
    expect(icon.data.thumbnailAssetId).toBeUndefined();

    const thumbnail = draftedLink({
      title: "Work",
      destination: "https://asha.example/work",
      thumbnailAssetId: ASSET_ID,
    });
    expect(thumbnail.data.thumbnailAssetId).toBe(ASSET_ID);
    expect(thumbnail.data.icon).toBeUndefined();
  });

  it("refuses both visuals and reports the conflicting field", () => {
    const both = blockPublishSchema.safeParse(
      block("link", {
        title: "Work",
        destination: "https://asha.example/work",
        icon: "link",
        thumbnailAssetId: ASSET_ID,
      }),
    );
    expect(both.success).toBe(false);
    if (!both.success) {
      expect(both.error.issues[0]?.path).toEqual(["data", "thumbnailAssetId"]);
    }

    const unknownIcon = blockPublishSchema.safeParse(
      block("link", {
        title: "Work",
        destination: "https://asha.example/work",
        icon: "rocket",
      }),
    );
    expect(unknownIcon.success).toBe(false);
    if (!unknownIcon.success) {
      expect(unknownIcon.error.issues[0]?.path).toEqual(["data", "icon"]);
    }
  });

  it("offers open-in-new-tab only for web destinations", () => {
    const web = publishedLink({
      title: "Shop",
      destination: "http://shop.example/",
      openInNewTab: true,
    });
    expect(web.data.openInNewTab).toBe(true);

    for (const destination of [
      "mailto:hello@asha.example",
      "tel:+1234567890",
    ]) {
      const result = blockPublishSchema.safeParse(
        block("link", { title: "Contact", destination, openInNewTab: true }),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path)).toContainEqual([
          "data",
          "openInNewTab",
        ]);
      }
      const draft = blockDraftSchema.safeParse(
        block("link", { title: "Contact", destination, openInNewTab: true }),
      );
      expect(draft.success).toBe(false);
    }

    expect(
      blockDraftSchema.safeParse(block("link", { openInNewTab: true })).success,
    ).toBe(true);
    expect(
      publishedLink({
        title: "Contact",
        destination: "mailto:hello@asha.example",
        openInNewTab: false,
      }).data.openInNewTab,
    ).toBe(false);
  });
});

function textLinkBlock(destination: string): Record<string, unknown> {
  return block("text", {
    nodes: [paragraph([{ type: "link", destination, label: "Read more" }])],
  });
}

describe("four-scheme destinations across linked surfaces (D235)", () => {
  const validDestinations = [
    "https://asha.example/album",
    "http://asha.example/album",
    "mailto:hello@asha.example",
    "tel:+1234567890123",
  ];
  const invalidDestinations = [
    "javascript:alert(1)",
    "https:asha.example",
    "ftp://asha.example/album",
    "https://user:secret@asha.example/album",
    "mailto:hello@asha.example?subject=hi",
    "mailto:hello@asha.example,ben@example.com",
    "tel:+123456",
    "tel:+1234567890123456",
    "tel:1234567890123",
  ];

  it.each(validDestinations)(
    "accepts %s on Link, linked images and inline links in both contexts",
    (destination) => {
      expect(parsesInBothContexts("link", { title: "Read", destination })).toBe(
        true,
      );
      expect(
        parsesInBothContexts("image", {
          assetId: ASSET_ID,
          alt: "A microphone",
          destination,
        }),
      ).toBe(true);
      const text = textLinkBlock(destination);
      expect(blockPublishSchema.safeParse(text).success).toBe(true);
      expect(blockDraftSchema.safeParse(text).success).toBe(true);
    },
  );

  it.each(invalidDestinations)(
    "rejects %s on Link, linked images and inline links in both contexts",
    (destination) => {
      expect(parsesInBothContexts("link", { title: "Read", destination })).toBe(
        false,
      );
      expect(
        parsesInBothContexts("image", {
          assetId: ASSET_ID,
          alt: "A microphone",
          destination,
        }),
      ).toBe(false);
      const text = textLinkBlock(destination);
      expect(blockPublishSchema.safeParse(text).success).toBe(false);
      expect(blockDraftSchema.safeParse(text).success).toBe(false);
    },
  );
});

describe("page documents", () => {
  it("accepts a minimal draft with only the schema version", () => {
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
      }).success,
    ).toBe(true);
  });

  it("rejects a draft missing or mistyping the schema version", () => {
    expect(pageDocumentV1DraftSchema.safeParse({}).success).toBe(false);
    expect(
      pageDocumentV1DraftSchema.safeParse({ schemaVersion: "1" }).success,
    ).toBe(false);
    expect(
      pageDocumentV1DraftSchema.safeParse({ schemaVersion: 1.5 }).success,
    ).toBe(false);
  });

  it("rejects unknown fields on the strict v1 draft", () => {
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        role: "admin",
      }).success,
    ).toBe(false);
  });

  it("keeps the internal page title outside the profile document (D234, T06.13)", () => {
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        title: "Main links",
        profile: { displayName: "Asha Brown" },
      }).success,
    ).toBe(false);
    expect(
      pageDocumentV1PublishSchema.safeParse({
        ...publishDocument([]),
        title: "Main links",
      }).success,
    ).toBe(false);
  });

  it("publishes with zero body blocks", () => {
    const document = publishDocument([]);
    expect(pageDocumentV1PublishSchema.safeParse(document).success).toBe(true);
    expect(pageDocumentPublishSchema.safeParse(document).success).toBe(true);
  });

  it("caps the block count and reports the blocks field", () => {
    expect(
      pageDocumentV1PublishSchema.safeParse(
        publishDocument(dividers(MAX_BLOCKS)),
      ).success,
    ).toBe(true);
    const rejected = pageDocumentV1PublishSchema.safeParse(
      publishDocument(dividers(MAX_BLOCKS + 1)),
    );
    expect(rejected.success).toBe(false);
    expect(rejected.error?.issues[0]?.path).toEqual(["blocks"]);
  });

  it("requires a complete profile only at publish", () => {
    const draft = {
      schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
      profile: { bio: "Sound designer." },
    };
    expect(pageDocumentV1DraftSchema.safeParse(draft).success).toBe(true);
    expect(
      pageDocumentV1PublishSchema.safeParse({
        ...publishDocument([]),
        profile: { bio: "Sound designer." },
      }).success,
    ).toBe(false);
    expect(
      pageDocumentV1PublishSchema.safeParse({
        ...publishDocument([]),
        profile: {},
      }).success,
    ).toBe(false);
  });

  it("bounds the profile fields in both contexts", () => {
    const cases: ReadonlyArray<readonly [string, unknown]> = [
      ["displayName", "d".repeat(limits.content.displayName + 1)],
      ["bio", "b".repeat(limits.text.bio + 1)],
    ];
    for (const [field, value] of cases) {
      expect(
        pageDocumentV1DraftSchema.safeParse({
          schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
          profile: { [field]: value },
        }).success,
      ).toBe(false);
      expect(
        pageDocumentV1PublishSchema.safeParse({
          ...publishDocument([]),
          profile: { displayName: "Asha Brown", [field]: value },
        }).success,
      ).toBe(false);
    }
  });

  it("accepts a page-scoped avatar and independent profile links (D234, D235, D238)", () => {
    const profile = {
      displayName: "Asha Brown",
      bio: "Sound designer.",
      avatarAssetId: ASSET_ID,
      links: [
        { network: "instagram", url: "https://instagram.com/asha" },
        { network: "email", url: "mailto:hello@asha.example" },
        { network: "phone", url: "tel:+12345678901" },
      ],
    };
    const published = pageDocumentV1PublishSchema.safeParse({
      ...publishDocument([]),
      profile,
    });
    expect(published.success).toBe(true);
    expect(
      published.success ? published.data.profile : undefined,
    ).toStrictEqual(profile);

    // Draft links may be unfinished until Publish.
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: {
          avatarAssetId: ASSET_ID,
          links: [{ network: "instagram" }],
        },
      }).success,
    ).toBe(true);
  });

  it("bounds profile avatar and links and requires complete links at publish", () => {
    for (const avatarAssetId of ["not-a-uuid", 42, ""]) {
      expect(
        pageDocumentV1DraftSchema.safeParse({
          schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
          profile: { displayName: "Asha Brown", avatarAssetId },
        }).success,
      ).toBe(false);
    }

    const tooManyLinks = Array.from(
      { length: limits.content.linksPerPlacement + 1 },
      () => ({ network: "website", url: "https://asha.example" }),
    );
    for (const context of ["draft", "publish"] as const) {
      const document =
        context === "draft"
          ? {
              schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
              profile: { displayName: "Asha Brown", links: tooManyLinks },
            }
          : {
              ...publishDocument([]),
              profile: { displayName: "Asha Brown", links: tooManyLinks },
            };
      const parsed =
        context === "draft"
          ? pageDocumentV1DraftSchema.safeParse(document)
          : pageDocumentV1PublishSchema.safeParse(document);
      expect(parsed.success).toBe(false);
    }

    // Network host rules apply to the profile list too.
    expect(
      pageDocumentV1DraftSchema.safeParse({
        schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
        profile: {
          links: [
            { network: "instagram", url: "https://not-instagram.example/asha" },
          ],
        },
      }).success,
    ).toBe(false);

    // Publishing requires each profile link to be complete.
    expect(
      pageDocumentV1PublishSchema.safeParse({
        ...publishDocument([]),
        profile: {
          displayName: "Asha Brown",
          links: [{ network: "instagram" }],
        },
      }).success,
    ).toBe(false);
  });

  it("keeps the bio as plain text so markup is never interpreted as document structure", () => {
    const bio = "I write <b>plain</b> text, not HTML.";
    const parsed = pageDocumentV1PublishSchema.parse({
      ...publishDocument([]),
      profile: { displayName: "Asha Brown", bio },
    });
    expect(parsed.profile.bio).toBe(bio);
  });

  it("links field errors to the offending document field", () => {
    const displayName = pageDocumentV1DraftSchema.safeParse({
      schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION,
      profile: { displayName: "" },
    });
    expect(displayName.error?.issues[0]?.path).toEqual([
      "profile",
      "displayName",
    ]);

    const blockTitle = pageDocumentV1PublishSchema.safeParse(
      publishDocument([
        block("link", {
          title: "t".repeat(limits.text.linkTitle + 1),
          destination: "https://asha.example/album",
        }),
      ]),
    );
    expect(blockTitle.error?.issues[0]?.path).toEqual([
      "blocks",
      0,
      "data",
      "title",
    ]);

    const blockId = pageDocumentV1PublishSchema.safeParse(
      publishDocument([{ ...block("divider", {}), id: "spoofed" }]),
    );
    expect(blockId.error?.issues[0]?.path).toEqual(["blocks", 0, "id"]);

    const nodes = pageDocumentV1PublishSchema.safeParse(
      publishDocument([block("text", { nodes: [] })]),
    );
    expect(nodes.error?.issues[0]?.path).toEqual([
      "blocks",
      0,
      "data",
      "nodes",
    ]);
  });
});

describe("fixtures", () => {
  it("keeps the v1 draft fixture safe-partial", () => {
    expect(pageDocumentV1DraftSchema.safeParse(draftFixture).success).toBe(
      true,
    );
    expect(pageDocumentSchema.safeParse(draftFixture).success).toBe(true);
    expect(pageDocumentV1PublishSchema.safeParse(draftFixture).success).toBe(
      false,
    );
  });

  it("publishes the v1 published fixture in every context", () => {
    expect(pageDocumentV1PublishSchema.safeParse(publishFixture).success).toBe(
      true,
    );
    expect(pageDocumentPublishSchema.safeParse(publishFixture).success).toBe(
      true,
    );
    expect(pageDocumentV1DraftSchema.safeParse(publishFixture).success).toBe(
      true,
    );
    expect(pageDocumentSchema.safeParse(publishFixture).success).toBe(true);
  });

  it("preserves the future fixture verbatim and outside the v1 schemas", () => {
    expect(pageDocumentSchema.safeParse(futureFixture).success).toBe(true);
    expect(futurePageDocumentSchema.safeParse(futureFixture).success).toBe(
      true,
    );
    expect(pageDocumentV1DraftSchema.safeParse(futureFixture).success).toBe(
      false,
    );
    const parsed = pageDocumentSchema.parse(futureFixture);
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(futureFixture);
  });
});

describe("growth block boundaries (D229, D233, T06.09)", () => {
  const CORE_BLOCK_TYPES = [
    "link",
    "header",
    "text",
    "divider",
    "image",
    "social-icons",
    "video",
    "music",
  ] as const;

  const unsupportedBlockTypes = [
    "contact",
    "contact-form",
    "newsletter",
    "quiz",
    "booking",
    "product",
    "donation",
    "embed",
  ] as const;

  it("keeps the per-type draft and publish registries to the eight core types", () => {
    expect(Object.keys(blockDraftSchemas)).toEqual(CORE_BLOCK_TYPES);
    expect(Object.keys(blockPublishSchemas)).toEqual(CORE_BLOCK_TYPES);
    expect(Object.keys(blockDraftSchemas)).toEqual(
      Object.keys(blockPublishSchemas),
    );
  });

  it("exposes complete publish schemas per core type without widening the union", () => {
    for (const type of CORE_BLOCK_TYPES) {
      expect(blockPublishSchemas[type]).toBeDefined();
      expect(
        blockPublishSchemas[type].safeParse(
          block(type, { notConfigured: true }),
        ).success,
      ).toBe(false);
    }
  });

  it.each(unsupportedBlockTypes)(
    "rejects unsupported %s blocks from v1 drafts and publishable documents",
    (type) => {
      const envelope = block(type, { label: "Future block" });
      expect(blockDraftSchema.safeParse(envelope).success).toBe(false);
      expect(blockPublishSchema.safeParse(envelope).success).toBe(false);
      expect(
        pageDocumentV1DraftSchema.safeParse(publishDocument([envelope]))
          .success,
      ).toBe(false);
      expect(
        pageDocumentV1PublishSchema.safeParse(publishDocument([envelope]))
          .success,
      ).toBe(false);
      expect(
        pageDocumentSchema.safeParse(publishDocument([envelope])).success,
      ).toBe(false);
    },
  );

  it("preserves a future-version document with unused growth blocks verbatim", () => {
    const future = {
      schemaVersion: PAGE_DOCUMENT_SCHEMA_VERSION + 1,
      blocks: [
        {
          ...block("newsletter", { listId: "future-list" }),
          futureField: { nested: true },
        },
        { ...block("quiz", { questions: [] }), futureField: "keep me" },
        { ...block("booking", { eventId: "future-event" }) },
      ],
      futureMetadata: { theme: "v2" },
    };
    expect(pageDocumentV1DraftSchema.safeParse(future).success).toBe(false);
    expect(pageDocumentV1PublishSchema.safeParse(future).success).toBe(false);
    expect(futurePageDocumentSchema.safeParse(future).success).toBe(true);
    const parsed = pageDocumentSchema.parse(future);
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(future);
  });
});

const futureBoundedJsonValue = fc.oneof(
  fc.constant(null),
  fc.boolean(),
  fc.integer(),
  fc.string({ maxLength: 64 }),
  fc.array(fc.integer(), { maxLength: 4 }),
);
const futureExtras = fc.dictionary(
  fc.stringMatching(/^[a-z]{1,12}$/u),
  futureBoundedJsonValue,
  { minKeys: 0, maxKeys: 8 },
);
const futureDocument = fc
  .tuple(fc.integer({ min: 2, max: 999 }), futureExtras)
  .map(([version, extras]) => ({ ...extras, schemaVersion: version }));

describe("future version preservation (D233)", () => {
  it("round-trips arbitrary future documents without editing content", () => {
    fc.assert(
      fc.property(futureDocument, (document) => {
        const parsed = pageDocumentSchema.safeParse(document);
        expect(parsed.success).toBe(true);
        if (parsed.success) {
          expect(JSON.parse(JSON.stringify(parsed.data))).toEqual(document);
        }
      }),
    );
  });

  it("rejects a future document over the byte cap", () => {
    const oversized = {
      schemaVersion: 2,
      payload: "a".repeat(CAP_BYTES + 1),
    };
    expect(pageDocumentSchema.safeParse(oversized).success).toBe(false);
    expect(futurePageDocumentSchema.safeParse(oversized).success).toBe(false);
  });
});

describe("document byte cap (D233)", () => {
  it("enforces the cap on the draft context", () => {
    const small = draftWithTextBlocks(10, 100);
    expect(jsonBytes(small)).toBeLessThan(CAP_BYTES);
    expect(pageDocumentV1DraftSchema.safeParse(small).success).toBe(true);

    const large = draftWithTextBlocks(40, 100);
    expect(jsonBytes(large)).toBeGreaterThan(CAP_BYTES);
    expect(pageDocumentV1DraftSchema.safeParse(large).success).toBe(false);
  });

  it("accepts a draft at exactly the cap and refuses one byte over", () => {
    const atCap = textDraftOfExactBytes(CAP_BYTES);
    expect(jsonBytes(atCap)).toBe(CAP_BYTES);
    expect(pageDocumentV1DraftSchema.safeParse(atCap).success).toBe(true);

    const oneOver = textDraftOfExactBytes(CAP_BYTES + 1);
    expect(jsonBytes(oneOver)).toBe(CAP_BYTES + 1);
    expect(pageDocumentV1DraftSchema.safeParse(oneOver).success).toBe(false);
  });

  it("accepts a document exactly when its bytes fit the cap", () => {
    fc.assert(
      fc.property(fc.integer({ min: 20, max: 40 }), (fullBlocks) => {
        const document = draftWithTextBlocks(fullBlocks, 100);
        const withinCap = jsonBytes(document) <= CAP_BYTES;
        expect(pageDocumentV1DraftSchema.safeParse(document).success).toBe(
          withinCap,
        );
      }),
    );
  });
});

describe("text tree properties", () => {
  it("accepts a text tree exactly when its recursive node count fits", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 300, max: 700 }),
        fc.integer({ min: 1, max: 2 }),
        (paragraphCount, runsPerParagraph) => {
          const nodes = Array.from({ length: paragraphCount }, () =>
            paragraph(Array.from({ length: runsPerParagraph }, () => run("a"))),
          );
          const nodeCount = paragraphCount * (1 + runsPerParagraph);
          expect(textNodesSchema.safeParse(nodes).success).toBe(
            nodeCount <= limits.content.nodesPerBlock,
          );
        },
      ),
    );
  });

  it("accepts list nesting exactly within three levels", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), (depth) => {
        expect(textNodesSchema.safeParse([listToDepth(depth)]).success).toBe(
          depth <= 3,
        );
      }),
    );
  });
});

describe("destination properties (D235)", () => {
  it("accepts generated https and http hosts without credentials", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 60 }), (hostLength) => {
        const host = `${"a".repeat(hostLength)}.example`;
        expect(
          linkDestinationSchema.safeParse(`https://${host}/page`).success,
        ).toBe(true);
        expect(linkDestinationSchema.safeParse(`http://${host}`).success).toBe(
          true,
        );
        expect(
          linkDestinationSchema.safeParse(`https://user@${host}/`).success,
        ).toBe(false);
        expect(
          linkDestinationSchema.safeParse(`https://user:pass@${host}/`).success,
        ).toBe(false);
      }),
    );
  });

  it("accepts tel destinations exactly between the digit bounds", () => {
    fc.assert(
      fc.property(fc.integer({ min: 4, max: 18 }), (digitCount) => {
        const digits = "1".repeat(digitCount);
        expect(linkDestinationSchema.safeParse(`tel:+${digits}`).success).toBe(
          digitCount >= 7 && digitCount <= 15,
        );
      }),
    );
  });

  it("accepts single-recipient mailto destinations only", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20 }), (localLength) => {
        const address = `${"a".repeat(localLength)}@asha.example`;
        expect(
          linkDestinationSchema.safeParse(`mailto:${address}`).success,
        ).toBe(true);
        expect(
          linkDestinationSchema.safeParse(`mailto:${address}?subject=hi`)
            .success,
        ).toBe(false);
        expect(
          linkDestinationSchema.safeParse(`mailto:${address},ben@example.com`)
            .success,
        ).toBe(false);
      }),
    );
  });
});

describe("page document types", () => {
  it("pins the eight M1 block types", () => {
    expectTypeOf<BlockType>().toEqualTypeOf<
      | "link"
      | "header"
      | "text"
      | "divider"
      | "image"
      | "social-icons"
      | "video"
      | "music"
    >();
  });

  it("pins the twelve social networks", () => {
    expectTypeOf<SocialNetwork>().toEqualTypeOf<
      | "instagram"
      | "youtube"
      | "tiktok"
      | "linkedin"
      | "x"
      | "facebook"
      | "threads"
      | "github"
      | "spotify"
      | "website"
      | "email"
      | "phone"
    >();
    expect(socialNetworkSchema.options).toEqual([
      "instagram",
      "youtube",
      "tiktok",
      "linkedin",
      "x",
      "facebook",
      "threads",
      "github",
      "spotify",
      "website",
      "email",
      "phone",
    ]);
  });

  it("keeps the entry union to the v1 draft plus future documents", () => {
    expectTypeOf<PageDocument>().toEqualTypeOf<
      PageDocumentV1Draft | FuturePageDocument
    >();
  });
});
