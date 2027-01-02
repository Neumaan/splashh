import { describe, expect, it } from "vitest";

import publishFixture from "./fixtures/page-document/v1-published.json";
import {
  collectAssetReferences,
  collectBlockPublishReadinessIssues,
  collectPublishReviewIssues,
  collectThemeFontIssues,
  fontIssuesForSelections,
  pageDocumentV1DraftSchema,
  pagesReviewPublishInputSchema,
  pagesReviewPublishOutputSchema,
  publishReviewIssueSchema,
  themeFontPolicy,
  type PageDocumentV1Draft,
  type ThemeFontPolicy,
  type ThemeTypography,
} from "../index";
import { themePresets } from "@saas/config/themes";

/**
 * Table-driven readiness coverage for the shared publish-review contract
 * (T06.12, D231–D233, D235, D237, D238): every ticket-listed issue kind is
 * produced for a document that holds it, every issue is linked to its field,
 * a complete document reviews clean, and future versions are preserved and
 * reported rather than edited or dropped.
 */

const BLOCK_ID = "01980400-0000-7000-8000-000000000001";
const OTHER_BLOCK_ID = "01980400-0000-7000-8000-000000000002";
const ASSET_ID = "01980400-0000-7000-8000-0000000000f1";
const OTHER_ASSET_ID = "01980400-0000-7000-8000-0000000000f2";

function envelope(
  data: Record<string, unknown>,
  id: string = BLOCK_ID,
): Record<string, unknown> {
  return {
    id,
    placement: {},
    visibility: { hidden: false, pinned: false },
    ...data,
  };
}

function draftDocument(
  blocks: readonly Record<string, unknown>[],
  profile?: Record<string, unknown>,
): PageDocumentV1Draft {
  const document = {
    schemaVersion: 1,
    ...(profile === undefined ? {} : { profile }),
    ...(blocks.length === 0 ? {} : { blocks }),
  };
  const parsed = pageDocumentV1DraftSchema.safeParse(document);
  if (!parsed.success) {
    throw new Error(
      `invalid draft fixture: ${JSON.stringify(parsed.error.issues)}`,
    );
  }
  return parsed.data;
}

function issuesOf(document: unknown) {
  return collectPublishReviewIssues(document).map((issue) => ({
    kind: issue.kind,
    blockId: issue.blockId,
    field: issue.field,
  }));
}

describe("collectPublishReviewIssues", () => {
  it("reviews a complete published document as ready", () => {
    expect(collectPublishReviewIssues(publishFixture)).toEqual([]);
  });

  it("reviews an empty page with a complete profile as ready", () => {
    expect(
      issuesOf({
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [],
      }),
    ).toEqual([]);
  });

  it.each([
    [
      "missing profile",
      { schemaVersion: 1 },
      "incomplete-input",
      null,
      "profile",
    ],
    [
      "missing display name",
      { schemaVersion: 1, profile: {} },
      "incomplete-input",
      null,
      "profile.displayName",
    ],
    [
      "missing blocks array",
      { schemaVersion: 1, profile: { displayName: "Asha" } },
      "structural",
      null,
      "blocks",
    ],
    [
      "link block with no data",
      {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [envelope({ type: "link", data: {} })],
      },
      "incomplete-input",
      BLOCK_ID,
      "data.title",
    ],
    [
      "header without text",
      {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [envelope({ type: "header", data: {} })],
      },
      "incomplete-input",
      BLOCK_ID,
      "data.text",
    ],
    [
      "image without an asset id",
      {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [envelope({ type: "image", data: {} })],
      },
      "incomplete-input",
      BLOCK_ID,
      "data.assetId",
    ],
    [
      "video without a share url",
      {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [envelope({ type: "video", data: {} })],
      },
      "incomplete-input",
      BLOCK_ID,
      "data.url",
    ],
    [
      "social icons without items",
      {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [envelope({ type: "social-icons", data: {} })],
      },
      "incomplete-input",
      BLOCK_ID,
      "data.items",
    ],
  ])(
    "reports %s as incomplete input linked to its field",
    (_name, document, kind, blockId, field) => {
      expect(issuesOf(document)).toContainEqual({
        kind,
        blockId,
        field,
      });
    },
  );

  it("collects every publish-required field of one incomplete link", () => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [envelope({ type: "link", data: {} })],
    });
    expect(issues).toEqual([
      { kind: "incomplete-input", blockId: BLOCK_ID, field: "data.title" },
      {
        kind: "incomplete-input",
        blockId: BLOCK_ID,
        field: "data.destination",
      },
    ]);
  });

  it.each([
    [
      "an off-scheme destination",
      envelope({
        type: "link",
        data: { title: "Album", destination: "ftp://asha.example/album" },
      }),
      "destination",
      "data.destination",
    ],
    [
      "a javascript destination",
      envelope({
        type: "link",
        data: { title: "Album", destination: "javascript:alert(1)" },
      }),
      "destination",
      "data.destination",
    ],
    [
      "a social url on the wrong network",
      envelope({
        type: "social-icons",
        data: {
          items: [{ network: "instagram", url: "https://github.com/asha" }],
        },
      }),
      "destination",
      "data.items.0.url",
    ],
    [
      "an unsupported video share url",
      envelope({
        type: "video",
        data: { url: "https://asha.example/watch?v=abc" },
      }),
      "destination",
      "data.url",
    ],
    [
      "a linked image with an invalid destination",
      envelope({
        type: "image",
        data: {
          assetId: ASSET_ID,
          role: "decorative",
          alt: "",
          destination: "not-a-url",
        },
      }),
      "destination",
      "data.destination",
    ],
  ])("classifies %s as a destination issue", (_name, block, kind, field) => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [block],
    });
    expect(issues).toContainEqual({ kind, blockId: BLOCK_ID, field });
  });

  it("classifies a reversed schedule window as a schedule issue", () => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        envelope({
          type: "divider",
          data: {},
          visibility: {
            hidden: false,
            pinned: false,
            startsAt: "2026-12-23T10:00:00Z",
            endsAt: "2026-12-23T09:00:00Z",
            timeZone: "Europe/Berlin",
          },
        }),
      ],
    });
    expect(issues).toContainEqual({
      kind: "schedule",
      blockId: BLOCK_ID,
      field: "visibility.endsAt",
    });
  });

  it("classifies a malformed schedule instant as a schedule issue", () => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        envelope({
          type: "divider",
          data: {},
          visibility: {
            hidden: false,
            pinned: false,
            startsAt: "not-an-instant",
          },
        }),
      ],
    });
    expect(issues).toContainEqual({
      kind: "schedule",
      blockId: BLOCK_ID,
      field: "visibility.startsAt",
    });
  });

  it.each([
    [
      "an over-limit header",
      envelope({
        type: "header",
        data: { text: "Selected work".repeat(20) },
      }),
      "data.text",
    ],
    [
      "a text block past the visible character cap",
      envelope({
        type: "text",
        data: {
          nodes: [
            {
              type: "paragraph",
              children: [{ type: "text", value: "a".repeat(10_001) }],
            },
          ],
        },
      }),
      "data.nodes",
    ],
  ])("classifies %s as a structural issue", (_name, block, field) => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [block],
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues).toContainEqual({
      kind: "structural",
      blockId: BLOCK_ID,
      field,
    });
  });

  it("reports an unregistered block type as a structural issue", () => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [envelope({ type: "newsletter", data: {} })],
    });
    expect(issues).toContainEqual({
      kind: "structural",
      blockId: BLOCK_ID,
      field: "type",
    });
  });

  it("reports structural issues for a document that fails the draft schema", () => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [{ id: BLOCK_ID, type: "link" }],
    });
    expect(issues.length).toBeGreaterThan(0);
    // A block with no data at all is unconfigured content: incomplete input.
    expect(issues).toContainEqual({
      kind: "incomplete-input",
      blockId: BLOCK_ID,
      field: "data",
    });
    // Missing envelope keys are structural, still linked to the block.
    expect(issues).toContainEqual({
      kind: "structural",
      blockId: BLOCK_ID,
      field: "placement",
    });
    expect(issues.some((issue) => issue.blockId === BLOCK_ID)).toBe(true);
  });

  it("preserves and reports a future-version document instead of validating it", () => {
    expect(issuesOf({ schemaVersion: 2, blocks: [] })).toEqual([
      { kind: "structural", blockId: null, field: "schemaVersion" },
    ]);
  });

  it("keeps a meaningful image without alt as incomplete input at publish", () => {
    const issues = issuesOf({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        envelope({
          type: "image",
          data: { assetId: ASSET_ID, role: "meaningful" },
        }),
      ],
    });
    expect(issues).toContainEqual({
      kind: "incomplete-input",
      blockId: BLOCK_ID,
      field: "data.alt",
    });
  });

  it("never reports issues for invalid values a draft cannot even hold", () => {
    // The collector is total: garbage documents become structural issues.
    expect(issuesOf(null)).toEqual([
      { kind: "structural", blockId: null, field: "document" },
    ]);
    expect(issuesOf(undefined)).toEqual([
      { kind: "structural", blockId: null, field: "document" },
    ]);
  });

  it("produces issues that satisfy the shared review issue schema", () => {
    const issues = collectPublishReviewIssues({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        envelope({
          type: "image",
          data: { assetId: ASSET_ID, role: "meaningful" },
        }),
      ],
    });
    for (const issue of issues) {
      expect(publishReviewIssueSchema.safeParse(issue).success).toBe(true);
    }
  });
});

describe("collectAssetReferences", () => {
  it("collects image asset ids and link thumbnails with their fields", () => {
    const document = draftDocument([
      envelope(
        {
          type: "image",
          data: { assetId: ASSET_ID, role: "decorative", alt: "" },
        },
        BLOCK_ID,
      ),
      envelope(
        {
          type: "link",
          data: {
            title: "Album",
            destination: "https://asha.example/album",
            thumbnailAssetId: OTHER_ASSET_ID,
          },
        },
        OTHER_BLOCK_ID,
      ),
    ]);
    expect(collectAssetReferences(document)).toEqual([
      { blockId: BLOCK_ID, field: "data.assetId", assetId: ASSET_ID },
      {
        blockId: OTHER_BLOCK_ID,
        field: "data.thumbnailAssetId",
        assetId: OTHER_ASSET_ID,
      },
    ]);
  });

  it("collects the page-profile avatar reference with a null block id (T06.13)", () => {
    const document = draftDocument([], {
      displayName: "Asha Brown",
      avatarAssetId: ASSET_ID,
    });
    expect(collectAssetReferences(document)).toEqual([
      { blockId: null, field: "profile.avatarAssetId", assetId: ASSET_ID },
    ]);
    expect(
      collectAssetReferences({
        schemaVersion: 1,
        profile: { displayName: "Asha Brown", avatarAssetId: ASSET_ID },
      }),
    ).toEqual([
      { blockId: null, field: "profile.avatarAssetId", assetId: ASSET_ID },
    ]);
    expect(
      collectAssetReferences({
        schemaVersion: 1,
        profile: { displayName: "Asha Brown" },
      }),
    ).toEqual([]);
  });

  it("skips placements whose asset id is still unset", () => {
    const document = draftDocument([envelope({ type: "image", data: {} })]);
    expect(collectAssetReferences(document)).toEqual([]);
  });

  it("keeps repeated references to one asset for every field that needs them", () => {
    const document = draftDocument([
      envelope(
        {
          type: "image",
          data: { assetId: ASSET_ID, role: "decorative", alt: "" },
        },
        BLOCK_ID,
      ),
      envelope(
        {
          type: "image",
          data: { assetId: ASSET_ID, role: "decorative", alt: "" },
        },
        OTHER_BLOCK_ID,
      ),
    ]);
    expect(collectAssetReferences(document)).toHaveLength(2);
    expect(
      collectAssetReferences(document).every((ref) => ref.assetId === ASSET_ID),
    ).toBe(true);
  });

  it("still collects asset references on valid blocks when another block fails draft validation", () => {
    const references = collectAssetReferences({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        envelope(
          {
            type: "link",
            data: { title: "Bad", destination: "ftp://asha.example/bad" },
          },
          BLOCK_ID,
        ),
        envelope(
          {
            type: "image",
            data: { assetId: ASSET_ID },
          },
          OTHER_BLOCK_ID,
        ),
      ],
    });
    expect(references).toEqual([
      { blockId: OTHER_BLOCK_ID, field: "data.assetId", assetId: ASSET_ID },
    ]);
  });
});

describe("collectBlockPublishReadinessIssues", () => {
  it("reports a complete block clean and an unconfigured link incomplete", () => {
    expect(
      collectBlockPublishReadinessIssues({
        id: BLOCK_ID,
        placement: {},
        visibility: {},
        type: "divider",
        data: {},
      }),
    ).toEqual([]);
    expect(
      collectBlockPublishReadinessIssues({
        id: BLOCK_ID,
        placement: {},
        visibility: {},
        type: "link",
        data: {},
      }),
    ).toEqual([
      { kind: "incomplete-input", blockId: BLOCK_ID, field: "data.title" },
      {
        kind: "incomplete-input",
        blockId: BLOCK_ID,
        field: "data.destination",
      },
    ]);
  });

  it("classifies a block-level invalid destination through the shared vocabulary", () => {
    expect(
      collectBlockPublishReadinessIssues({
        id: BLOCK_ID,
        placement: {},
        visibility: {},
        type: "link",
        data: { title: "Album", destination: "ftp://asha.example/album" },
      }),
    ).toEqual([
      { kind: "destination", blockId: BLOCK_ID, field: "data.destination" },
    ]);
  });
});

describe("pages.reviewPublish contract", () => {
  it("accepts a v1 draft document as the current working state", () => {
    const parsed = pagesReviewPublishInputSchema.safeParse({
      pageId: BLOCK_ID,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [],
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts a preserved future-version document", () => {
    const parsed = pagesReviewPublishInputSchema.safeParse({
      pageId: BLOCK_ID,
      document: { schemaVersion: 9, unknown: "shape" },
    });
    expect(parsed.success).toBe(true);
  });

  it("accepts a v1 draft with invalid destination or schedule so the handler classifies it", () => {
    const parsed = pagesReviewPublishInputSchema.safeParse({
      pageId: BLOCK_ID,
      document: {
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [
          envelope({
            type: "link",
            visibility: {
              hidden: false,
              pinned: false,
              startsAt: "2026-12-23T10:00:00Z",
              endsAt: "2026-12-23T09:00:00Z",
              timeZone: "Europe/Berlin",
            },
            data: {
              title: "Latest album",
              destination: "ftp://asha.example/album",
            },
          }),
        ],
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("caps deeply nested field paths to the contract limit", () => {
    const nestedKey = "a".repeat(300);
    const issues = collectPublishReviewIssues({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        envelope({
          type: "link",
          data: { [nestedKey]: "unexpected" },
        }),
      ],
    });
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) {
      expect(publishReviewIssueSchema.safeParse(issue).success).toBe(true);
    }
  });

  it("rejects a malformed document at the boundary", () => {
    expect(
      pagesReviewPublishInputSchema.safeParse({
        pageId: BLOCK_ID,
        document: { nope: true },
      }).success,
    ).toBe(false);
  });

  it("shapes the readiness outcome with the shared issue schema", () => {
    const blocked = pagesReviewPublishOutputSchema.safeParse({
      status: "blocked",
      issues: [
        { kind: "asset", blockId: BLOCK_ID, field: "data.assetId" },
        {
          kind: "incomplete-input",
          blockId: null,
          field: "profile.displayName",
        },
      ],
    });
    expect(blocked.success).toBe(true);
    const ready = pagesReviewPublishOutputSchema.safeParse({
      status: "ready",
      issues: [],
    });
    expect(ready.success).toBe(true);
    expect(
      pagesReviewPublishOutputSchema.safeParse({
        status: "unknown",
        issues: [],
      }).success,
    ).toBe(false);
  });

  it("maps malformed non-UUID block ids to null so issues satisfy the output schema", () => {
    const issues = collectPublishReviewIssues({
      schemaVersion: 1,
      profile: { displayName: "Asha" },
      blocks: [
        {
          id: "not-a-uuid",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "link",
          data: {},
        },
      ],
    });
    expect(issues.length).toBeGreaterThan(0);
    for (const issue of issues) {
      expect(issue.blockId).toBeNull();
      expect(publishReviewIssueSchema.safeParse(issue).success).toBe(true);
    }
  });
});

interface ThemeFixture {
  mode: unknown;
  light: PresetAppearance;
  dark: PresetAppearance;
  typeDefaults?: Record<string, unknown>;
  overrides?: Record<string, unknown>;
}

type PresetAppearance = (typeof themePresets)[number]["light"];

/** A complete theme built from the first launch preset, as a fixture base. */
function peachThemeFixture(): ThemeFixture {
  const preset = themePresets[0];
  if (preset === undefined) {
    throw new Error("missing preset fixture");
  }
  return {
    mode: preset.defaultMode,
    light: { ...preset.light, typography: { ...preset.light.typography } },
    dark: { ...preset.dark, typography: { ...preset.dark.typography } },
  };
}

/** One variant's typography with a patch applied, keeping the typed shape. */
function withVariantTypography(
  theme: ThemeFixture,
  variant: "light" | "dark",
  patch: Partial<ThemeTypography>,
): ThemeFixture {
  const values = theme[variant];
  return {
    ...theme,
    [variant]: {
      ...values,
      typography: { ...values.typography, ...patch },
    },
  };
}

/** Parses the theme into a valid draft document or fails the fixture. */
function draftWithTheme(theme: ThemeFixture): unknown {
  const document = {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown", bio: "Sound designer." },
    blocks: [],
    theme,
  };
  const parsed = pageDocumentV1DraftSchema.safeParse(document);
  if (!parsed.success) {
    throw new Error(
      `invalid draft fixture: ${JSON.stringify(parsed.error.issues)}`,
    );
  }
  return parsed.data;
}

describe("theme font readiness (T08.03)", () => {
  const FONT_ASSET_ID = "01980400-0000-7000-8000-0000000000f3";

  it("reviews the shipped starter pair clean", () => {
    expect(collectThemeFontIssues(draftWithTheme(peachThemeFixture()))).toEqual(
      [],
    );
  });

  it("blocks a curated family whose files have not shipped (O-S8-06), never substituting", () => {
    const theme = withVariantTypography(peachThemeFixture(), "light", {
      headingFont: "lora",
    });
    const issues = collectPublishReviewIssues(draftWithTheme(theme));
    expect(issues).toContainEqual({
      kind: "font",
      blockId: null,
      field: "theme.light.typography.headingFont",
      reason: "font_delivery.family_pending",
    });
  });

  it("blocks an uploaded font from public delivery (O-S6-01, T13.01)", () => {
    const theme = withVariantTypography(peachThemeFixture(), "dark", {
      bodyFontAssetId: FONT_ASSET_ID,
    });
    const issues = collectPublishReviewIssues(draftWithTheme(theme));
    expect(issues).toContainEqual({
      kind: "font",
      blockId: null,
      field: "theme.dark.typography.bodyFontAssetId",
      reason: "font_delivery.uploaded",
    });
  });

  it("reports a block-level font override against its block", () => {
    const theme = peachThemeFixture();
    theme.overrides = {
      blocks: {
        [BLOCK_ID]: {
          typography: { headingFont: "space-mono" },
        },
      },
    };
    const issues = collectPublishReviewIssues(draftWithTheme(theme));
    expect(issues).toContainEqual({
      kind: "font",
      blockId: BLOCK_ID,
      field: "theme.typography.headingFont",
      reason: "font_delivery.family_pending",
    });
  });

  it("reports a combination over the initial-font ceiling with the contributing fonts' field", () => {
    // Policy seam: the confirmed policy cannot exceed today (the config test
    // pins every combination inside D223's ceiling), so the classification is
    // proven against a policy whose ceiling the current families exceed.
    const ceilingTooSmall: ThemeFontPolicy = {
      ...themeFontPolicy,
      ceilingBytes: 1,
    };
    const issues = fontIssuesForSelections(
      [
        {
          blockId: null,
          field: "theme.light.typography.headingFont",
          font: "bricolage-grotesque",
          assetId: undefined,
        },
        {
          blockId: null,
          field: "theme.light.typography.bodyFont",
          font: "dm-sans",
          assetId: undefined,
        },
      ],
      ceilingTooSmall,
    );
    expect(issues).toEqual([
      {
        kind: "font",
        blockId: null,
        field: "theme.typography",
        reason: "font_budget.exceeded",
      },
    ]);
  });

  it("keeps every delivered-family combination free of budget issues", () => {
    const issues = fontIssuesForSelections(
      [
        {
          blockId: null,
          field: "theme.light.typography.headingFont",
          font: "bricolage-grotesque",
          assetId: undefined,
        },
        {
          blockId: null,
          field: "theme.light.typography.bodyFont",
          font: "dm-sans",
          assetId: undefined,
        },
      ],
      themeFontPolicy,
    );
    expect(issues).toEqual([]);
  });

  it("collects uploaded font asset references from every theme home", () => {
    const theme = withVariantTypography(peachThemeFixture(), "light", {
      headingFontAssetId: ASSET_ID,
    });
    theme.overrides = {
      blocks: {
        [BLOCK_ID]: {
          typography: { headingFont: "dm-sans", bodyFontAssetId: ASSET_ID },
        },
      },
    };
    const references = collectAssetReferences(draftWithTheme(theme));
    expect(references).toContainEqual({
      blockId: null,
      field: "theme.light.typography.headingFontAssetId",
      assetId: ASSET_ID,
    });
    expect(references).toContainEqual({
      blockId: BLOCK_ID,
      field: "theme.typography.bodyFontAssetId",
      assetId: ASSET_ID,
    });
  });

  it("surfaces font issues on an otherwise publishable document", () => {
    const theme = withVariantTypography(peachThemeFixture(), "light", {
      headingFont: "playfair-display",
    });
    expect(collectPublishReviewIssues(draftWithTheme(theme))).toEqual([
      {
        kind: "font",
        blockId: null,
        field: "theme.light.typography.headingFont",
        reason: "font_delivery.family_pending",
      },
    ]);
  });
});

describe("section containers in publish review (T08.06)", () => {
  const SECTION_ID = "01980400-0000-7000-8000-0000000000e1";
  const CHILD_ID = "01980400-0000-7000-8000-0000000000b1";

  function sectionItem(
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      id: SECTION_ID,
      type: "section",
      name: "Work",
      visibility: { hidden: false, pinned: false },
      blocks: [
        envelope(
          {
            type: "link",
            data: {
              title: "Site",
              destination: "https://example.com",
            },
          },
          CHILD_ID,
        ),
      ],
      ...overrides,
    };
  }

  it("reviews a document with a complete section as ready", () => {
    expect(
      issuesOf({
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [sectionItem()],
      }),
    ).toEqual([]);
  });

  it("reports a missing section name as incomplete input linked to the section", () => {
    expect(
      issuesOf({
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [sectionItem({ name: undefined })],
      }),
    ).toEqual([
      { kind: "incomplete-input", blockId: SECTION_ID, field: "name" },
    ]);
  });

  it("reports an empty section at publish as incomplete input", () => {
    expect(
      issuesOf({
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [sectionItem({ blocks: [] })],
      }),
    ).toEqual([
      { kind: "incomplete-input", blockId: SECTION_ID, field: "blocks" },
    ]);
  });

  it("links a child field issue to the child block and its field", () => {
    expect(
      issuesOf({
        schemaVersion: 1,
        profile: { displayName: "Asha" },
        blocks: [
          sectionItem({
            blocks: [
              envelope(
                { type: "link", data: { title: "Unfinished" } },
                CHILD_ID,
              ),
            ],
          }),
        ],
      }),
    ).toEqual([
      {
        kind: "incomplete-input",
        blockId: CHILD_ID,
        field: "data.destination",
      },
    ]);
  });

  it("collects asset references from blocks nested in a section", () => {
    const document = draftDocument([
      sectionItem({
        blocks: [
          envelope(
            {
              type: "image",
              data: { assetId: ASSET_ID, role: "decorative", alt: "" },
            },
            CHILD_ID,
          ),
        ],
      }),
    ]);
    expect(collectAssetReferences(document)).toEqual([
      { blockId: CHILD_ID, field: "data.assetId", assetId: ASSET_ID },
    ]);
  });
});
