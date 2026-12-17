import { z } from "astro/zod";

/**
 * Shared blog frontmatter schema (T05.13, D33, D219, D226).
 *
 * Spec 16 owns authoring, categories, topics, scheduling and publication.
 * Both the production content collection and the test-only fixture collection
 * validate against this one schema so the contract cannot drift between them.
 */

export const BLOG_TITLE_MAX_LENGTH = 120;
export const BLOG_DESCRIPTION_MAX_LENGTH = 160;
export const BLOG_CATEGORY_MAX_LENGTH = 60;
export const BLOG_TOPIC_MAX_LENGTH = 60;
export const BLOG_TOPICS_MAX_COUNT = 20;
export const BLOG_AUTHOR_MAX_LENGTH = 80;
export const BLOG_COVER_SRC_MAX_LENGTH = 2048;
export const BLOG_COVER_ALT_MAX_LENGTH = 300;

const nonEmptyText = (maxLength: number) =>
  z.string().trim().min(1).max(maxLength);

const blogCoverSchema = z.object({
  src: nonEmptyText(BLOG_COVER_SRC_MAX_LENGTH),
  alt: nonEmptyText(BLOG_COVER_ALT_MAX_LENGTH),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const blogSchema = z.object({
  title: nonEmptyText(BLOG_TITLE_MAX_LENGTH),
  description: nonEmptyText(BLOG_DESCRIPTION_MAX_LENGTH),
  publishedAt: z.coerce.date(),
  updatedAt: z.coerce.date().optional(),
  draft: z.boolean().default(false),
  category: nonEmptyText(BLOG_CATEGORY_MAX_LENGTH).optional(),
  topics: z
    .array(nonEmptyText(BLOG_TOPIC_MAX_LENGTH))
    .max(BLOG_TOPICS_MAX_COUNT)
    .default([]),
  author: nonEmptyText(BLOG_AUTHOR_MAX_LENGTH).optional(),
  cover: blogCoverSchema.optional(),
});

export type BlogFrontmatter = z.infer<typeof blogSchema>;
