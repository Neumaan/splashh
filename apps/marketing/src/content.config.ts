import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

import { blogSchema } from "./lib/blog-schema";

/**
 * Production blog collection (T05.13, D33). Posts stay MDX files under
 * `src/content/blog/`; Spec 16 owns approved content and publication. The
 * directory stays empty until approved posts exist.
 */
const blog = defineCollection({
  loader: glob({
    pattern: "**/*.{md,mdx}",
    base: "./src/content/blog",
  }),
  schema: blogSchema,
});

export const collections = { blog };
