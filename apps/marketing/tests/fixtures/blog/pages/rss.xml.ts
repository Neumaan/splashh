import { site } from "@saas/config/site";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

import { buildBlogRssFeed } from "../../../../src/lib/blog-rss";
import {
  selectPublishedBlogPosts,
  toBlogPost,
  type BlogCollectionEntry,
} from "../../../../src/lib/blog";
import {
  FIXTURE_NOW,
  FIXTURE_PATHS,
  fixtureAbsoluteLink,
  fixtureRssTitle,
} from "../blog-fixture";
import messages from "../messages.json";

export const GET: APIRoute = async () => {
  const entries = await getCollection("blog");
  const published = selectPublishedBlogPosts(
    entries.map((entry: BlogCollectionEntry) => toBlogPost(entry)),
    { now: FIXTURE_NOW },
  );
  const items = published.map((post) => ({
    title: post.title,
    description: post.description,
    link: fixtureAbsoluteLink(FIXTURE_PATHS.post(post.slug)),
    publishedAt: post.publishedAt,
    categories: [
      ...(post.category === undefined ? [] : [post.category]),
      ...post.topics,
    ],
  }));
  const xml = buildBlogRssFeed({
    title: fixtureRssTitle(),
    description: messages.rss.description,
    language: site.languages.default,
    siteLink: fixtureAbsoluteLink(FIXTURE_PATHS.index),
    selfLink: fixtureAbsoluteLink(FIXTURE_PATHS.rss),
    items,
  });
  return new Response(xml, {
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
    },
  });
};
