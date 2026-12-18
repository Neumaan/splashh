import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

import { blogSchema } from "../../../src/lib/blog-schema";

const blog = defineCollection({
  loader: glob({
    pattern: "**/*.{md,mdx}",
    base: "./content/blog",
  }),
  schema: blogSchema,
});

export const collections = { blog };
