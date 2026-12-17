import { limits } from "@saas/config/limits";
import { describe, expect, it } from "vitest";

import {
  claimSlugInputSchema,
  pageStatusSchema,
  pageSummarySchema,
  pagesCreateInputSchema,
  pagesDeleteInputSchema,
  pagesListInputSchema,
  pagesRenameTitleInputSchema,
  pagesDuplicateInputSchema,
} from "../index";

/**
 * Pages management contract coverage (T06.02, D234, D212): every bound is read
 * from `@saas/config/limits`, strict objects reject unknown fields, the search
 * cap is enforced before pagination, and the typed deletion confirmation
 * carries the current slug.
 */

const PAGE_ID = "01980300-0000-7000-8000-000000000001";

function validTitle(): string {
  return "Studio notes";
}

function validSlug(): string {
  return "studio";
}

describe("pages.list input", () => {
  it("accepts an empty first batch and a deferred search with cursor", () => {
    expect(pagesListInputSchema.safeParse({}).success).toBe(true);
    expect(
      pagesListInputSchema.safeParse({
        search: "studio",
        cursor: "eyJ1cGRhdGVkQXQiOiIyMDI2L",
      }).success,
    ).toBe(true);
  });

  it("caps the search at the D234 limit and rejects unknown fields", () => {
    expect(
      pagesListInputSchema.safeParse({
        search: "a".repeat(limits.pages.searchMaxChars),
      }).success,
    ).toBe(true);
    expect(
      pagesListInputSchema.safeParse({
        search: "a".repeat(limits.pages.searchMaxChars + 1),
      }).success,
    ).toBe(false);
    expect(pagesListInputSchema.safeParse({ ownerId: PAGE_ID }).success).toBe(
      false,
    );
  });
});

describe("pages.create and pages.duplicate inputs", () => {
  it("trim and bound the title from config", () => {
    expect(
      pagesCreateInputSchema.safeParse({
        title: "  Studio notes  ",
        slug: validSlug(),
      }),
    ).toStrictEqual({
      success: true,
      data: { title: "Studio notes", slug: validSlug() },
    });
    expect(
      pagesCreateInputSchema.safeParse({
        title: "a".repeat(limits.text.pageTitle + 1),
        slug: validSlug(),
      }).success,
    ).toBe(false);
    expect(
      pagesCreateInputSchema.safeParse({ title: "", slug: validSlug() })
        .success,
    ).toBe(false);
  });

  it("rejects duplicate and create inputs without a slug", () => {
    expect(
      pagesDuplicateInputSchema.safeParse({
        sourcePageId: PAGE_ID,
        title: validTitle(),
      }).success,
    ).toBe(false);
    expect(
      pagesCreateInputSchema.safeParse({ title: validTitle() }).success,
    ).toBe(false);
  });

  it("requires a source page id on duplicate and rejects extra fields", () => {
    expect(
      pagesDuplicateInputSchema.safeParse({
        sourcePageId: "not-a-uuid",
        title: validTitle(),
        slug: validSlug(),
      }).success,
    ).toBe(false);
    expect(
      pagesDuplicateInputSchema.safeParse({
        sourcePageId: PAGE_ID,
        title: validTitle(),
        slug: validSlug(),
        copyAnalytics: true,
      }).success,
    ).toBe(false);
  });
});

describe("pages.renameTitle input", () => {
  it("requires the page id and a bounded title", () => {
    expect(
      pagesRenameTitleInputSchema.safeParse({
        pageId: PAGE_ID,
        title: validTitle(),
      }).success,
    ).toBe(true);
    expect(
      pagesRenameTitleInputSchema.safeParse({
        pageId: PAGE_ID,
        title: "a".repeat(limits.text.pageTitle),
      }).success,
    ).toBe(true);
    expect(
      pagesRenameTitleInputSchema.safeParse({ title: validTitle() }).success,
    ).toBe(false);
  });
});

describe("pages.delete typed confirmation", () => {
  it("carries the page id and the current slug (D212)", () => {
    expect(
      pagesDeleteInputSchema.safeParse({
        pageId: PAGE_ID,
        confirmSlug: "studio",
      }),
    ).toStrictEqual({
      success: true,
      data: { pageId: PAGE_ID, confirmSlug: "studio" },
    });
    expect(pagesDeleteInputSchema.safeParse({ pageId: PAGE_ID }).success).toBe(
      false,
    );
    expect(
      pagesDeleteInputSchema.safeParse({ confirmSlug: "studio" }).success,
    ).toBe(false);
  });
});

describe("onboarding claim carries title and slug together (D234)", () => {
  it("requires both the bounded title and the slug", () => {
    expect(
      claimSlugInputSchema.safeParse({
        title: validTitle(),
        slug: validSlug(),
      }),
    ).toStrictEqual({
      success: true,
      data: { title: validTitle(), slug: validSlug() },
    });
    expect(claimSlugInputSchema.safeParse({ slug: validSlug() }).success).toBe(
      false,
    );
    expect(
      claimSlugInputSchema.safeParse({ title: validTitle() }).success,
    ).toBe(false);
  });
});

describe("page summary output", () => {
  it("accepts the full metadata shape including the legacy null title", () => {
    const summary = {
      id: PAGE_ID,
      slug: "studio",
      title: null,
      status: "unpublished",
      publishedAt: null,
      createdAt: "2026-12-14T10:00:00.000Z",
      updatedAt: "2026-12-20T12:30:00.000Z",
    };
    expect(pageSummarySchema.safeParse(summary).success).toBe(true);
    expect(pageStatusSchema.safeParse("live").success).toBe(true);
    expect(pageStatusSchema.safeParse("draft").success).toBe(false);
    expect(
      pageSummarySchema.safeParse({ ...summary, status: "draft" }).success,
    ).toBe(false);
  });
});
