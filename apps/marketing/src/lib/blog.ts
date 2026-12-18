import { marketingFormatters } from "./i18n";
import type { BlogFrontmatter } from "./blog-schema";
import { assertNonEmpty } from "./validation";

/**
 * Pure blog projection helpers (T05.13, D33, D219, D226).
 *
 * Publication filtering, deterministic ordering, pagination, category
 * grouping and related-post selection live here so every template and test
 * agrees on the contract. Helpers never hardcode production routes or a
 * production page size; callers supply paths and page sizes explicitly.
 */

interface BlogPostCover {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

export interface BlogPost {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly publishedAt: Date;
  readonly updatedAt?: Date | undefined;
  readonly draft: boolean;
  readonly category?: string | undefined;
  readonly topics: readonly string[];
  readonly author?: string | undefined;
  readonly cover?: BlogPostCover | undefined;
}

export interface BlogCollectionEntry {
  readonly id: string;
  readonly data: BlogFrontmatter;
}

export interface BlogCategory {
  readonly slug: string;
  readonly name: string;
  readonly posts: readonly BlogPost[];
}

export interface BlogPaginationResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
  readonly hasPreviousPage: boolean;
  readonly hasNextPage: boolean;
}

interface BlogPaginationLink {
  readonly page: number;
  readonly href: string;
  readonly current: boolean;
}

export interface BlogPaginationLinks {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly previousHref: string | null;
  readonly nextHref: string | null;
  readonly pages: readonly BlogPaginationLink[];
}

export interface BlogHeading {
  readonly depth: number;
  readonly slug: string;
  readonly text: string;
}

export interface BlogTocEntry {
  readonly depth: number;
  readonly slug: string;
  readonly text: string;
}

export interface BlogReadingTimeOptions {
  readonly wordsPerMinute: number;
}

const RELATED_CATEGORY_WEIGHT = 2;
const TOC_MIN_DEPTH = 2;
const TOC_MAX_DEPTH = 3;
const WORD_PATTERN = /\p{L}[\p{L}\p{N}'’-]*/gu;
const FENCED_CODE_BLOCK = /^```[^\r\n]*\r?\n[\s\S]*?^```[ \t]*\r?$/gmu;

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function assertPositiveInteger(value: number, subject: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${subject} must be a positive integer.`);
  }
}

/** Projects a schema-validated collection entry into the template model. */
export function toBlogPost(entry: BlogCollectionEntry): BlogPost {
  assertNonEmpty(entry.id, "Blog post slug");
  const { data } = entry;
  return {
    slug: entry.id,
    title: data.title,
    description: data.description,
    publishedAt: data.publishedAt,
    updatedAt: data.updatedAt,
    draft: data.draft,
    category: data.category,
    topics: data.topics,
    author: data.author,
    cover: data.cover,
  };
}

/** A post is public when it is not a draft and its schedule has arrived. */
export function isBlogPostPublished(post: BlogPost, now: Date): boolean {
  return !post.draft && post.publishedAt.getTime() <= now.getTime();
}

/** Deterministic newest-first order with slug as the tie-breaker. */
export function sortBlogPosts(posts: readonly BlogPost[]): readonly BlogPost[] {
  return posts.toSorted((left, right) => {
    const byDate = right.publishedAt.getTime() - left.publishedAt.getTime();
    if (byDate !== 0) {
      return byDate;
    }
    return compareText(left.slug, right.slug);
  });
}

/** Filters drafts and future posts, then returns newest-first. */
export function selectPublishedBlogPosts(
  posts: readonly BlogPost[],
  options?: { readonly now?: Date | undefined },
): readonly BlogPost[] {
  const now = options?.now ?? new Date();
  return sortBlogPosts(posts.filter((post) => isBlogPostPublished(post, now)));
}

/** Slices already-filtered posts with a caller-supplied explicit page size. */
export function paginateBlogPosts<T>(
  posts: readonly T[],
  options: { readonly page: number; readonly pageSize: number },
): BlogPaginationResult<T> {
  const { page, pageSize } = options;
  assertPositiveInteger(page, "Blog page");
  assertPositiveInteger(pageSize, "Blog pageSize");
  const totalItems = posts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = (page - 1) * pageSize;
  return {
    items: posts.slice(start, start + pageSize),
    page,
    pageSize,
    totalItems,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

/** Builds caller-targeted pagination links without owning route literals. */
export function buildBlogPaginationLinks(options: {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly hrefForPage: (page: number) => string;
}): BlogPaginationLinks {
  const { currentPage, totalPages, hrefForPage } = options;
  assertPositiveInteger(currentPage, "Blog currentPage");
  assertPositiveInteger(totalPages, "Blog totalPages");
  if (currentPage > totalPages) {
    throw new Error("Blog currentPage must not exceed totalPages.");
  }
  const pages: BlogPaginationLink[] = [];
  for (let page = 1; page <= totalPages; page += 1) {
    pages.push({
      page,
      href: hrefForPage(page),
      current: page === currentPage,
    });
  }
  return {
    currentPage,
    totalPages,
    previousHref: currentPage > 1 ? hrefForPage(currentPage - 1) : null,
    nextHref: currentPage < totalPages ? hrefForPage(currentPage + 1) : null,
    pages,
  };
}

/** Lowercase URL segment for a category name; letters/numbers survive. */
export function slugifyBlogCategory(name: string): string {
  assertNonEmpty(name, "Blog category");
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  if (slug.length === 0) {
    throw new Error(
      "Blog category must contain at least one letter or number.",
    );
  }
  return slug;
}

/**
 * Groups published posts by exact category and resolves deterministic,
 * collision-free slugs. Categories and posts are both ordered predictably.
 */
export function buildBlogCategories(
  posts: readonly BlogPost[],
  options?: { readonly now?: Date | undefined },
): readonly BlogCategory[] {
  const published = selectPublishedBlogPosts(posts, options);
  const namesToPosts = new Map<string, BlogPost[]>();
  for (const post of published) {
    if (post.category === undefined) {
      continue;
    }
    const existing = namesToPosts.get(post.category);
    if (existing === undefined) {
      namesToPosts.set(post.category, [post]);
    } else {
      existing.push(post);
    }
  }

  const names = [...namesToPosts.keys()].toSorted(compareText);
  const usedSlugs = new Set<string>();
  const categories: BlogCategory[] = [];
  for (const name of names) {
    const baseSlug = slugifyBlogCategory(name);
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${String(suffix)}`;
      suffix += 1;
    }
    usedSlugs.add(slug);
    const categoryPosts = namesToPosts.get(name) ?? [];
    categories.push({
      slug,
      name,
      posts: sortBlogPosts(categoryPosts),
    });
  }
  return categories;
}

export function findBlogCategory(
  categories: readonly BlogCategory[],
  slug: string,
): BlogCategory | undefined {
  return categories.find((category) => category.slug === slug);
}

/**
 * Builds in-page table-of-contents entries from rendered MDX headings.
 * Callers pass Astro's heading data; h2/h3 headings with an anchor survive in
 * document order.
 */
export function buildBlogTableOfContents(
  headings: readonly BlogHeading[],
): readonly BlogTocEntry[] {
  return headings
    .filter(
      (heading) =>
        heading.depth >= TOC_MIN_DEPTH &&
        heading.depth <= TOC_MAX_DEPTH &&
        heading.slug.trim().length > 0 &&
        heading.text.trim().length > 0,
    )
    .map((heading) => ({
      depth: heading.depth,
      slug: heading.slug.trim(),
      text: heading.text.trim(),
    }));
}

/**
 * Estimates reading minutes from an MDX body using a caller-supplied word
 * rate. No production rate is assumed here; callers own that policy value.
 */
export function estimateBlogReadingMinutes(
  body: string | undefined,
  options: BlogReadingTimeOptions,
): number | null {
  assertPositiveInteger(options.wordsPerMinute, "Blog wordsPerMinute");
  if (body === undefined) {
    return null;
  }
  const prose = body.replace(FENCED_CODE_BLOCK, " ");
  const words = prose.match(WORD_PATTERN);
  if (words === null || words.length === 0) {
    return null;
  }
  return Math.max(1, Math.ceil(words.length / options.wordsPerMinute));
}

/**
 * Selects related published posts by category (weight 2) and shared topics
 * (weight 1), excluding the current post and never exposing drafts/future.
 * Ties break newest-first, then slug ascending.
 */
export function selectRelatedBlogPosts(
  current: BlogPost,
  posts: readonly BlogPost[],
  options?: {
    readonly now?: Date | undefined;
    readonly limit?: number | undefined;
  },
): readonly BlogPost[] {
  if (options?.limit !== undefined) {
    assertPositiveInteger(options.limit, "Blog related limit");
  }
  const now = options?.now ?? new Date();
  const currentTopics = new Set(current.topics);
  const scored: { post: BlogPost; score: number }[] = [];
  for (const post of posts) {
    if (post.slug === current.slug || !isBlogPostPublished(post, now)) {
      continue;
    }
    let score = 0;
    if (current.category !== undefined && post.category === current.category) {
      score += RELATED_CATEGORY_WEIGHT;
    }
    const postTopics = new Set(post.topics);
    for (const topic of postTopics) {
      if (currentTopics.has(topic)) {
        score += 1;
      }
    }
    if (score > 0) {
      scored.push({ post, score });
    }
  }
  const ordered = scored
    .toSorted((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      const byDate =
        right.post.publishedAt.getTime() - left.post.publishedAt.getTime();
      if (byDate !== 0) {
        return byDate;
      }
      return compareText(left.post.slug, right.post.slug);
    })
    .map((entry) => entry.post);
  return options?.limit === undefined
    ? ordered
    : ordered.slice(0, options.limit);
}

/** Formats a post date in `en-US` UTC through the shared marketing formatter. */
export function formatBlogDate(value: Date): string {
  return marketingFormatters.formatDate(value, {
    timeZone: "UTC",
    dateStyle: "long",
  });
}
