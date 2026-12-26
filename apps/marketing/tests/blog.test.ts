import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { routes } from "@saas/config/routes";

import {
  array,
  assert,
  constantFrom,
  integer,
  property,
  stringMatching,
} from "fast-check";
import { describe, expect, it } from "vitest";

import { buildBlogRssFeed, escapeXml } from "../src/lib/blog-rss";
import {
  buildBlogCategories,
  buildBlogPaginationLinks,
  buildBlogTableOfContents,
  estimateBlogReadingMinutes,
  findBlogCategory,
  formatBlogDate,
  isBlogPostPublished,
  paginateBlogPosts,
  selectPublishedBlogPosts,
  selectRelatedBlogPosts,
  slugifyBlogCategory,
  sortBlogPosts,
  toBlogPost,
  type BlogHeading,
  type BlogPost,
} from "../src/lib/blog";
import {
  BLOG_AUTHOR_MAX_LENGTH,
  BLOG_CATEGORY_MAX_LENGTH,
  BLOG_COVER_ALT_MAX_LENGTH,
  BLOG_COVER_SRC_MAX_LENGTH,
  BLOG_DESCRIPTION_MAX_LENGTH,
  BLOG_TITLE_MAX_LENGTH,
  BLOG_TOPIC_MAX_LENGTH,
  BLOG_TOPICS_MAX_COUNT,
  blogSchema,
} from "../src/lib/blog-schema";
import { FOOTER_PRODUCT_ITEMS, HEADER_NAV_ITEMS } from "../src/lib/navigation";
import { buildMarketingSeo } from "../src/lib/seo";

const NOW = new Date("2026-06-01T00:00:00.000Z");

function makePost(overrides: Partial<BlogPost> = {}): BlogPost {
  return {
    slug: "sample-post",
    title: "Sample post",
    description: "A sample post description.",
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    draft: false,
    topics: [],
    ...overrides,
  };
}

const PRODUCTION_CONTENT_DIR = fileURLToPath(
  new URL("../src/content/blog", import.meta.url),
);
const FIXTURE_CONTENT_DIR = fileURLToPath(
  new URL("./fixtures/blog/content/blog", import.meta.url),
);

describe("blog frontmatter schema", () => {
  it("accepts minimal frontmatter and applies defaults", () => {
    const result = blogSchema.parse({
      title: "  A calm page  ",
      description: "Short description",
      publishedAt: "2026-03-10",
    });

    expect(result.title).toBe("A calm page");
    expect(result.publishedAt).toBeInstanceOf(Date);
    expect(result.publishedAt.toISOString()).toBe("2026-03-10T00:00:00.000Z");
    expect(result.draft).toBe(false);
    expect(result.topics).toEqual([]);
    expect(result.updatedAt).toBeUndefined();
    expect(result.category).toBeUndefined();
    expect(result.author).toBeUndefined();
    expect(result.cover).toBeUndefined();
  });

  it("accepts full frontmatter including optional fields and cover", () => {
    const result = blogSchema.parse({
      title: "Full post",
      description: "Full description",
      publishedAt: "2026-03-10T12:30:00.000Z",
      updatedAt: "2026-03-12T09:00:00.000Z",
      draft: true,
      category: "Product",
      topics: ["Design", "Pages"],
      author: "Ada Lovelace",
      cover: {
        src: "/cover.svg",
        alt: "Cover illustration",
        width: 800,
        height: 450,
      },
    });

    expect(result.draft).toBe(true);
    expect(result.updatedAt?.toISOString()).toBe("2026-03-12T09:00:00.000Z");
    expect(result.category).toBe("Product");
    expect(result.topics).toEqual(["Design", "Pages"]);
    expect(result.author).toBe("Ada Lovelace");
    expect(result.cover).toEqual({
      src: "/cover.svg",
      alt: "Cover illustration",
      width: 800,
      height: 450,
    });
  });

  it.each([
    ["empty title", { title: "   " }],
    ["overlong title", { title: "a".repeat(BLOG_TITLE_MAX_LENGTH + 1) }],
    ["empty description", { description: "" }],
    [
      "overlong description",
      { description: "b".repeat(BLOG_DESCRIPTION_MAX_LENGTH + 1) },
    ],
    ["invalid publishedAt", { publishedAt: "not-a-date" }],
    ["empty category", { category: "  " }],
    [
      "overlong category",
      { category: "c".repeat(BLOG_CATEGORY_MAX_LENGTH + 1) },
    ],
    ["empty topic", { topics: ["Design", " "] }],
    ["overlong topic", { topics: ["d".repeat(BLOG_TOPIC_MAX_LENGTH + 1)] }],
    [
      "too many topics",
      {
        topics: Array.from(
          { length: BLOG_TOPICS_MAX_COUNT + 1 },
          (_, index) => `Topic ${String(index)}`,
        ),
      },
    ],
    ["overlong author", { author: "e".repeat(BLOG_AUTHOR_MAX_LENGTH + 1) }],
    [
      "empty cover src",
      {
        cover: { src: "", alt: "Alt", width: 10, height: 10 },
      },
    ],
    [
      "overlong cover src",
      {
        cover: {
          src: "f".repeat(BLOG_COVER_SRC_MAX_LENGTH + 1),
          alt: "Alt",
          width: 10,
          height: 10,
        },
      },
    ],
    [
      "empty cover alt",
      {
        cover: { src: "/cover.svg", alt: " ", width: 10, height: 10 },
      },
    ],
    [
      "overlong cover alt",
      {
        cover: {
          src: "/cover.svg",
          alt: "g".repeat(BLOG_COVER_ALT_MAX_LENGTH + 1),
          width: 10,
          height: 10,
        },
      },
    ],
    [
      "zero cover width",
      {
        cover: { src: "/cover.svg", alt: "Alt", width: 0, height: 10 },
      },
    ],
    [
      "negative cover height",
      {
        cover: { src: "/cover.svg", alt: "Alt", width: 10, height: -1 },
      },
    ],
    [
      "fractional cover width",
      {
        cover: { src: "/cover.svg", alt: "Alt", width: 10.5, height: 10 },
      },
    ],
  ])("rejects %s", (_label, override) => {
    const result = blogSchema.safeParse({
      title: "Valid title",
      description: "Valid description",
      publishedAt: "2026-03-10",
      ...override,
    });

    expect(result.success).toBe(false);
  });

  it("projects collection entries into the template model", () => {
    const post = toBlogPost({
      id: "fixture-post",
      data: {
        title: "Fixture post",
        description: "Fixture description",
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
        updatedAt: undefined,
        draft: false,
        category: "Guides",
        topics: ["Launch"],
        author: undefined,
        cover: undefined,
      },
    });

    expect(post).toEqual({
      slug: "fixture-post",
      title: "Fixture post",
      description: "Fixture description",
      publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      updatedAt: undefined,
      draft: false,
      category: "Guides",
      topics: ["Launch"],
      author: undefined,
      cover: undefined,
    });
  });
});

describe("publication filtering and deterministic ordering", () => {
  it("excludes drafts and future posts using the injected clock", () => {
    const draft = makePost({
      slug: "draft",
      draft: true,
      publishedAt: new Date("2026-01-02T00:00:00.000Z"),
    });
    const future = makePost({
      slug: "future",
      publishedAt: new Date("2026-06-01T00:00:00.001Z"),
    });
    const boundary = makePost({
      slug: "boundary",
      publishedAt: new Date(NOW.getTime()),
    });
    const earlier = makePost({
      slug: "earlier",
      publishedAt: new Date("2026-05-01T00:00:00.000Z"),
    });

    const result = selectPublishedBlogPosts(
      [draft, future, boundary, earlier],
      {
        now: NOW,
      },
    );

    expect(result.map((post) => post.slug)).toEqual(["boundary", "earlier"]);
    expect(isBlogPostPublished(draft, NOW)).toBe(false);
    expect(isBlogPostPublished(future, NOW)).toBe(false);
    expect(isBlogPostPublished(boundary, NOW)).toBe(true);
  });

  it("orders newest first and breaks date ties by slug ascending", () => {
    const posts = [
      makePost({
        slug: "zebra",
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "alpha",
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "newest",
        publishedAt: new Date("2026-03-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "oldest",
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
    ];
    const originalOrder = posts.map((post) => post.slug);

    const sorted = sortBlogPosts(posts);

    expect(sorted.map((post) => post.slug)).toEqual([
      "newest",
      "alpha",
      "zebra",
      "oldest",
    ]);
    expect(posts.map((post) => post.slug)).toEqual(originalOrder);
  });

  it("never mutates inputs and is idempotent (fast-check)", () => {
    const dateArb = integer({
      min: Date.UTC(2025, 0, 1),
      max: Date.UTC(2027, 0, 1),
    });
    const postArb = array(stringMatching(/^[a-z]{1,8}$/u), {
      minLength: 1,
      maxLength: 8,
    }).chain((slugs) =>
      array(dateArb, { minLength: slugs.length, maxLength: slugs.length }).map(
        (timestamps) =>
          slugs.map((slug, index) =>
            makePost({
              slug: `${slug}-${String(index)}`,
              publishedAt: new Date(timestamps[index] ?? 0),
            }),
          ),
      ),
    );

    assert(
      property(postArb, (posts) => {
        const once = sortBlogPosts(posts);
        const twice = sortBlogPosts(once);
        expect(twice.map((post) => post.slug)).toEqual(
          once.map((post) => post.slug),
        );
        expect(once.length).toBe(posts.length);
        for (let index = 1; index < once.length; index += 1) {
          const previous = once[index - 1];
          const current = once[index];
          if (previous === undefined || current === undefined) {
            continue;
          }
          expect(
            previous.publishedAt.getTime() > current.publishedAt.getTime() ||
              (previous.publishedAt.getTime() ===
                current.publishedAt.getTime() &&
                previous.slug <= current.slug),
          ).toBe(true);
        }
      }),
    );
  });
});

describe("pagination", () => {
  const posts = [
    makePost({ slug: "a" }),
    makePost({ slug: "b" }),
    makePost({ slug: "c" }),
    makePost({ slug: "d" }),
    makePost({ slug: "e" }),
  ];

  it("slices an explicit page size and reports navigation state", () => {
    const first = paginateBlogPosts(posts, { page: 1, pageSize: 2 });
    expect(first.items.map((post) => post.slug)).toEqual(["a", "b"]);
    expect(first.totalItems).toBe(5);
    expect(first.totalPages).toBe(3);
    expect(first.hasPreviousPage).toBe(false);
    expect(first.hasNextPage).toBe(true);

    const last = paginateBlogPosts(posts, { page: 3, pageSize: 2 });
    expect(last.items.map((post) => post.slug)).toEqual(["e"]);
    expect(last.hasPreviousPage).toBe(true);
    expect(last.hasNextPage).toBe(false);
  });

  it("keeps one empty page for an empty list and returns empty out-of-range slices", () => {
    const empty = paginateBlogPosts([], { page: 1, pageSize: 2 });
    expect(empty.items).toEqual([]);
    expect(empty.totalPages).toBe(1);
    expect(empty.hasPreviousPage).toBe(false);
    expect(empty.hasNextPage).toBe(false);

    const beyond = paginateBlogPosts(posts, { page: 4, pageSize: 2 });
    expect(beyond.items).toEqual([]);
    expect(beyond.totalPages).toBe(3);
    expect(beyond.hasPreviousPage).toBe(true);
    expect(beyond.hasNextPage).toBe(false);
  });

  it.each([
    { page: 0, pageSize: 2 },
    { page: -1, pageSize: 2 },
    { page: 1.5, pageSize: 2 },
    { page: 1, pageSize: 0 },
    { page: 1, pageSize: -2 },
    { page: 1, pageSize: 2.5 },
    { page: Number.NaN, pageSize: 2 },
  ])("rejects invalid page/pageSize %o", (options) => {
    expect(() => paginateBlogPosts(posts, options)).toThrow();
  });

  it("builds deterministic pagination link models from caller hrefs", () => {
    const links = buildBlogPaginationLinks({
      currentPage: 2,
      totalPages: 3,
      hrefForPage: (page) => (page === 1 ? "/blog/" : `/blog/page/${page}/`),
    });

    expect(links.previousHref).toBe("/blog/");
    expect(links.nextHref).toBe("/blog/page/3/");
    expect(links.pages).toEqual([
      { page: 1, href: "/blog/", current: false },
      { page: 2, href: "/blog/page/2/", current: true },
      { page: 3, href: "/blog/page/3/", current: false },
    ]);

    const single = buildBlogPaginationLinks({
      currentPage: 1,
      totalPages: 1,
      hrefForPage: () => "/blog/",
    });
    expect(single.previousHref).toBeNull();
    expect(single.nextHref).toBeNull();
  });

  it("rejects impossible pagination link requests", () => {
    expect(() =>
      buildBlogPaginationLinks({
        currentPage: 0,
        totalPages: 2,
        hrefForPage: () => "/blog/",
      }),
    ).toThrow();
    expect(() =>
      buildBlogPaginationLinks({
        currentPage: 3,
        totalPages: 2,
        hrefForPage: () => "/blog/",
      }),
    ).toThrow();
    expect(() =>
      buildBlogPaginationLinks({
        currentPage: 1,
        totalPages: 0,
        hrefForPage: () => "/blog/",
      }),
    ).toThrow();
  });

  it("partitions every ordered post across pages exactly once (fast-check)", () => {
    const postArb = array(integer({ min: 0, max: 1_000_000 }), {
      minLength: 0,
      maxLength: 12,
    }).map((values) =>
      values.map((value, index) =>
        makePost({
          slug: `post-${String(index)}-${String(value)}`,
          publishedAt: new Date(Date.UTC(2026, 0, 1) + value),
        }),
      ),
    );
    const pageSizeArb = integer({ min: 1, max: 5 });

    assert(
      property(postArb, pageSizeArb, (rawPosts, pageSize) => {
        const ordered = sortBlogPosts(rawPosts);
        const first = paginateBlogPosts(ordered, { page: 1, pageSize });
        const collected: string[] = [];
        for (let page = 1; page <= first.totalPages; page += 1) {
          const slice = paginateBlogPosts(ordered, { page, pageSize });
          expect(slice.items.length).toBeLessThanOrEqual(pageSize);
          collected.push(...slice.items.map((post) => post.slug));
        }
        expect(collected).toEqual(ordered.map((post) => post.slug));
        expect(first.totalPages).toBe(
          Math.max(1, Math.ceil(rawPosts.length / pageSize)),
        );
      }),
    );
  });
});

describe("categories", () => {
  it("slugifies names deterministically and rejects empty slugs", () => {
    expect(slugifyBlogCategory("Product Updates")).toBe("product-updates");
    expect(slugifyBlogCategory("  Café & Tea  ")).toBe("cafe-tea");
    expect(slugifyBlogCategory("C++")).toBe("c");
    expect(slugifyBlogCategory("日本語")).toBe("日本語");
    expect(() => slugifyBlogCategory("   ")).toThrow();
    expect(() => slugifyBlogCategory("!!!")).toThrow();
  });

  it("groups published posts by exact category and resolves slug collisions", () => {
    const posts = [
      makePost({
        slug: "newer",
        category: "Product",
        publishedAt: new Date("2026-03-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "older",
        category: "Product",
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      }),
      makePost({ slug: "uncategorized" }),
      makePost({ slug: "draft", category: "Product", draft: true }),
      makePost({
        slug: "future",
        category: "Product",
        publishedAt: new Date("2027-01-01T00:00:00.000Z"),
      }),
      makePost({ slug: "c-plus", category: "C++" }),
      makePost({ slug: "c-sharp", category: "C#" }),
    ];

    const categories = buildBlogCategories(posts, { now: NOW });

    expect(categories.map((category) => category.name)).toEqual([
      "C#",
      "C++",
      "Product",
    ]);
    expect(categories.map((category) => category.slug)).toEqual([
      "c",
      "c-2",
      "product",
    ]);
    expect(categories[2]?.posts.map((post) => post.slug)).toEqual([
      "newer",
      "older",
    ]);
    expect(findBlogCategory(categories, "c-2")?.name).toBe("C++");
    expect(findBlogCategory(categories, "missing")).toBeUndefined();
  });

  it("always produces unique, deterministic slugs (fast-check)", () => {
    const names = [
      "Product",
      "Guides",
      "C++",
      "C#",
      "C",
      "product",
      "日本語",
      "  Design  ",
    ];
    const nameArb = constantFrom(...names);
    assert(
      property(array(nameArb, { minLength: 0, maxLength: 10 }), (chosen) => {
        const posts = chosen.map((category, index) =>
          makePost({ slug: `post-${String(index)}`, category }),
        );
        const first = buildBlogCategories(posts, { now: NOW });
        const second = buildBlogCategories(posts, { now: NOW });
        const slugs = first.map((category) => category.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
        expect(second.map((category) => category.slug)).toEqual(slugs);
        for (const category of first) {
          expect(category.posts.length).toBeGreaterThan(0);
          expect(
            category.posts.every((post) => post.category === category.name),
          ).toBe(true);
        }
      }),
    );
  });
});

describe("related posts", () => {
  const current = makePost({
    slug: "current",
    category: "Product",
    topics: ["Design", "Pages"],
    publishedAt: new Date("2026-03-01T00:00:00.000Z"),
  });

  it("scores shared category and topics, excluding self, drafts and future posts", () => {
    const posts = [
      current,
      makePost({
        slug: "category-and-topic",
        category: "Product",
        topics: ["Design"],
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "category-only",
        category: "Product",
        topics: ["Newsletter"],
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "two-topics",
        category: "Guides",
        topics: ["Design", "Pages"],
        publishedAt: new Date("2026-01-15T00:00:00.000Z"),
      }),
      makePost({
        slug: "one-topic",
        category: "Guides",
        topics: ["Pages"],
        publishedAt: new Date("2026-02-10T00:00:00.000Z"),
      }),
      makePost({
        slug: "unrelated",
        category: "Guides",
        topics: ["Launch"],
      }),
      makePost({
        slug: "draft",
        category: "Product",
        topics: ["Design", "Pages"],
        draft: true,
      }),
      makePost({
        slug: "future",
        category: "Product",
        topics: ["Design", "Pages"],
        publishedAt: new Date("2026-07-01T00:00:00.000Z"),
      }),
    ];

    const related = selectRelatedBlogPosts(current, posts, {
      now: NOW,
      limit: 4,
    });

    expect(related.map((post) => post.slug)).toEqual([
      "category-and-topic",
      "category-only",
      "two-topics",
      "one-topic",
    ]);
    expect(
      selectRelatedBlogPosts(current, posts, { now: NOW, limit: 2 }).map(
        (post) => post.slug,
      ),
    ).toEqual(["category-and-topic", "category-only"]);
  });

  it("breaks equal scores by newest date then slug and rejects zero limit", () => {
    const posts = [
      makePost({
        slug: "zebra",
        category: "Product",
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "alpha",
        category: "Product",
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "newer",
        category: "Product",
        publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      }),
    ];

    expect(
      selectRelatedBlogPosts(
        makePost({ slug: "self", category: "Product" }),
        posts,
        { now: NOW },
      ).map((post) => post.slug),
    ).toEqual(["newer", "alpha", "zebra"]);

    expect(() =>
      selectRelatedBlogPosts(current, posts, { now: NOW, limit: 0 }),
    ).toThrow();
  });

  it("counts each shared topic once even when a post repeats a topic", () => {
    const posts = [
      makePost({
        slug: "duplicate-topic",
        category: "Guides",
        topics: ["Design", "Design", "Design"],
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
      makePost({
        slug: "category-match",
        category: "Product",
        topics: ["Newsletter"],
        publishedAt: new Date("2026-01-02T00:00:00.000Z"),
      }),
    ];

    expect(
      selectRelatedBlogPosts(
        makePost({ slug: "self", category: "Product", topics: ["Design"] }),
        posts,
        { now: NOW },
      ).map((post) => post.slug),
    ).toEqual(["category-match", "duplicate-topic"]);
  });
});

describe("blog date formatting", () => {
  it("formats dates in en-US long style in UTC", () => {
    expect(formatBlogDate(new Date("2026-03-10T23:30:00.000Z"))).toBe(
      "March 10, 2026",
    );
    expect(formatBlogDate(new Date("2026-03-10T00:00:00.000Z"))).toBe(
      "March 10, 2026",
    );
    expect(formatBlogDate(new Date("2025-12-31T23:59:59.000Z"))).toBe(
      "December 31, 2025",
    );
  });
});

describe("table of contents and reading time", () => {
  it("keeps h2/h3 headings in document order with trimmed anchors", () => {
    const headings: readonly BlogHeading[] = [
      { depth: 1, slug: "title", text: "Title" },
      { depth: 2, slug: "first", text: " First " },
      { depth: 4, slug: "too-deep", text: "Too deep" },
      { depth: 3, slug: "nested", text: "Nested" },
      { depth: 2, slug: " ", text: "Missing slug" },
      { depth: 2, slug: "empty", text: " " },
    ];

    expect(buildBlogTableOfContents(headings)).toEqual([
      { depth: 2, slug: "first", text: "First" },
      { depth: 3, slug: "nested", text: "Nested" },
    ]);
  });

  it("estimates reading minutes from prose with an explicit word rate", () => {
    const options = { wordsPerMinute: 200 };
    const twoHundredOneWords = Array.from(
      { length: 201 },
      (_, index) => `word${String(index)}`,
    ).join(" ");

    expect(estimateBlogReadingMinutes(undefined, options)).toBeNull();
    expect(estimateBlogReadingMinutes("   \n ", options)).toBeNull();
    expect(
      estimateBlogReadingMinutes("```ts\nconst ignored = true;\n```", options),
    ).toBeNull();
    expect(estimateBlogReadingMinutes("one", options)).toBe(1);
    expect(estimateBlogReadingMinutes(twoHundredOneWords, options)).toBe(2);
    expect(() =>
      estimateBlogReadingMinutes("one", { wordsPerMinute: 0 }),
    ).toThrow();
  });

  it("returns the ceiling of words divided by the explicit rate (fast-check)", () => {
    assert(
      property(
        integer({ min: 1, max: 500 }),
        integer({ min: 50, max: 400 }),
        (wordCount, wordsPerMinute) => {
          const body = Array.from({ length: wordCount }, () => "word").join(
            " ",
          );
          expect(estimateBlogReadingMinutes(body, { wordsPerMinute })).toBe(
            Math.ceil(wordCount / wordsPerMinute),
          );
        },
      ),
    );
  });
});

describe("RSS 2.0 builder", () => {
  const baseInput = {
    title: "Splashh blog & notes",
    description: 'Updates <b>about</b> "blog" templates',
    language: "en",
    siteLink: "https://splashh.me/blog/",
    selfLink: "https://splashh.me/rss.xml",
  };

  it("emits a well-formed RSS 2.0 channel with atom self link and language en", () => {
    const xml = buildBlogRssFeed({
      ...baseInput,
      items: [
        {
          title: "First post",
          description: "First description",
          link: "https://splashh.me/blog/first/",
          publishedAt: new Date("2026-02-01T12:00:00.000Z"),
          categories: ["Product", "Design"],
        },
        {
          title: "Second post",
          description: "Second description",
          link: "https://splashh.me/blog/second/",
          publishedAt: new Date("2026-01-01T12:00:00.000Z"),
        },
      ],
    });

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(
      true,
    );
    expect(xml).toContain(
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    );
    expect(xml).toContain("<title>Splashh blog &amp; notes</title>");
    expect(xml).toContain(
      "<description>Updates &lt;b&gt;about&lt;/b&gt; &quot;blog&quot; templates</description>",
    );
    expect(xml).toContain("<link>https://splashh.me/blog/</link>");
    expect(xml).toContain("<language>en</language>");
    expect(xml).toContain(
      '<atom:link href="https://splashh.me/rss.xml" rel="self" type="application/rss+xml" />',
    );
    expect(xml).toContain("<pubDate>Sun, 01 Feb 2026 12:00:00 GMT</pubDate>");
    expect(xml).toContain(
      '<guid isPermaLink="true">https://splashh.me/blog/first/</guid>',
    );
    expect(xml).toContain("<category>Product</category>");
    expect(xml).toContain("<category>Design</category>");
    expect(xml).toContain(
      "      <description>Second description</description>",
    );
    expect(xml).not.toContain("<category></category>");
  });

  it("orders items newest first and breaks ties by link ascending", () => {
    const xml = buildBlogRssFeed({
      ...baseInput,
      items: [
        {
          title: "Older",
          description: "Older item",
          link: "https://splashh.me/blog/older/",
          publishedAt: new Date("2026-01-01T00:00:00.000Z"),
        },
        {
          title: "Zebra",
          description: "Same date",
          link: "https://splashh.me/blog/zebra/",
          publishedAt: new Date("2026-02-01T00:00:00.000Z"),
        },
        {
          title: "Alpha",
          description: "Same date",
          link: "https://splashh.me/blog/alpha/",
          publishedAt: new Date("2026-02-01T00:00:00.000Z"),
        },
        {
          title: "Newest",
          description: "Newest item",
          link: "https://splashh.me/blog/newest/",
          publishedAt: new Date("2026-03-01T00:00:00.000Z"),
        },
      ],
    });

    const titles = [
      ...xml.matchAll(/<item>\n\s+<title>([^<]+)<\/title>/gu),
    ].map((match) => match[1]);
    expect(titles).toEqual(["Newest", "Alpha", "Zebra", "Older"]);
  });

  it("escapes XML text safely (fast-check)", () => {
    assert(
      property(stringMatching(/^[A-Za-z0-9 <>&"']{0,40}$/u), (text) => {
        const escaped = escapeXml(text);
        expect(escaped).not.toContain("<");
        expect(escaped).not.toContain(">");
        expect(escaped).not.toContain('"');
        expect(escaped).not.toContain("'");
        expect(escaped).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/u);
      }),
    );
  });

  it("rejects empty required fields, relative URLs and invalid dates", () => {
    const validItem = {
      title: "Valid",
      description: "Valid description",
      link: "https://splashh.me/blog/valid/",
      publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    };

    const invalidInputs = [
      { ...baseInput, title: " ", items: [] },
      { ...baseInput, description: "", items: [] },
      { ...baseInput, language: " ", items: [] },
      { ...baseInput, siteLink: "/blog/", items: [] },
      { ...baseInput, selfLink: "ftp://splashh.me/rss.xml", items: [] },
      { ...baseInput, items: [{ ...validItem, title: " " }] },
      { ...baseInput, items: [{ ...validItem, description: "" }] },
      { ...baseInput, items: [{ ...validItem, link: "/blog/valid/" }] },
      {
        ...baseInput,
        items: [{ ...validItem, publishedAt: new Date("invalid") }],
      },
      {
        ...baseInput,
        items: [{ ...validItem, categories: ["Product", " "] }],
      },
    ];

    for (const input of invalidInputs) {
      expect(() => buildBlogRssFeed(input)).toThrow();
    }
  });
});

describe("article social metadata projection", () => {
  it("projects published, modified, section, tags and author fields", () => {
    const seo = buildMarketingSeo({
      title: "Blog post title · Splashh",
      description: "Blog post description",
      pathname: "/blog/calm-creator-page/",
      type: "article",
      article: {
        publishedAt: new Date("2026-03-10T00:00:00.000Z"),
        updatedAt: new Date("2026-03-12T00:00:00.000Z"),
        category: " Product ",
        topics: [" Design ", " ", "Pages"],
        author: " Ada Lovelace ",
      },
    });

    expect(seo.type).toBe("article");
    expect(seo.canonical).toBe("https://splashh.me/blog/calm-creator-page");
    expect(seo.article).toEqual({
      publishedTime: "2026-03-10T00:00:00.000Z",
      modifiedTime: "2026-03-12T00:00:00.000Z",
      section: "Product",
      tags: ["Design", "Pages"],
      author: "Ada Lovelace",
    });
  });

  it("omits article tags for absent or invalid optional values", () => {
    const minimal = buildMarketingSeo({
      title: "Blog post · Splashh",
      description: "Description",
      pathname: "/blog/post/",
      type: "article",
      article: {
        publishedAt: new Date("invalid"),
        topics: [],
      },
    });

    expect(minimal.article).toEqual({
      publishedTime: null,
      modifiedTime: null,
      section: null,
      tags: [],
      author: null,
    });

    const plain = buildMarketingSeo({
      title: "Pricing · Splashh",
      description: "Description",
      pathname: "/pricing/",
    });
    expect(plain.article).toBeNull();
  });
});

describe("T05.13 publication gate", () => {
  it("keeps production /blog routes and nav links absent until T16.01 and O-S5-05 resolve", () => {
    const productionBlogPage = fileURLToPath(
      new URL("../src/pages/blog.astro", import.meta.url),
    );
    const productionBlogDir = fileURLToPath(
      new URL("../src/pages/blog", import.meta.url),
    );
    const productionRssEndpoint = fileURLToPath(
      new URL("../src/pages/rss.xml.ts", import.meta.url),
    );

    expect(existsSync(productionBlogPage)).toBe(false);
    expect(existsSync(productionBlogDir)).toBe(false);
    expect(existsSync(productionRssEndpoint)).toBe(false);
    expect(Object.keys(routes.marketing)).toEqual([
      "home",
      "profilePattern",
      "profile",
      "report",
    ]);
    expect(
      [...HEADER_NAV_ITEMS, ...FOOTER_PRODUCT_ITEMS].some((item) =>
        item.href.includes("blog"),
      ),
    ).toBe(false);
  });
});

function markdownFiles(directory: string): string[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith(".md") || name.endsWith(".mdx"))
    .toSorted();
}

describe("blog fixture boundary", () => {
  it("keeps production blog content empty and fixture samples test-only", () => {
    expect(markdownFiles(PRODUCTION_CONTENT_DIR)).toEqual([]);
    expect(markdownFiles(FIXTURE_CONTENT_DIR)).toEqual([
      "calm-creator-page.mdx",
      "draft-post.mdx",
      "future-post.mdx",
      "launch-checklist.mdx",
      "newsletter-that-reads.mdx",
    ]);
  });
});
