import { pageDocumentV1PublishSchema } from "@saas/api-contract";
import { describe, expect, it } from "vitest";

import { publishedShortLinks } from "../../src/short-links/provisioner";

const NOW = new Date("2026-12-23T10:00:00.000Z");

function document(blocks: readonly Record<string, unknown>[]) {
  return pageDocumentV1PublishSchema.parse({
    schemaVersion: 1,
    profile: { displayName: "Asha" },
    blocks: blocks.map((block) => ({
      id: "01980700-0000-7000-8000-000000000010",
      placement: {},
      visibility: {},
      ...block,
    })),
  });
}

describe("published short-link provisioning input (T07.03/T07.02)", () => {
  it("maps each web Link block to a stable block id and live target", () => {
    const doc = document([
      {
        id: "01980700-0000-7000-8000-000000000001",
        type: "link",
        data: {
          title: "Site",
          destination: "https://example.com/a",
          openInNewTab: true,
          highlight: false,
        },
      },
      {
        id: "01980700-0000-7000-8000-000000000002",
        type: "divider",
        data: {},
      },
    ]);
    expect(publishedShortLinks(doc, NOW)).toEqual([
      {
        blockId: "01980700-0000-7000-8000-000000000001",
        targetUrl: "https://example.com/a",
        enabled: true,
      },
    ]);
  });

  it("keeps contact links direct and disables hidden or expired web links", () => {
    const doc = document([
      {
        id: "01980700-0000-7000-8000-000000000001",
        type: "link",
        data: {
          title: "Email",
          destination: "mailto:asha@example.com",
          openInNewTab: false,
          highlight: false,
        },
      },
      {
        id: "01980700-0000-7000-8000-000000000002",
        type: "link",
        visibility: { hidden: true },
        data: {
          title: "Hidden",
          destination: "https://example.com/hidden",
          openInNewTab: false,
          highlight: false,
        },
      },
      {
        id: "01980700-0000-7000-8000-000000000003",
        type: "link",
        visibility: { endsAt: "2026-12-23T09:00:00.000Z" },
        data: {
          title: "Expired",
          destination: "https://example.com/expired",
          openInNewTab: false,
          highlight: false,
        },
      },
      {
        id: "01980700-0000-7000-8000-000000000004",
        type: "link",
        visibility: { startsAt: "2026-12-24T09:00:00.000Z" },
        data: {
          title: "Scheduled",
          destination: "https://example.com/scheduled",
          openInNewTab: false,
          highlight: false,
        },
      },
    ]);
    expect(publishedShortLinks(doc, NOW)).toEqual([
      {
        blockId: "01980700-0000-7000-8000-000000000002",
        targetUrl: "https://example.com/hidden",
        enabled: false,
      },
      {
        blockId: "01980700-0000-7000-8000-000000000003",
        targetUrl: "https://example.com/expired",
        enabled: false,
      },
      {
        blockId: "01980700-0000-7000-8000-000000000004",
        targetUrl: "https://example.com/scheduled",
        enabled: true,
      },
    ]);
  });
});
