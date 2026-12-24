import { describe, expect, it } from "vitest";

import { limits } from "../limits";
import {
  shortLinkSourceCategories,
  shortLinkSourcePolicy,
} from "../short-links";

/**
 * T07.03 and the T14.04 confirmed design: the short-link source vocabulary,
 * configured attribution tokens/hosts/user-agent tokens and the bot filter are
 * data, not literals in the redirect path.
 */
describe("short link config", () => {
  it("holds the decided short-link limits and click-buffer cadence", () => {
    expect(limits.shortLinks).toStrictEqual({
      codeLength: 8,
      lookupCacheTtlSeconds: 300,
      maxAllocationAttempts: 5,
      safetyRecheckHours: 6,
      safetyAllowVerdictHours: 24,
      signalMaxChars: 256,
    });
    expect(limits.analytics.clickBuffer).toStrictEqual({
      flushToUpstashSeconds: 60,
      flushToPostgresHours: 6,
      flushCron: "0 */6 * * *",
    });
    expect(limits.rate.redirect).toStrictEqual({
      perMinutePerIp: 120,
      windowSeconds: 60,
      store: "memory",
    });
    expect(limits.rate.warnWindowSeconds).toBe(60);
  });

  it("lists the normalized source categories exactly once", () => {
    expect(shortLinkSourceCategories).toStrictEqual([
      "direct",
      "other",
      "qr",
      "instagram",
      "youtube",
      "tiktok",
      "linkedin",
      "x",
      "facebook",
      "threads",
      "github",
      "email",
    ]);
    expect(new Set(shortLinkSourceCategories).size).toBe(
      shortLinkSourceCategories.length,
    );
  });

  it("holds the decided token, referrer-host, in-app and bot policy", () => {
    expect(shortLinkSourcePolicy).toStrictEqual({
      tokenCategories: {
        qr: "qr",
        instagram: "instagram",
        ig: "instagram",
        tiktok: "tiktok",
        youtube: "youtube",
        yt: "youtube",
        linkedin: "linkedin",
        x: "x",
        twitter: "x",
        facebook: "facebook",
        fb: "facebook",
        threads: "threads",
        github: "github",
        email: "email",
        newsletter: "email",
      },
      referrerHostCategories: {
        "instagram.com": "instagram",
        "l.instagram.com": "instagram",
        "lm.instagram.com": "instagram",
        "tiktok.com": "tiktok",
        "youtube.com": "youtube",
        "youtu.be": "youtube",
        "linkedin.com": "linkedin",
        "lnkd.in": "linkedin",
        "x.com": "x",
        "t.co": "x",
        "twitter.com": "x",
        "facebook.com": "facebook",
        "l.facebook.com": "facebook",
        "fb.com": "facebook",
        "threads.net": "threads",
        "threads.com": "threads",
        "github.com": "github",
      },
      inAppUserAgentTokens: {
        instagram: "instagram",
        tiktok: "tiktok",
        fban: "facebook",
        fbav: "facebook",
        youtube: "youtube",
        linkedinapp: "linkedin",
      },
      botUserAgentTokens: [
        "bot",
        "crawler",
        "spider",
        "slurp",
        "bingpreview",
        "facebookexternalhit",
        "embedly",
        "headlesschrome",
        "curl/",
        "wget/",
        "python-requests",
        "go-http-client",
        "uptimerobot",
        "monitor",
      ],
    });
  });

  it("keeps every policy key normalized and every category known", () => {
    const known = new Set<string>(shortLinkSourceCategories);
    for (const token of Object.keys(shortLinkSourcePolicy.tokenCategories)) {
      expect(token).toBe(token.trim().toLowerCase());
      expect(token.length).toBeGreaterThan(0);
    }
    for (const host of Object.keys(
      shortLinkSourcePolicy.referrerHostCategories,
    )) {
      expect(host).toBe(host.trim().toLowerCase());
      expect(host).not.toContain("://");
      expect(host).not.toContain("/");
    }
    for (const token of Object.keys(
      shortLinkSourcePolicy.inAppUserAgentTokens,
    )) {
      expect(token).toBe(token.trim().toLowerCase());
      expect(token.length).toBeGreaterThan(0);
    }
    for (const tokens of [
      ...Object.values(shortLinkSourcePolicy.tokenCategories),
      ...Object.values(shortLinkSourcePolicy.referrerHostCategories),
      ...Object.values(shortLinkSourcePolicy.inAppUserAgentTokens),
    ]) {
      expect(known.has(tokens)).toBe(true);
    }
    for (const token of shortLinkSourcePolicy.botUserAgentTokens) {
      expect(token).toBe(token.trim().toLowerCase());
      expect(token.length).toBeGreaterThan(0);
    }
  });
});
