import { limits } from "@saas/config/limits";
import { oc } from "@orpc/contract";
import { z } from "zod";

import { declaredErrors } from "./errors";

/**
 * Pages management contract (T06.02, D234): the owner-scoped list with
 * search-before-pagination, create/duplicate claims that carry an explicit page
 * title with the available slug, the dashboard-only title rename, and permanent
 * deletion confirmed by typing the page's current slug (D212). Every bound
 * comes from `@saas/config`; the page document itself never travels through
 * these endpoints (D231).
 */

const MAX_SLUG_INPUT_LENGTH = 64;
const MAX_CURSOR_LENGTH = 256;

/** The page lifecycle statuses the dashboard can show (D234). */
export const pageStatusSchema = z.enum(["unpublished", "live"]);
export type PageStatus = z.infer<typeof pageStatusSchema>;

export const pageSummarySchema = z.strictObject({
  id: z.uuid(),
  slug: z.string(),
  title: z.string().nullable(),
  status: pageStatusSchema,
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PageSummary = z.infer<typeof pageSummarySchema>;

const pageTitleSchema = z.string().trim().min(1).max(limits.text.pageTitle);

const pageSlugSchema = z.string().trim().min(1).max(MAX_SLUG_INPUT_LENGTH);

export const pagesListInputSchema = z.strictObject({
  /** Owner-scoped search over title and slug, capped by D234. */
  search: z.string().trim().max(limits.pages.searchMaxChars).optional(),
  /** Opaque keyset cursor from the previous batch; absent is the first batch. */
  cursor: z.string().min(1).max(MAX_CURSOR_LENGTH).optional(),
});
export type PagesListInput = z.infer<typeof pagesListInputSchema>;

export const pagesListOutputSchema = z.strictObject({
  pages: z.array(pageSummarySchema),
  nextCursor: z.string().nullable(),
});
export type PagesListOutput = z.infer<typeof pagesListOutputSchema>;

export const pagesCreateInputSchema = z.strictObject({
  title: pageTitleSchema,
  slug: pageSlugSchema,
});
export type PagesCreateInput = z.infer<typeof pagesCreateInputSchema>;

export const pagesRenameTitleInputSchema = z.strictObject({
  pageId: z.uuid(),
  title: pageTitleSchema,
});
export type PagesRenameTitleInput = z.infer<typeof pagesRenameTitleInputSchema>;

export const pagesDuplicateInputSchema = z.strictObject({
  sourcePageId: z.uuid(),
  title: pageTitleSchema,
  slug: pageSlugSchema,
});
export type PagesDuplicateInput = z.infer<typeof pagesDuplicateInputSchema>;

/** The typed deletion confirmation carries the page's current slug (D212). */
export const pagesDeleteInputSchema = z.strictObject({
  pageId: z.uuid(),
  confirmSlug: pageSlugSchema,
});
export type PagesDeleteInput = z.infer<typeof pagesDeleteInputSchema>;

export const pagesDeleteOutputSchema = z.strictObject({
  deleted: z.literal(true),
});
export type PagesDeleteOutput = z.infer<typeof pagesDeleteOutputSchema>;

export const pagesContract = {
  list: oc
    .route({
      method: "POST",
      path: "/pages/list",
      summary: "Owner-scoped page list with search and cursor batches",
    })
    .input(pagesListInputSchema)
    .output(pagesListOutputSchema)
    .errors(declaredErrors),
  create: oc
    .route({
      method: "POST",
      path: "/pages/create",
      summary: "Create a page claiming title and slug atomically",
    })
    .input(pagesCreateInputSchema)
    .output(pageSummarySchema)
    .errors(declaredErrors),
  renameTitle: oc
    .route({
      method: "POST",
      path: "/pages/rename-title",
      summary: "Rename the dashboard management title",
    })
    .input(pagesRenameTitleInputSchema)
    .output(pageSummarySchema)
    .errors(declaredErrors),
  duplicate: oc
    .route({
      method: "POST",
      path: "/pages/duplicate",
      summary: "Duplicate a page with new identity and claimed slug",
    })
    .input(pagesDuplicateInputSchema)
    .output(pageSummarySchema)
    .errors(declaredErrors),
  delete: oc
    .route({
      method: "POST",
      path: "/pages/delete",
      summary: "Permanently delete a page after typed slug confirmation",
    })
    .input(pagesDeleteInputSchema)
    .output(pagesDeleteOutputSchema)
    .errors(declaredErrors),
};
