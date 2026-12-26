import {
  publicProfileCacheKey,
  normalizePublicCacheSearch,
} from "@saas/config/public-cache";
import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import { cacheKey } from "../../src/cache/purge";
import { profileQrPayload } from "../../src/qr/service";

interface HtmlCacheEntry {
  readonly html: string;
}

/**
 * Local model of the public HTML cache path keyed by the real T07.01/T07.07
 * key function. It records whether each request hit or missed and derives
 * source attribution from the actual request URL, not from cached HTML.
 */
function createProfileCache() {
  const entries = new Map<string, HtmlCacheEntry>();
  const writes: string[] = [];
  const hits: { readonly key: string; readonly src: string | null }[] = [];

  return {
    hits,
    writes,
    request(slug: string, search: string) {
      const key = publicProfileCacheKey(
        site.urls.marketing,
        slug,
        "abc1234",
        search,
      );
      const requestUrl = new URL(`${site.urls.marketing}/@${slug}${search}`);
      const src = requestUrl.searchParams.get("src");
      const existing = entries.get(key);
      if (existing !== undefined) {
        hits.push({ key, src });
        return { html: existing.html, hit: true, src };
      }
      const html = `<html data-profile="${slug}">Public profile</html>`;
      entries.set(key, { html });
      writes.push(key);
      return { html, hit: false, src };
    },
  };
}

describe("QR attribution and HTML cache keys (T07.07)", () => {
  const slug = "ada";
  const deployId = "abc1234";

  it("normalizes the QR source tag out of the public HTML cache key", () => {
    const clean = publicProfileCacheKey(site.urls.marketing, slug, deployId);
    const tagged = publicProfileCacheKey(
      site.urls.marketing,
      slug,
      deployId,
      "?src=qr",
    );
    expect(tagged).toBe(clean);
    expect(normalizePublicCacheSearch("?src=qr")).toBe("");
    expect(cacheKey(slug, deployId)).toBe(clean);
    expect(cacheKey(slug, deployId, "?src=qr")).toBe(clean);
    expect(cacheKey(slug, deployId, `?src=qr&utm_source=qr`)).toBe(clean);
    expect(cacheKey(slug, deployId, `?utm_medium=print&src=qr`)).toBe(clean);
  });

  it("shares cached HTML across tagged and untagged paths while preserving QR attribution on actual hits", () => {
    const cache = createProfileCache();
    const first = cache.request(slug, "?src=qr");
    expect(first).toMatchObject({ hit: false, src: "qr" });

    const untagged = cache.request(slug, "");
    expect(untagged.hit).toBe(true);
    expect(untagged.html).toBe(first.html);
    expect(untagged.src).toBeNull();
    expect(cache.writes).toHaveLength(1);

    const taggedHit = cache.request(slug, "?src=qr");
    expect(taggedHit.hit).toBe(true);
    expect(taggedHit.html).toBe(first.html);
    expect(taggedHit.src).toBe("qr");
    expect(cache.hits).toHaveLength(2);
    expect(cache.hits[1]?.src).toBe("qr");
  });

  it("preserves attribution when the tagged path hits an untagged cached HTML entry", () => {
    const cache = createProfileCache();
    const untagged = cache.request(slug, "");
    expect(untagged.hit).toBe(false);

    const tagged = cache.request(slug, "?src=qr");
    expect(tagged.hit).toBe(true);
    expect(tagged.html).toBe(untagged.html);
    expect(tagged.src).toBe("qr");
    expect(cache.hits).toHaveLength(1);
    expect(cache.writes).toHaveLength(1);
  });

  it("encodes the tagged profile URL that produces the attribution", () => {
    const payload = profileQrPayload(slug);
    expect(new URL(payload).searchParams.get("src")).toBe("qr");
    const search = new URL(payload).search;
    expect(
      publicProfileCacheKey(site.urls.marketing, slug, deployId, search),
    ).toBe(publicProfileCacheKey(site.urls.marketing, slug, deployId));
  });
});
