import { shortLinkSourceCategories } from "@saas/config/short-links";
import { describe, expect, it } from "vitest";

import {
  classifyShortLinkSource,
  isBotUserAgent,
} from "../../src/short-links/source";

describe("short-link source classification (T14.04)", () => {
  it("prefers the first recognized src or utm_source token", () => {
    expect(classifyShortLinkSource({ src: "qr" })).toBe("qr");
    expect(classifyShortLinkSource({ src: "QR" })).toBe("qr");
    expect(classifyShortLinkSource({ src: " IG " })).toBe("instagram");
    expect(classifyShortLinkSource({ src: "newsletter" })).toBe("email");
    expect(
      classifyShortLinkSource({
        src: "partner",
        utmSource: "youtube",
        referrer: "https://instagram.com/p/1",
      }),
    ).toBe("youtube");
    expect(
      classifyShortLinkSource({
        src: "twitter",
        utmSource: "tiktok",
      }),
    ).toBe("x");
  });

  it("uses a recognized external referrer when tokens do not match", () => {
    expect(
      classifyShortLinkSource({
        referrer: "https://www.instagram.com/p/abc",
      }),
    ).toBe("instagram");
    expect(
      classifyShortLinkSource({
        src: "partner",
        referrer: "https://lm.instagram.com/p/abc",
      }),
    ).toBe("instagram");
    expect(
      classifyShortLinkSource({
        utmSource: "partner",
        referrer: "https://t.co/abc",
      }),
    ).toBe("x");
    expect(
      classifyShortLinkSource({
        referrer: "https://lnkd.in/abc",
      }),
    ).toBe("linkedin");
  });

  it("ignores same-site referrers and classifies absent arrival evidence as direct", () => {
    const internal = new Set(["splashh.me", "app.splashh.me"]);
    expect(
      classifyShortLinkSource(
        { referrer: "https://splashh.me/@asha" },
        internal,
      ),
    ).toBe("direct");
    expect(
      classifyShortLinkSource(
        { referrer: "https://www.splashh.me/@asha" },
        internal,
      ),
    ).toBe("direct");
    expect(classifyShortLinkSource({})).toBe("direct");
    expect(
      classifyShortLinkSource({
        src: "   ",
        utmSource: "  ",
        userAgent: "Mozilla/5.0",
      }),
    ).toBe("direct");
    expect(classifyShortLinkSource({ referrer: "not a url" })).toBe("other");
  });

  it("uses the in-app browser fallback only without explicit external signals", () => {
    expect(
      classifyShortLinkSource({
        userAgent:
          "Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 300.0.0.0 (iPhone14,2; iOS 17_0)",
      }),
    ).toBe("instagram");
    expect(
      classifyShortLinkSource({
        userAgent: "Mozilla/5.0 FBAN/FBIOS;FBAV/440.0.0.0",
      }),
    ).toBe("facebook");
    expect(
      classifyShortLinkSource({
        userAgent: "Mozilla/5.0 TikTok 34.0.0",
      }),
    ).toBe("tiktok");
    expect(
      classifyShortLinkSource({
        referrer: "https://splashh.me/@asha",
        userAgent: "Mozilla/5.0 Instagram 300.0",
      }),
    ).toBe("instagram");
  });

  it("turns unknown external signals into other before the in-app fallback", () => {
    expect(classifyShortLinkSource({ src: "partner" })).toBe("other");
    expect(classifyShortLinkSource({ utmSource: "partner" })).toBe("other");
    expect(
      classifyShortLinkSource({ referrer: "https://example.org/news" }),
    ).toBe("other");
    expect(
      classifyShortLinkSource({
        src: "partner",
        userAgent: "Mozilla/5.0 Instagram 300.0",
      }),
    ).toBe("other");
    expect(
      classifyShortLinkSource({
        referrer: "https://example.org/news",
        userAgent: "Mozilla/5.0 Instagram 300.0",
      }),
    ).toBe("other");
  });

  it("bounds raw signals before classification", () => {
    const longToken = `partner${"x".repeat(500)}`;
    expect(classifyShortLinkSource({ src: longToken })).toBe("other");
  });

  it("always returns one of the configured categories", () => {
    const known = new Set<string>(shortLinkSourceCategories);
    const inputs = [
      {},
      { src: "qr" },
      { src: "unknown", utmSource: "instagram" },
      { referrer: "https://youtu.be/abc" },
      { referrer: "https://elsewhere.example" },
      { userAgent: "Mozilla/5.0" },
    ];
    for (const signals of inputs) {
      expect(known.has(classifyShortLinkSource(signals))).toBe(true);
    }
  });

  it("recognizes configured bots case-insensitively and ignores humans or absent UA", () => {
    expect(isBotUserAgent(undefined)).toBe(false);
    expect(isBotUserAgent("")).toBe(false);
    expect(isBotUserAgent("Mozilla/5.0 Safari/605.1.15")).toBe(false);
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(
      true,
    );
    expect(isBotUserAgent("curl/8.0.1")).toBe(true);
    expect(isBotUserAgent("facebookexternalhit/1.1")).toBe(true);
    expect(isBotUserAgent("UptimeRobot/2.0")).toBe(true);
  });
});
