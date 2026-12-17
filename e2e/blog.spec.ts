import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

import {
  checkViewportReflowAndAxe,
  collectColdRouteResources,
  MATRIX_TIMEOUT_MS,
  MIN_TARGET_PX,
  REFLOW_WIDTHS,
} from "./support/marketing-audit";

const FIXTURE_ORIGIN = "http://localhost:4326";
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const EXPECTED_PAGE_ONE_CARDS = 2;
const EXPECTED_PAGE_TWO_CARDS = 1;
const EXPECTED_CALM_TAGS = 2;
const EXPECTED_PROSE_LIST_ITEMS = 3;
const EXPECTED_RELATED_FOR_CALM = 2;
const EXPECTED_RELATED_FOR_NEWSLETTER = 1;
const EXPECTED_RELATED_FOR_LAUNCH = 1;
const EXPECTED_PRODUCT_POSTS = 2;
const EXPECTED_GUIDES_POSTS = 1;
const PROSE_RULER_CHARS = 70;
/** Browsers round a 44px box to fractional layout units (e.g. 43.9999px). */
const TARGET_ROUNDING_TOLERANCE_PX = 0.5;
const MIN_FONT_SIZE_PX = 12;
const TEXT_SELECTOR =
  "h1, h2, h3, main p, main li, main a, main span, main time, main blockquote, main pre, main code";
const PUBLISHED_SLUGS = [
  "calm-creator-page",
  "newsletter-that-reads",
  "launch-checklist",
] as const;
const HIDDEN_SLUGS = ["draft-post", "future-post"] as const;
const EXPECTED_ITEM_TITLES = [
  "Building a calm creator page",
  "Writing a newsletter people read",
  "A launch checklist for creators",
] as const;
const PRINT_STYLE_SELECTORS = {
  prose: ".blog-prose",
  pre: ".blog-prose pre",
  preSpan: ".blog-prose pre span",
  emphasis: ".blog-prose em",
  blockquote: ".blog-prose blockquote",
  link: ".blog-prose a",
} as const;

async function expectMainLinkTargets(page: Page): Promise<void> {
  for (const control of await page.locator("main a").all()) {
    const bounds = await control.boundingBox();
    const minimum = MIN_TARGET_PX - TARGET_ROUNDING_TOLERANCE_PX;
    expect(
      bounds?.height,
      (await control.textContent()) ?? "",
    ).toBeGreaterThanOrEqual(minimum);
    expect(
      bounds?.width,
      (await control.textContent()) ?? "",
    ).toBeGreaterThanOrEqual(minimum);
  }
}

function extractRssItemTitles(xml: string): readonly string[] {
  return [...xml.matchAll(/<item>\s*<title>([^<]+)<\/title>/gu)].map(
    (match) => match[1] ?? "",
  );
}

async function verifyBlogIndexChrome(page: Page): Promise<void> {
  const response = await page.goto(`${FIXTURE_ORIGIN}/blog/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(`Blog \u00b7 ${site.name}`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${site.urls.marketing}/blog`,
  );
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "website",
  );

  const rssAlternate = page.locator(
    'link[rel="alternate"][type="application/rss+xml"]',
  );
  await expect(rssAlternate).toHaveCount(1);
  await expect(rssAlternate).toHaveAttribute(
    "title",
    `${site.name} blog RSS feed`,
  );
  await expect(rssAlternate).toHaveAttribute("href", "/rss.xml");

  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "Blog" }),
  ).toBeVisible();
  await expect(main.getByRole("link", { name: "RSS feed" })).toHaveAttribute(
    "href",
    "/rss.xml",
  );
}

async function verifyBlogIndexCategories(page: Page): Promise<void> {
  const categories = page
    .getByRole("main")
    .getByRole("navigation", { name: "Blog categories" });
  await expect(
    categories.getByRole("link", { name: "Guides" }),
  ).toHaveAttribute("href", "/blog/category/guides/");
  await expect(
    categories.getByRole("link", { name: "Product" }),
  ).toHaveAttribute("href", "/blog/category/product/");
}

async function verifyBlogIndexCards(page: Page): Promise<void> {
  const main = page.getByRole("main");
  const cards = main.getByRole("region", { name: "Posts" }).locator("article");
  await expect(cards).toHaveCount(EXPECTED_PAGE_ONE_CARDS);

  const firstCard = cards.nth(0);
  await expect(firstCard).toContainText("Building a calm creator page");
  await expect(firstCard).toContainText("By Ada Lovelace");
  await expect(firstCard).toContainText("March 10, 2026");
  await expect(
    firstCard.getByRole("link", { name: "Building a calm creator page" }),
  ).toHaveAttribute("href", "/blog/calm-creator-page/");
  const cover = firstCard.locator("img");
  await expect(cover).toHaveCount(1);
  await expect(cover).toHaveAttribute(
    "alt",
    "Fixture cover illustration for a calm creator page",
  );
  await expect(cover).toHaveAttribute("width", "800");
  await expect(cover).toHaveAttribute("height", "450");
  await cover.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      cover.evaluate(
        (image) =>
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0,
      ),
    )
    .toBe(true);

  const secondCard = cards.nth(1);
  await expect(secondCard).toContainText("Writing a newsletter people read");
  await expect(secondCard).toContainText("By Grace Hopper");
  await expect(secondCard).toContainText("February 5, 2026");
  await expect(secondCard.locator("img")).toHaveCount(0);
  await expect(
    main.getByRole("link", { name: "A launch checklist for creators" }),
  ).toHaveCount(0);
}

async function verifyBlogIndexPageOnePagination(page: Page): Promise<void> {
  const pagination = page
    .getByRole("main")
    .getByRole("navigation", { name: "Blog pages" });
  await expect(pagination).toContainText("Page 1 of 2");
  await expect(pagination.locator('[aria-current="page"]')).toHaveText("1");
  await expect(
    pagination.getByRole("link", { name: "Page 2" }),
  ).toHaveAttribute("href", "/blog/page/2/");
  const nextLink = pagination.getByRole("link", { name: "Next" });
  await expect(nextLink).toHaveAttribute("href", "/blog/page/2/");
  await expect(pagination.getByRole("link", { name: "Previous" })).toHaveCount(
    0,
  );

  await nextLink.click();
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/page/2/`);
}

async function verifyBlogIndexPageTwo(page: Page): Promise<void> {
  await expect(page).toHaveTitle(`Blog \u2014 page 2 \u00b7 ${site.name}`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${site.urls.marketing}/blog/page/2`,
  );

  const pageTwoPosts = page.getByRole("main").getByRole("region", {
    name: "Posts",
  });
  await expect(pageTwoPosts.locator("article")).toHaveCount(
    EXPECTED_PAGE_TWO_CARDS,
  );
  await expect(pageTwoPosts).toContainText("A launch checklist for creators");
  await expect(pageTwoPosts).toContainText("January 15, 2026");
  await expect(pageTwoPosts).not.toContainText("By ");
  await expect(pageTwoPosts.locator("img")).toHaveCount(0);

  const pagination = page
    .getByRole("main")
    .getByRole("navigation", { name: "Blog pages" });
  await expect(pagination).toContainText("Page 2 of 2");
  await expect(pagination.locator('[aria-current="page"]')).toHaveText("2");
  await expect(
    pagination.getByRole("link", { name: "Page 1" }),
  ).toHaveAttribute("href", "/blog/");
  await expect(
    pagination.getByRole("link", { name: "Previous" }),
  ).toHaveAttribute("href", "/blog/");
  await expect(pagination.getByRole("link", { name: "Next" })).toHaveCount(0);

  await pagination.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/`);
  await expect(page).toHaveTitle(`Blog \u00b7 ${site.name}`);
}

test("blog index renders published page 1, categories, RSS link, and pagination links", async ({
  page,
}) => {
  await verifyBlogIndexChrome(page);
  await verifyBlogIndexCategories(page);
  await verifyBlogIndexCards(page);
  await verifyBlogIndexPageOnePagination(page);
  await verifyBlogIndexPageTwo(page);
});

async function verifyCalmPostMetadata(page: Page): Promise<void> {
  const response = await page.goto(`${FIXTURE_ORIGIN}/blog/calm-creator-page/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(
    `Building a calm creator page \u00b7 ${site.name}`,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${site.urls.marketing}/blog/calm-creator-page`,
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "A fixture post about layout, measure, and quiet typography for a creator page.",
  );
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "article",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    `Building a calm creator page \u00b7 ${site.name}`,
  );
  await expect(
    page.locator('meta[property="article:published_time"]'),
  ).toHaveAttribute("content", "2026-03-10T00:00:00.000Z");
  await expect(
    page.locator('meta[property="article:modified_time"]'),
  ).toHaveAttribute("content", "2026-03-12T00:00:00.000Z");
  await expect(
    page.locator('meta[property="article:section"]'),
  ).toHaveAttribute("content", "Product");
  await expect(page.locator('meta[property="article:tag"]')).toHaveCount(
    EXPECTED_CALM_TAGS,
  );
  expect(
    await page
      .locator('meta[property="article:tag"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content"))),
  ).toEqual(["Design", "Pages"]);
  await expect(page.locator('meta[property="article:author"]')).toHaveAttribute(
    "content",
    "Ada Lovelace",
  );
  await expect(
    page.locator('link[rel="alternate"][type="application/rss+xml"]'),
  ).toHaveAttribute("href", "/rss.xml");
}

async function verifyCalmPostSocialImage(page: Page): Promise<void> {
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    `${site.urls.marketing}/fixture-cover.svg`,
  );
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
    "content",
    "800",
  );
  await expect(
    page.locator('meta[property="og:image:height"]'),
  ).toHaveAttribute("content", "450");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    "content",
    `${site.urls.marketing}/fixture-cover.svg`,
  );
}

async function verifyCalmPostBody(page: Page): Promise<void> {
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", {
      level: 1,
      name: "Building a calm creator page",
    }),
  ).toBeVisible();
  await expect(main).toContainText("Published March 10, 2026");
  await expect(main).toContainText("Updated March 12, 2026");
  await expect(main).toContainText("1 min read");
  await expect(main).toContainText("By Ada Lovelace");
  await expect(
    main.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", {
      name: "Blog",
    }),
  ).toHaveAttribute("href", "/blog/");

  const toc = main.getByRole("navigation", { name: "Table of contents" });
  await expect(
    toc.getByRole("link", { name: "Choosing a layout" }),
  ).toHaveAttribute("href", "#choosing-a-layout");
  await expect(
    toc.getByRole("link", { name: "Finishing touches" }),
  ).toHaveAttribute("href", "#finishing-touches");

  const share = main.getByRole("navigation", { name: "Share this post" });
  const shareLink = share.getByRole("link", { name: "Share by email" });
  await expect(shareLink).toBeVisible();
  expect(await shareLink.getAttribute("href")).toContain("mailto:?subject=");
}

async function verifyLaunchPost(page: Page): Promise<void> {
  const response = await page.goto(`${FIXTURE_ORIGIN}/blog/launch-checklist/`);
  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(
    `A launch checklist for creators \u00b7 ${site.name}`,
  );
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
    "content",
    "article",
  );
  await expect(
    page.locator('meta[property="article:published_time"]'),
  ).toHaveAttribute("content", "2026-01-15T00:00:00.000Z");
  await expect(
    page.locator('meta[property="article:modified_time"]'),
  ).toHaveCount(0);
  await expect(page.locator('meta[property="article:author"]')).toHaveCount(0);
  await expect(
    page.locator('meta[property="article:section"]'),
  ).toHaveAttribute("content", "Guides");
  expect(
    await page
      .locator('meta[property="article:tag"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content"))),
  ).toEqual(["Design", "Launch"]);

  const article = page.getByRole("main").locator("article").first();
  await expect(article).toContainText("Published January 15, 2026");
  await expect(article).toContainText("1 min read");
  await expect(article).not.toContainText("Updated");
  await expect(article).not.toContainText("By ");
  await expect(article.locator("figure img")).toHaveCount(0);
  await expect(
    page
      .getByRole("navigation", { name: "Table of contents" })
      .getByRole("link", { name: "Before sharing the page" }),
  ).toHaveAttribute("href", "#before-sharing-the-page");
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(0);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary",
  );
}

test("published post pages expose article Open Graph metadata and omit absent optional fields", async ({
  page,
}) => {
  await verifyCalmPostMetadata(page);
  await verifyCalmPostBody(page);
  await verifyCalmPostSocialImage(page);
  await verifyLaunchPost(page);
});

async function verifyProseContent(page: Page): Promise<Locator> {
  const prose = page.locator(".blog-prose");
  await expect(prose).toBeVisible();
  await expect(
    prose.getByRole("heading", { level: 2, name: "Choosing a layout" }),
  ).toBeVisible();
  await expect(
    prose.getByRole("heading", { level: 3, name: "Finishing touches" }),
  ).toBeVisible();
  await expect(prose).toContainText(
    "A calm page starts with one clear heading",
  );
  await expect(prose.locator("ul li")).toHaveCount(EXPECTED_PROSE_LIST_ITEMS);
  await expect(prose.locator("blockquote")).toContainText(
    "A quiet page puts the important things first.",
  );
  await expect(prose.locator("pre code")).toContainText("const");
  await expect(
    prose.getByRole("link", { name: "link to the guides category" }),
  ).toHaveAttribute("href", "/blog/category/guides/");
  return prose;
}

async function verifyProseMeasureAndType(
  page: Page,
  prose: Locator,
): Promise<void> {
  const proseMetrics = await prose.evaluate((element, rulerChars) => {
    const style = getComputedStyle(element);
    const ruler = document.createElement("span");
    ruler.textContent = "0".repeat(rulerChars);
    ruler.style.position = "absolute";
    ruler.style.visibility = "hidden";
    ruler.style.whiteSpace = "nowrap";
    ruler.style.fontFamily = style.fontFamily;
    ruler.style.fontSize = style.fontSize;
    ruler.style.fontWeight = style.fontWeight;
    ruler.style.letterSpacing = style.letterSpacing;
    document.body.appendChild(ruler);
    const seventyCh = ruler.getBoundingClientRect().width;
    ruler.remove();
    return {
      width: element.getBoundingClientRect().width,
      seventyCh,
    };
  }, PROSE_RULER_CHARS);
  expect(proseMetrics.width).toBeLessThan(proseMetrics.seventyCh);

  const italicStyles = await prose.evaluate(
    (element) =>
      [element, ...element.querySelectorAll("*")].filter(
        (node) => getComputedStyle(node).fontStyle !== "normal",
      ).length,
  );
  expect(italicStyles).toBe(0);

  const minimumFontSize = await page.getByRole("main").evaluate((main) => {
    const sizes = [...main.querySelectorAll("*")]
      .filter(
        (node) =>
          node instanceof HTMLElement &&
          (node.textContent?.trim().length ?? 0) > 0 &&
          node.getBoundingClientRect().width > 0,
      )
      .map((node) => Number.parseFloat(getComputedStyle(node).fontSize));
    return Math.min(...sizes);
  });
  expect(minimumFontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE_PX);
}

async function verifyPrintArticle(page: Page): Promise<void> {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("header[data-print-hide]")).toBeHidden();
  await expect(page.locator("footer[data-print-hide]")).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }),
  ).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Table of contents" }),
  ).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Share this post" }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 2, name: "Related posts" }),
  ).toBeHidden();

  const styles = await page.evaluate((selectors) => {
    const entries = Object.entries(selectors).map(([key, selector]) => {
      const element = document.querySelector(selector);
      if (element === null) {
        return { key, style: null };
      }
      const style = getComputedStyle(element);
      return {
        key,
        style: {
          backgroundColor: style.backgroundColor,
          color: style.color,
          fontStyle: style.fontStyle,
          textDecorationLine: style.textDecorationLine,
        },
      };
    });
    const linkElement = document.querySelector(selectors.link);
    const linkAfter =
      linkElement === null
        ? null
        : getComputedStyle(linkElement, "::after").content;
    const bodyStyle = getComputedStyle(document.body);
    return {
      bodyBackground: bodyStyle.backgroundColor,
      bodyColor: bodyStyle.color,
      entries,
      linkAfter,
    };
  }, PRINT_STYLE_SELECTORS);
  const styleFor = (key: string) =>
    styles.entries.find((entry) => entry.key === key)?.style ?? null;
  expect(styles.bodyBackground).toBe("rgb(255, 255, 255)");
  expect(styles.bodyColor).toBe("rgb(0, 0, 0)");
  expect(styleFor("prose")?.color).toBe("rgb(0, 0, 0)");
  expect(styleFor("pre")?.backgroundColor).toBe("rgb(255, 255, 255)");
  expect(styleFor("pre")?.color).toBe("rgb(0, 0, 0)");
  expect(styleFor("preSpan")?.color).toBe("rgb(0, 0, 0)");
  expect(styleFor("emphasis")?.fontStyle).toBe("normal");
  expect(styleFor("blockquote")?.fontStyle).toBe("normal");
  expect(styleFor("link")?.color).toBe("rgb(0, 0, 0)");
  expect(styleFor("link")?.textDecorationLine).toContain("underline");
  expect(styles.linkAfter).toContain("/blog/category/guides/");
}

async function verifyPrintIndex(page: Page): Promise<void> {
  await page.goto(`${FIXTURE_ORIGIN}/blog/`);
  await expect(page.locator("header[data-print-hide]")).toBeHidden();
  await expect(page.locator("footer[data-print-hide]")).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Blog pages" }),
  ).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Blog categories" }),
  ).toBeHidden();
}

test("post prose is readable without italics and print hides chrome with black-on-white output", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${FIXTURE_ORIGIN}/blog/calm-creator-page/`);
  const prose = await verifyProseContent(page);
  await verifyProseMeasureAndType(page, prose);
  await verifyPrintArticle(page);
  await verifyPrintIndex(page);
});

async function verifyHiddenPost404s(page: Page): Promise<void> {
  for (const slug of [...HIDDEN_SLUGS, "unknown-post"]) {
    const response = await page.goto(`${FIXTURE_ORIGIN}/blog/${slug}/`);
    expect(response?.status(), slug).toBe(HTTP_NOT_FOUND);
    await expect(page).toHaveTitle(`Page not found \u00b7 ${site.name}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, nofollow",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("Draft post");
    await expect(page.getByRole("main")).not.toContainText("Scheduled post");
  }

  const missingCategory = await page.goto(
    `${FIXTURE_ORIGIN}/blog/category/missing/`,
  );
  expect(missingCategory?.status()).toBe(HTTP_NOT_FOUND);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
}

async function verifyBlogSitemap(request: APIRequestContext): Promise<void> {
  const indexResponse = await request.get(
    `${FIXTURE_ORIGIN}/sitemap-index.xml`,
  );
  expect(indexResponse.status()).toBe(HTTP_OK);
  expect(await indexResponse.text()).toContain(
    `${site.urls.marketing}/sitemap-0.xml`,
  );

  const sitemapResponse = await request.get(`${FIXTURE_ORIGIN}/sitemap-0.xml`);
  expect(sitemapResponse.status()).toBe(HTTP_OK);
  const sitemapXml = await sitemapResponse.text();
  expect(sitemapXml).toContain(`<loc>${site.urls.marketing}/blog/</loc>`);
  expect(sitemapXml).toContain(
    `<loc>${site.urls.marketing}/blog/page/2/</loc>`,
  );
  for (const slug of PUBLISHED_SLUGS) {
    expect(sitemapXml).toContain(
      `<loc>${site.urls.marketing}/blog/${slug}/</loc>`,
    );
  }
  expect(sitemapXml).toContain(
    `<loc>${site.urls.marketing}/blog/category/guides/</loc>`,
  );
  expect(sitemapXml).toContain(
    `<loc>${site.urls.marketing}/blog/category/product/</loc>`,
  );
  for (const slug of [...HIDDEN_SLUGS, "unknown-post", "missing"]) {
    expect(sitemapXml).not.toContain(slug);
  }
  expect(sitemapXml).not.toContain("/rss.xml");
  expect(sitemapXml).not.toContain("/404");
}

async function verifyBlogRss(request: APIRequestContext): Promise<void> {
  const rssResponse = await request.get(`${FIXTURE_ORIGIN}/rss.xml`);
  expect(rssResponse.status()).toBe(HTTP_OK);
  expect(rssResponse.headers()["content-type"] ?? "").toContain("xml");
  const rssXml = await rssResponse.text();
  expect(rssXml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(
    true,
  );
  expect(rssXml).toContain(
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
  );
  expect(rssXml).toContain(`<title>${site.name} blog RSS feed</title>`);
  expect(rssXml).toContain(`<link>${site.urls.marketing}/blog/</link>`);
  expect(rssXml).toContain(
    "<description>Fixture updates &amp; notes about &lt;blog&gt; templates.</description>",
  );
  expect(rssXml).toContain("<language>en</language>");
  expect(rssXml).toContain(
    `<atom:link href="${site.urls.marketing}/rss.xml" rel="self" type="application/rss+xml" />`,
  );
  expect(extractRssItemTitles(rssXml)).toEqual(EXPECTED_ITEM_TITLES);
  expect(rssXml).toContain("<pubDate>Tue, 10 Mar 2026 00:00:00 GMT</pubDate>");
  expect(rssXml).toContain(
    `<guid isPermaLink="true">${site.urls.marketing}/blog/calm-creator-page/</guid>`,
  );
  expect(rssXml).toContain("<category>Product</category>");
  expect(rssXml).toContain("<category>Design</category>");
  for (const slug of [...HIDDEN_SLUGS, "unknown-post"]) {
    expect(rssXml).not.toContain(slug);
  }
  expect(rssXml).not.toContain("Draft post");
  expect(rssXml).not.toContain("Scheduled post");
}

test("draft, future, and unknown posts return real 404 pages and stay out of sitemap and RSS", async ({
  page,
  request,
}) => {
  await verifyHiddenPost404s(page);
  await verifyBlogSitemap(request);
  await verifyBlogRss(request);
});

test("category template filters published posts, marks the current category, and links back to the blog", async ({
  page,
}) => {
  const response = await page.goto(`${FIXTURE_ORIGIN}/blog/category/product/`);

  expect(response?.status()).toBe(HTTP_OK);
  await expect(page).toHaveTitle(`Category: Product \u00b7 ${site.name}`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${site.urls.marketing}/blog/category/product`,
  );

  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { level: 1, name: "Product" }),
  ).toBeVisible();
  await expect(
    main.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", {
      name: "Blog",
    }),
  ).toHaveAttribute("href", "/blog/");

  const categories = main.getByRole("navigation", { name: "Blog categories" });
  await expect(
    categories.getByRole("link", { name: "Product" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    categories.getByRole("link", { name: "Guides" }),
  ).not.toHaveAttribute("aria-current", "page");

  const posts = main.getByRole("region", { name: "Posts" });
  await expect(posts.locator("article")).toHaveCount(EXPECTED_PRODUCT_POSTS);
  await expect(posts.locator("article").nth(0)).toContainText(
    "Building a calm creator page",
  );
  await expect(posts.locator("article").nth(1)).toContainText(
    "Writing a newsletter people read",
  );
  await expect(posts).not.toContainText("A launch checklist for creators");

  await categories.getByRole("link", { name: "Guides" }).click();
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/category/guides/`);
  await expect(page).toHaveTitle(`Category: Guides \u00b7 ${site.name}`);
  const guidesPosts = page.getByRole("main").getByRole("region", {
    name: "Posts",
  });
  await expect(guidesPosts.locator("article")).toHaveCount(
    EXPECTED_GUIDES_POSTS,
  );
  await expect(guidesPosts).toContainText("A launch checklist for creators");
  await expect(guidesPosts).not.toContainText("Draft post");

  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Blog" })
    .click();
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/`);
});

test("related posts favour shared category and topics while excluding self, drafts, and future posts", async ({
  page,
}) => {
  await page.goto(`${FIXTURE_ORIGIN}/blog/calm-creator-page/`);

  const relatedSection = page.getByRole("main").getByRole("region", {
    name: "Related posts",
  });
  await expect(relatedSection).toBeVisible();
  const relatedCards = relatedSection.locator("article");
  await expect(relatedCards).toHaveCount(EXPECTED_RELATED_FOR_CALM);
  await expect(relatedCards.nth(0)).toContainText(
    "Writing a newsletter people read",
  );
  await expect(relatedCards.nth(1)).toContainText(
    "A launch checklist for creators",
  );
  await expect(relatedSection).not.toContainText(
    "Building a calm creator page",
  );
  await expect(relatedSection).not.toContainText("Draft post");
  await expect(relatedSection).not.toContainText("Scheduled post");

  await relatedCards
    .nth(0)
    .getByRole("link", { name: "Writing a newsletter people read" })
    .click();
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/newsletter-that-reads/`);
  await expect(page).toHaveTitle(
    `Writing a newsletter people read \u00b7 ${site.name}`,
  );

  const newsletterRelated = page.getByRole("main").getByRole("region", {
    name: "Related posts",
  });
  await expect(newsletterRelated.locator("article")).toHaveCount(
    EXPECTED_RELATED_FOR_NEWSLETTER,
  );
  await expect(newsletterRelated).toContainText("Building a calm creator page");
  await expect(newsletterRelated).not.toContainText(
    "A launch checklist for creators",
  );

  await page.goto(`${FIXTURE_ORIGIN}/blog/launch-checklist/`);
  const launchRelated = page.getByRole("main").getByRole("region", {
    name: "Related posts",
  });
  await expect(launchRelated.locator("article")).toHaveCount(
    EXPECTED_RELATED_FOR_LAUNCH,
  );
  await expect(launchRelated).toContainText("Building a calm creator page");
});

test("blog controls support keyboard activation, visible focus, 44px targets, forced colors, and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto(`${FIXTURE_ORIGIN}/blog/`);

  const rssLink = page
    .getByRole("main")
    .getByRole("link", { name: "RSS feed" });
  await rssLink.focus();
  await expect(rssLink).toHaveCSS("outline-style", "solid");

  const categoryLink = page
    .getByRole("navigation", { name: "Blog categories" })
    .getByRole("link", { name: "Guides" });
  await categoryLink.focus();
  await expect(categoryLink).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/category/guides/`);
  await expectMainLinkTargets(page);

  const breadcrumbLink = page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Blog" });
  await breadcrumbLink.focus();
  await expect(breadcrumbLink).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${FIXTURE_ORIGIN}/blog/`);
  await expectMainLinkTargets(page);

  await page.goto(`${FIXTURE_ORIGIN}/blog/calm-creator-page/`);
  await expectMainLinkTargets(page);
  const proseLink = page
    .locator(".blog-prose")
    .getByRole("link", { name: "link to the guides category" });
  await proseLink.focus();
  await expect(proseLink).toHaveCSS("outline-style", "solid");
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const path of ["/blog/", "/blog/calm-creator-page/"] as const) {
    test(`${path} reflows with enlarged text and passes axe in ${colorScheme}`, async ({
      page,
    }) => {
      test.setTimeout(MATRIX_TIMEOUT_MS);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(`${FIXTURE_ORIGIN}${path}`);
      for (const width of REFLOW_WIDTHS) {
        await checkViewportReflowAndAxe(page, width, TEXT_SELECTOR);
      }
    });
  }
}

for (const path of ["/blog/", "/blog/calm-creator-page/"] as const) {
  test(`${path} cold load stays within configured marketing budgets`, async ({
    page,
  }, testInfo) => {
    const { bytes, graph, failures } = await collectColdRouteResources(
      page,
      `${FIXTURE_ORIGIN}${path}`,
      true,
    );
    await testInfo.attach("blog-cold-resource-graph.json", {
      body: JSON.stringify({ path, bytes, graph }),
      contentType: "application/json",
    });
    expect(failures).toEqual([]);
    expect(bytes.script).toBeLessThanOrEqual(
      limits.budgets.ordinaryMarketingJsKib * limits.budgets.kibBytes,
    );
    expect(bytes.stylesheet).toBeGreaterThan(0);
    expect(bytes.stylesheet).toBeLessThanOrEqual(
      limits.budgets.initialCssKib * limits.budgets.kibBytes,
    );
    expect(bytes.font).toBeLessThanOrEqual(
      limits.budgets.initialFontsKib * limits.budgets.kibBytes,
    );
  });
}
