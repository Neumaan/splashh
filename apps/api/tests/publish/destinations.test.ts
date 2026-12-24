import {
  linkDestinationKind,
  pageDocumentV1PublishSchema,
  type PageDocumentV1Publish,
} from "@saas/api-contract";
import { assert, property, stringMatching } from "fast-check";
import { describe, expect, it } from "vitest";

import {
  collectPublishDestinations,
  isPublishableWebDestination,
  uniqueDestinations,
} from "../../src/publish/destinations";

const NOW = new Date("2026-12-23T10:00:00.000Z");
const BLOCK_IDS = {
  link: "01980700-0000-7000-8000-000000000001",
  hidden: "01980700-0000-7000-8000-000000000002",
  expired: "01980700-0000-7000-8000-000000000003",
  future: "01980700-0000-7000-8000-000000000004",
  text: "01980700-0000-7000-8000-000000000005",
  image: "01980700-0000-7000-8000-000000000006",
  social: "01980700-0000-7000-8000-000000000007",
  video: "01980700-0000-7000-8000-000000000008",
  music: "01980700-0000-7000-8000-000000000009",
  contact: "01980700-0000-7000-8000-00000000000a",
} as const;

function block(
  id: string,
  type: string,
  data: Record<string, unknown>,
  visibility: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    placement: {},
    visibility: { hidden: false, pinned: false, ...visibility },
    type,
    data,
  };
}

function parseDocument(
  blocks: readonly Record<string, unknown>[],
  profileLinks: readonly Record<string, unknown>[] = [
    { network: "website", url: "https://asha.example/profile" },
    { network: "email", url: "mailto:hello@asha.example" },
    { network: "phone", url: "tel:+491701234567" },
  ],
) {
  return pageDocumentV1PublishSchema.parse({
    schemaVersion: 1,
    profile: {
      displayName: "Asha Brown",
      links: profileLinks,
    },
    blocks,
  });
}

function documentWithEveryDestination(): PageDocumentV1Publish {
  return parseDocument([
    block(BLOCK_IDS.link, "link", {
      title: "Album",
      destination: "https://asha.example/album",
    }),
    block(
      BLOCK_IDS.hidden,
      "link",
      { title: "Hidden", destination: "https://hidden.example/" },
      { hidden: true },
    ),
    block(
      BLOCK_IDS.expired,
      "link",
      { title: "Expired", destination: "https://expired.example/" },
      { endsAt: "2026-12-23T09:59:59.000Z" },
    ),
    block(
      BLOCK_IDS.future,
      "link",
      { title: "Future", destination: "https://future.example/" },
      { startsAt: "2027-01-01T09:00:00.000Z" },
    ),
    block(BLOCK_IDS.text, "text", {
      nodes: [
        {
          type: "paragraph",
          children: [
            { type: "text", value: "Read " },
            {
              type: "link",
              destination: "https://asha.example/notes",
              label: "notes",
            },
            {
              type: "link",
              destination: "mailto:inline@asha.example",
              label: "email",
            },
          ],
        },
        {
          type: "list",
          ordered: false,
          items: [
            {
              children: [
                {
                  type: "link",
                  destination: "https://asha.example/list",
                  label: "list",
                },
              ],
              sublist: {
                type: "list",
                ordered: false,
                items: [
                  {
                    children: [
                      {
                        type: "link",
                        destination: "https://asha.example/sublist",
                        label: "sublist",
                      },
                      {
                        type: "link",
                        destination: "tel:+491701234567",
                        label: "call",
                      },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    }),
    block(BLOCK_IDS.image, "image", {
      assetId: "01980700-0000-7000-8000-0000000000ff",
      role: "decorative",
      alt: "",
      destination: "https://asha.example/studio",
    }),
    block(BLOCK_IDS.social, "social-icons", {
      items: [
        { network: "instagram", url: "https://instagram.com/asha" },
        { network: "email", url: "mailto:social@asha.example" },
        { network: "phone", url: "tel:+491701234567" },
      ],
    }),
    block(BLOCK_IDS.video, "video", {
      url: "https://www.youtube.com/watch?v=01980200abc",
    }),
    block(BLOCK_IDS.music, "music", {
      url: "https://open.spotify.com/track/0198020012345678901234",
    }),
    block(BLOCK_IDS.contact, "link", {
      title: "Call",
      destination: "tel:+491701234567",
    }),
  ]);
}

describe("collectPublishDestinations", () => {
  it("collects every enabled external web destination with its field path", () => {
    const destinations = collectPublishDestinations(
      documentWithEveryDestination(),
      NOW,
    );

    expect(
      destinations.map((entry) => [
        entry.blockId,
        entry.field,
        entry.destination,
      ]),
    ).toStrictEqual([
      [null, "profile.links.0.url", "https://asha.example/profile"],
      [BLOCK_IDS.link, "data.destination", "https://asha.example/album"],
      [BLOCK_IDS.future, "data.destination", "https://future.example/"],
      [
        BLOCK_IDS.text,
        "data.nodes.0.children.1.destination",
        "https://asha.example/notes",
      ],
      [
        BLOCK_IDS.text,
        "data.nodes.1.items.0.children.0.destination",
        "https://asha.example/list",
      ],
      [
        BLOCK_IDS.text,
        "data.nodes.1.items.0.sublist.0.items.0.children.0.destination",
        "https://asha.example/sublist",
      ],
      [BLOCK_IDS.image, "data.destination", "https://asha.example/studio"],
      [BLOCK_IDS.social, "data.items.0.url", "https://instagram.com/asha"],
      [
        BLOCK_IDS.video,
        "data.url",
        "https://www.youtube.com/watch?v=01980200abc",
      ],
      [
        BLOCK_IDS.music,
        "data.url",
        "https://open.spotify.com/track/0198020012345678901234",
      ],
    ]);
  });

  it("skips hidden and expired blocks, including their inline links", () => {
    const document = parseDocument(
      [
        block(
          BLOCK_IDS.hidden,
          "text",
          {
            nodes: [
              {
                type: "paragraph",
                children: [
                  {
                    type: "link",
                    destination: "https://hidden.example/inline",
                    label: "hidden",
                  },
                ],
              },
            ],
          },
          { hidden: true },
        ),
        block(
          BLOCK_IDS.expired,
          "image",
          {
            assetId: "01980700-0000-7000-8000-0000000000ff",
            role: "decorative",
            alt: "",
            destination: "https://expired.example/image",
          },
          { endsAt: "2026-12-23T10:00:00.000Z" },
        ),
      ],
      [],
    );

    expect(collectPublishDestinations(document, NOW)).toStrictEqual([]);
  });

  it("keeps future scheduled destinations because they can appear without republishing", () => {
    const document = parseDocument(
      [
        block(
          BLOCK_IDS.future,
          "link",
          { title: "Future", destination: "https://future.example/" },
          { startsAt: "2027-01-01T09:00:00.000Z" },
        ),
      ],
      [],
    );
    expect(collectPublishDestinations(document, NOW)).toEqual([
      {
        blockId: BLOCK_IDS.future,
        field: "data.destination",
        destination: "https://future.example/",
      },
    ]);
  });

  it("deduplicates destinations in first-seen order", () => {
    const destinations = collectPublishDestinations(
      documentWithEveryDestination(),
      NOW,
    );
    const unique = uniqueDestinations([
      ...destinations,
      {
        blockId: null,
        field: "profile.links.0.url",
        destination: "https://asha.example/profile",
      },
    ]);
    expect(
      unique.filter((entry) => entry === "https://asha.example/profile"),
    ).toHaveLength(1);
    expect(unique[0]).toBe("https://asha.example/profile");
  });
});

describe("isPublishableWebDestination", () => {
  it("accepts only HTTPS on port 443 without embedded credentials", () => {
    expect(isPublishableWebDestination("https://asha.example/album")).toBe(
      true,
    );
    expect(isPublishableWebDestination("https://asha.example:443/album")).toBe(
      true,
    );
    expect(isPublishableWebDestination("http://asha.example/album")).toBe(
      false,
    );
    expect(isPublishableWebDestination("https://asha.example:8443/album")).toBe(
      false,
    );
    expect(
      isPublishableWebDestination("https://user:secret@asha.example/album"),
    ).toBe(false);
    expect(isPublishableWebDestination("https://user@asha.example/album")).toBe(
      false,
    );
    expect(isPublishableWebDestination("mailto:hello@asha.example")).toBe(
      false,
    );
    expect(isPublishableWebDestination("tel:+491701234567")).toBe(false);
    expect(isPublishableWebDestination("not a url")).toBe(false);
  });

  it("keeps publication eligibility inside the draft web-destination kind (fast-check)", () => {
    const label = stringMatching(/^[a-z0-9]{1,12}$/u);
    assert(
      property(label, (host) => {
        const https = `https://${host}.example/path`;
        expect(isPublishableWebDestination(https)).toBe(true);
        expect(linkDestinationKind(https)).toBe("web");
        expect(
          isPublishableWebDestination(https.replace("https:", "http:")),
        ).toBe(false);
        expect(
          isPublishableWebDestination(`https://${host}.example:8443/path`),
        ).toBe(false);
        expect(
          isPublishableWebDestination(`https://user:pass@${host}.example/`),
        ).toBe(false);
        return true;
      }),
      { numRuns: 100 },
    );
  });
});
