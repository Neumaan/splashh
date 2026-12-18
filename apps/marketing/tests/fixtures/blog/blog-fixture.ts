import { site } from "@saas/config/site";

import { type BlogCategory, type BlogPost } from "../../../src/lib/blog";
import { marketingTranslator } from "../../../src/lib/i18n";

/** Test-only route map and view projections for the blog fixture. */
export const FIXTURE_PAGE_SIZE = 2;

/** Fixture-only reading rate passed explicitly to the production helper. */
export const FIXTURE_WORDS_PER_MINUTE = 200;

/** Deterministic clock so fixture builds never depend on the host date. */
export const FIXTURE_NOW = new Date("2026-06-01T00:00:00.000Z");

export const FIXTURE_PATHS = {
  index: "/blog/",
  rss: "/rss.xml",
  post: (slug: string) => `/blog/${slug}/`,
  page: (page: number) =>
    page === 1 ? "/blog/" : `/blog/page/${String(page)}/`,
  category: (slug: string) => `/blog/category/${slug}/`,
} as const;

export interface FixtureCategoryLink {
  readonly name: string;
  readonly slug: string;
  readonly href: string;
}

export interface FixtureCardEntry {
  readonly post: BlogPost;
  readonly href: string;
  readonly categoryHref?: string | undefined;
}

export function fixtureCategoryLinks(
  categories: readonly BlogCategory[],
): readonly FixtureCategoryLink[] {
  return categories.map((category) => ({
    name: category.name,
    slug: category.slug,
    href: FIXTURE_PATHS.category(category.slug),
  }));
}

export function fixtureCategoryHref(
  post: BlogPost,
  categories: readonly BlogCategory[],
): string | undefined {
  if (post.category === undefined) {
    return undefined;
  }
  const match = categories.find((category) => category.name === post.category);
  return match === undefined ? undefined : FIXTURE_PATHS.category(match.slug);
}

export function fixtureCardEntry(
  post: BlogPost,
  categories: readonly BlogCategory[],
): FixtureCardEntry {
  return {
    post,
    href: FIXTURE_PATHS.post(post.slug),
    categoryHref: fixtureCategoryHref(post, categories),
  };
}

export function fixtureRssTitle(): string {
  return marketingTranslator.format("blog.rssFeedTitle", {
    productName: site.name,
  });
}

export function fixtureAbsoluteLink(path: string): string {
  return new URL(path, site.urls.marketing).href;
}

export function fixtureShareLinks(
  post: BlogPost,
  emailLabel: string,
): readonly { readonly label: string; readonly href: string }[] {
  const subject = encodeURIComponent(post.title);
  const body = encodeURIComponent(
    fixtureAbsoluteLink(FIXTURE_PATHS.post(post.slug)),
  );
  return [
    { label: emailLabel, href: `mailto:?subject=${subject}&body=${body}` },
  ];
}
